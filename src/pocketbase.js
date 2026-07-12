import PocketBase from 'pocketbase';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';

/**
 * Backend auto-alojado en el VPS (PocketBase detras de Caddy con HTTPS).
 * La URL es publica (no es un secreto); se puede sobreescribir con
 * VITE_POCKETBASE_URL para apuntar a otro servidor o dominio propio.
 */
export const PB_URL = import.meta.env.VITE_POCKETBASE_URL || 'https://pb.157.173.104.214.nip.io';

const pb = new PocketBase(PB_URL);
pb.autoCancellation(false);

export default pb;

export function pbUser() {
  return pb.authStore.isValid ? pb.authStore.model : null;
}

// Arocha comparte la coleccion `users` con Alacena. Marcamos el origen en el
// `username` (`arc_<id>`) para que el panel de Personal distinga a la gente del
// refugio de los consumidores de Alacena (`alc_`). Solo marca si esta sin marcar.
async function marcarOrigenArocha(rec) {
  try {
    const u = String(rec?.username || '');
    if (rec?.id && !u.startsWith('arc_') && !u.startsWith('alc_')) {
      await pb.collection('users').update(rec.id, { username: `arc_${rec.id}` });
    }
  } catch { /* cosmetico: no bloquea el login */ }
}

export async function loginPassword(email, password) {
  const auth = await pb.collection('users').authWithPassword(email, password);
  marcarOrigenArocha(auth.record);
  return auth.record;
}

export async function registerUser(name, email, password) {
  await pb.collection('users').create({ name, email, password, passwordConfirm: password, emailVisibility: true });
  const rec = await loginPassword(email, password);
  marcarOrigenArocha(rec);
  return rec;
}

export async function loginGoogle() {
  // Requiere Client ID/Secret de Google en el panel de PocketBase (Auth providers)
  const isNative = Capacitor.isNativePlatform();
  try {
    const auth = await pb.collection('users').authWithOAuth2({
      provider: 'google',
      // En el APK: abrir el OAuth en una Custom Tab SUPERPUESTA (Capacitor Browser).
      // Con window.open el WebView se va a segundo plano, Android lo pausa y el
      // mensaje realtime que completa el login se pierde ("Failed to authenticate").
      ...(isNative
        ? { urlCallback: async (url) => { await Browser.open({ url }); } }
        : {}),
    });
    if (isNative) { try { await Browser.close(); } catch { /* ya cerrada */ } }
    // Las cuentas creadas por OAuth nacen con emailVisibility=false y sin nombre:
    // el panel de Personal las ve como "(sin correo visible)". Se auto-repara aqui.
    try {
      const rec = auth.record;
      const patch = {};
      if (!rec.emailVisibility) patch.emailVisibility = true;
      if (!rec.name && auth.meta?.name) patch.name = auth.meta.name;
      const u = String(rec.username || '');
      if (!u.startsWith('arc_') && !u.startsWith('alc_')) patch.username = `arc_${rec.id}`;
      if (Object.keys(patch).length) await pb.collection('users').update(rec.id, patch);
    } catch { /* cosmetico: no bloquea el login */ }
    return auth.record;
  } catch (e) {
    if (isNative) { try { await Browser.close(); } catch { /* noop */ } }
    const msg = String(e?.message || '');
    // Blindaje ante desajustes de formato SDK<->servidor (authProviders vs oauth2.providers)
    if (/providers|oauth2|undefined/i.test(msg)) {
      throw new Error('El acceso con Google no está disponible ahora. Entra con tu correo y contraseña.');
    }
    throw e;
  }
}

export function logoutPB() {
  pb.authStore.clear();
}

/** Rol de la app desde la coleccion admins (admin | collaborator | regular). */
export async function fetchRole(email) {
  if (!email) return 'regular';
  try {
    const res = await pb.collection('admins').getList(1, 1, {
      filter: `email = "${email.toLowerCase().replace(/"/g, '')}"`,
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

/** Todas las cuentas registradas en la app (coleccion users). */
export async function listUsers() {
  const res = await pb.collection('users').getFullList({ sort: 'email' });
  return res.map((u) => ({
    id: u.id,
    email: (u.email || '').toLowerCase(),
    name: u.name || '',
    created: (u.created || '').slice(0, 10),
  }));
}

export async function setRole(email, role) {
  const e = email.toLowerCase().trim();
  const existing = await pb.collection('admins').getList(1, 1, { filter: `email = "${e.replace(/"/g, '')}"` });
  if (existing.items.length) {
    await pb.collection('admins').update(existing.items[0].id, { role });
  } else {
    await pb.collection('admins').create({ email: e, role });
  }
}

export async function removeRole(email) {
  const e = email.toLowerCase().trim();
  const existing = await pb.collection('admins').getList(1, 1, { filter: `email = "${e.replace(/"/g, '')}"` });
  if (existing.items.length) await pb.collection('admins').delete(existing.items[0].id);
}

// ================= Sincronizacion de datasets =================
// Cada dataset (wallet, inventory, people, ...) vive como UN registro JSON
// en la coleccion `datasets` del VPS. Multi-dispositivo via realtime.

const recordIds = {}; // name -> record id en PB

export async function loadDataset(orgId, name) {
  const res = await pb.collection('datasets').getList(1, 1, {
    filter: `orgId = "${orgId}" && name = "${name}"`,
  });
  if (res.items.length) {
    recordIds[name] = res.items[0].id;
    return res.items[0].data;
  }
  return undefined;
}

export async function saveDataset(orgId, name, data) {
  if (recordIds[name]) {
    await pb.collection('datasets').update(recordIds[name], { data });
  } else {
    try {
      const rec = await pb.collection('datasets').create({ orgId, name, data });
      recordIds[name] = rec.id;
    } catch (e) {
      // carrera: otro dispositivo lo creo primero -> recargar id y actualizar
      const existing = await loadDataset(orgId, name);
      if (recordIds[name]) await pb.collection('datasets').update(recordIds[name], { data });
      else throw e;
    }
  }
}

export function subscribeDatasets(onChange) {
  // onChange(name, data) cuando otro dispositivo guarda
  try {
    pb.collection('datasets').subscribe('*', (e) => {
      if (e.record) onChange(e.record.name, e.record.data, e.record.id);
    });
  } catch (err) {
    console.warn('realtime no disponible:', err?.message);
  }
  return () => { try { pb.collection('datasets').unsubscribe('*'); } catch { /* noop */ } };
}

export function noteRecordId(name, id) {
  if (id && !recordIds[name]) recordIds[name] = id;
}

export async function pingPB() {
  try {
    const r = await fetch(`${PB_URL}/api/health`, { signal: AbortSignal.timeout(6000) });
    return r.ok;
  } catch {
    return false;
  }
}
