import PocketBase from 'pocketbase';

/**
 * Backend auto-alojado en el VPS (PocketBase detras de Caddy con HTTPS).
 * SDK pineado a 0.21.5 por compatibilidad con authProviders del servidor 0.22.x.
 */
export const PB_URL = import.meta.env?.VITE_POCKETBASE_URL || 'https://pb.157.173.104.214.nip.io';

/** Organizacion aislada para PiroControl POS (nunca mezclar con 'arocha-1' ni Alacena). */
export const ORG_ID = 'pirotecnia-1';

const pb = new PocketBase(PB_URL);
pb.autoCancellation(false);

export default pb;

export function pbUser() {
  return pb.authStore.isValid ? pb.authStore.model : null;
}

function escapeFilterValue(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function hasProtectedPrefix(username) {
  const u = String(username || '');
  return u.startsWith('alc_') || u.startsWith('arc_') || u.startsWith('pir_');
}

// PiroControl comparte la coleccion `users` del VPS. Nunca pisa `username` de
// cuentas existentes de Alacena (`alc_`) o Arocha (`arc_`).
async function marcarOrigenPiro(rec) {
  try {
    if (rec?.id && !hasProtectedPrefix(rec.username)) {
      await pb.collection('users').update(rec.id, { username: `pir_${rec.id}` });
    }
  } catch {
    /* cosmetico: no bloquea el login */
  }
}

async function resolveCapacitorBrowser() {
  const winCap = typeof window !== 'undefined' ? window.Capacitor : null;
  const isNative = Boolean(winCap?.isNativePlatform?.());
  if (!isNative) return { isNative: false, browser: null };

  if (winCap?.Plugins?.Browser?.open) {
    return { isNative: true, browser: winCap.Plugins.Browser };
  }

  try {
    const pkg = '@capacitor/browser';
    const mod = await import(/* @vite-ignore */ pkg);
    if (mod?.Browser?.open) {
      return { isNative: true, browser: mod.Browser };
    }
  } catch {
    /* Capacitor Browser no instalado en bundle web */
  }

  return { isNative: false, browser: null };
}

export async function loginPassword(email, password) {
  const auth = await pb.collection('users').authWithPassword(String(email).trim(), password);
  await marcarOrigenPiro(auth.record);
  return auth.record;
}

export async function registerUser(name, email, password) {
  await pb.collection('users').create({
    name: String(name || '').trim(),
    email: String(email || '').trim(),
    password,
    passwordConfirm: password,
    emailVisibility: true,
  });
  return loginPassword(email, password);
}

export async function loginGoogle() {
  const { isNative, browser } = await resolveCapacitorBrowser();
  try {
    const auth = await pb.collection('users').authWithOAuth2({
      provider: 'google',
      ...(isNative && browser
        ? { urlCallback: async (url) => { await browser.open({ url }); } }
        : {}),
    });

    if (isNative && browser?.close) {
      try {
        await browser.close();
      } catch {
        /* ya cerrada */
      }
    }

    try {
      const rec = auth.record;
      const patch = {};
      if (!rec.emailVisibility) patch.emailVisibility = true;
      if (!rec.name && auth.meta?.name) patch.name = auth.meta.name;
      if (!hasProtectedPrefix(rec.username)) patch.username = `pir_${rec.id}`;
      if (Object.keys(patch).length) {
        await pb.collection('users').update(rec.id, patch);
      }
    } catch {
      /* cosmetico: no bloquea el login */
    }

    return auth.record;
  } catch (e) {
    if (isNative && browser?.close) {
      try {
        await browser.close();
      } catch {
        /* noop */
      }
    }
    const msg = String(e?.message || '');
    if (/providers|oauth2|undefined/i.test(msg)) {
      throw new Error('El acceso con Google no está disponible ahora. Entra con tu correo y contraseña.');
    }
    throw e;
  }
}

export function logoutPB() {
  pb.authStore.clear();
}

export async function requestPasswordReset(email) {
  const cleanEmail = String(email || '').trim();
  if (!cleanEmail) {
    throw new Error('Ingresa tu correo electrónico para recuperar la contraseña.');
  }
  await pb.collection('users').requestPasswordReset(cleanEmail);
  return true;
}

export async function confirmPasswordReset(token, password, passwordConfirm) {
  const cleanToken = String(token || '').trim();
  const pass = String(password ?? '');
  const confirm = String(passwordConfirm ?? pass);
  if (!cleanToken) {
    throw new Error('El token de restablecimiento es obligatorio.');
  }
  if (!pass) {
    throw new Error('Ingresa la nueva contraseña.');
  }
  if (pass !== confirm) {
    throw new Error('Las contraseñas no coinciden.');
  }
  await pb.collection('users').confirmPasswordReset(cleanToken, pass, confirm);
  return true;
}

const LOGIN_AVAILABILITY_TTL_MS = 30000;
let loginAvailabilityCache = { value: null, expiresAt: 0 };
let loginAvailabilityPending = null;

function parseAuthMethodsResponse(methods) {
  if (!methods || typeof methods !== 'object') {
    return { password: true, google: true };
  }

  let password = true;
  if (methods.password && typeof methods.password === 'object') {
    password = Boolean(methods.password.enabled);
  } else if ('emailPassword' in methods || 'usernamePassword' in methods) {
    password = Boolean(methods.emailPassword || methods.usernamePassword);
  }

  let google = true;
  if (Array.isArray(methods.authProviders)) {
    google = methods.authProviders.some(
      (p) => String(p?.name || '').trim().toLowerCase() === 'google',
    );
  } else if (methods.oauth2 && typeof methods.oauth2 === 'object') {
    if (methods.oauth2.enabled === false) {
      google = false;
    } else if (Array.isArray(methods.oauth2.providers)) {
      google = methods.oauth2.providers.some(
        (p) => String(p?.name || '').trim().toLowerCase() === 'google',
      );
    }
  }

  return { password, google };
}

/** Consulta metodos de acceso habilitados en PocketBase con cache breve y fallback offline. */
export async function getLoginAvailability({ force = false } = {}) {
  const now = Date.now();
  if (!force && loginAvailabilityCache.value && now < loginAvailabilityCache.expiresAt) {
    return loginAvailabilityCache.value;
  }

  if (!force && loginAvailabilityPending) {
    return loginAvailabilityPending;
  }

  loginAvailabilityPending = (async () => {
    try {
      const methods = await pb.collection('users').listAuthMethods();
      const parsed = parseAuthMethodsResponse(methods);
      loginAvailabilityCache = {
        value: parsed,
        expiresAt: Date.now() + LOGIN_AVAILABILITY_TTL_MS,
      };
      return parsed;
    } catch {
      return { password: true, google: true };
    } finally {
      loginAvailabilityPending = null;
    }
  })();

  return loginAvailabilityPending;
}

/** Rol de la app desde la coleccion admins (admin | collaborator | regular). */
export async function fetchRole(email) {
  if (!email) return 'regular';
  try {
    const cleanEmail = escapeFilterValue(String(email).toLowerCase().trim());
    const res = await pb.collection('admins').getList(1, 1, {
      filter: `email = "${cleanEmail}"`,
    });
    if (res.items.length) return res.items[0].role;
  } catch (e) {
    console.warn('fetchRole:', e?.message);
  }
  return 'regular';
}

export async function listRoles() {
  const res = await pb.collection('admins').getFullList({ sort: 'email' });
  return res.map((r) => ({ id: r.id, email: r.email, role: r.role }));
}

/** Cuentas registradas en PocketBase (coleccion users). */
export async function listUsers() {
  const res = await pb.collection('users').getFullList({ sort: 'email' });
  return res.map((u) => ({
    id: u.id,
    email: (u.email || '').toLowerCase(),
    name: u.name || '',
    username: u.username || '',
    created: (u.created || '').slice(0, 10),
  }));
}

export async function setRole(email, role) {
  const e = String(email || '').toLowerCase().trim();
  const cleanEmail = escapeFilterValue(e);
  const existing = await pb.collection('admins').getList(1, 1, {
    filter: `email = "${cleanEmail}"`,
  });
  if (existing.items.length) {
    await pb.collection('admins').update(existing.items[0].id, { role });
  } else {
    await pb.collection('admins').create({ email: e, role });
  }
}

export async function removeRole(email) {
  const e = String(email || '').toLowerCase().trim();
  const cleanEmail = escapeFilterValue(e);
  const existing = await pb.collection('admins').getList(1, 1, {
    filter: `email = "${cleanEmail}"`,
  });
  if (existing.items.length) {
    await pb.collection('admins').delete(existing.items[0].id);
  }
}

// ================= Sincronizacion de datasets =================
// Cada dataset vive como registro JSON en la coleccion `datasets` filtrado por orgId = 'pirotecnia-1'.

const recordIds = {}; // `${orgId}:${name}` -> record id en PB

function datasetKey(orgId, name) {
  return `${orgId || ORG_ID}:${name}`;
}

export async function loadDataset(orgId, name) {
  const targetOrg = orgId || ORG_ID;
  const key = datasetKey(targetOrg, name);
  const res = await pb.collection('datasets').getList(1, 1, {
    filter: `orgId = "${escapeFilterValue(targetOrg)}" && name = "${escapeFilterValue(name)}"`,
  });
  if (res.items.length) {
    recordIds[key] = res.items[0].id;
    return res.items[0].data;
  }
  return undefined;
}

export async function saveDataset(orgId, name, data) {
  const targetOrg = orgId || ORG_ID;
  const key = datasetKey(targetOrg, name);

  if (recordIds[key]) {
    try {
      await pb.collection('datasets').update(recordIds[key], { data });
      return;
    } catch (err) {
      if (err?.status === 404) {
        delete recordIds[key];
      } else {
        throw err;
      }
    }
  }

  try {
    const rec = await pb.collection('datasets').create({ orgId: targetOrg, name, data });
    recordIds[key] = rec.id;
  } catch (e) {
    // Carrera entre dispositivos o registro preexistente -> recargar ID y actualizar
    await loadDataset(targetOrg, name);
    if (recordIds[key]) {
      await pb.collection('datasets').update(recordIds[key], { data });
    } else {
      throw e;
    }
  }
}

export function subscribeDatasets(orgId, onChange) {
  const targetOrg = typeof orgId === 'function' ? ORG_ID : (orgId || ORG_ID);
  const handler = typeof orgId === 'function' ? orgId : onChange;
  if (typeof handler !== 'function') return () => {};

  try {
    const subPromise = pb.collection('datasets').subscribe('*', (e) => {
      if (e.record?.orgId !== targetOrg) return;
      noteRecordId(e.record.name, e.record.id, targetOrg);
      handler(e.record.name, e.record.data, e.record.id);
    });
    if (subPromise && typeof subPromise.catch === 'function') {
      subPromise.catch((err) => {
        console.warn('realtime no disponible:', err?.message);
      });
    }
  } catch (err) {
    console.warn('realtime no disponible:', err?.message);
  }

  return () => {
    try {
      pb.collection('datasets').unsubscribe('*');
    } catch {
      /* noop */
    }
  };
}

export function noteRecordId(name, id, orgId = ORG_ID) {
  if (!name || !id) return;
  const key = datasetKey(orgId, name);
  if (!recordIds[key]) recordIds[key] = id;
}

export async function pingPB() {
  try {
    const r = await fetch(`${PB_URL}/api/health`, { signal: AbortSignal.timeout(6000) });
    return r.ok;
  } catch {
    return false;
  }
}

export async function uploadProductMedia(blobOrFile, productId = '') {
  if (!pb.authStore.isValid) {
    throw new Error('Sesión de PocketBase no válida para subir multimedia.');
  }
  if (!blobOrFile) {
    throw new Error('Archivo multimedia inválido.');
  }
  const formData = new FormData();
  formData.append('file', blobOrFile, `prod_${Date.now()}.jpg`);
  formData.append('productId', String(productId || ''));
  formData.append('orgId', ORG_ID);

  const rec = await pb.collection('pirotecnia_media').create(formData);
  return pb.files.getUrl(rec, rec.file);
}
