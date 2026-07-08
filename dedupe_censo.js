import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import PocketBase from 'pocketbase';

// ---------------------------------------------------------------------------
// Repara ids de persona DUPLICADOS en el dataset `people` (org arocha-1).
//
// Causa raiz: seed_censo.js generaba ids como `p${Date.now()}${random*1000}`.
// Dentro del bucle de seed, Date.now() es constante y random*1000 solo tiene
// 1000 valores => con decenas de personas colisiona (paradoja del cumpleanos).
// Eso disparaba el warning de React "two children with the same key".
//
// Este script NO borra a nadie: a cada registro cuyo id ya se vio, le asigna un
// id nuevo y unico (se conserva el primero). Asi todas las personas siguen en el
// censo, pero con ids unicos.
//
// Uso:
//   node dedupe_censo.js            -> DRY RUN (solo reporta, no escribe)
//   node dedupe_censo.js --apply    -> aplica los cambios en PocketBase
// ---------------------------------------------------------------------------

// Cargar variables de entorno desde .env.local
try {
  const envPath = path.resolve('.env.local');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        const key = match[1];
        let value = match[2] || '';
        if (value.startsWith('"') && value.endsWith('"')) value = value.substring(1, value.length - 1);
        process.env[key] = value.trim();
      }
    }
  }
} catch (e) { /* sin .env.local */ }

const PB_URL = process.env.AROCHA_PB_URL || 'https://pb.157.173.104.214.nip.io';
const PB_USER = process.env.AROCHA_PB_USER;
const PB_PASS = process.env.AROCHA_PB_PASS;
const ORG = 'arocha-1';
const APPLY = process.argv.includes('--apply');

function newPersonId() {
  return `p${Date.now()}${randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

async function run() {
  if (!PB_USER || !PB_PASS) {
    console.log('Error: Configura AROCHA_PB_USER y AROCHA_PB_PASS en .env.local');
    return;
  }

  const pb = new PocketBase(PB_URL);
  try {
    console.log(`Autenticando con: ${PB_USER}`);
    try {
      await pb.collection('users').authWithPassword(PB_USER, PB_PASS);
    } catch (err) {
      console.log('Fallo auth en users, intentando como admin...');
      await pb.admins.authWithPassword(PB_USER, PB_PASS);
    }
    console.log('OK autenticacion exitosa.');

    const listRes = await pb.collection('datasets').getList(1, 1, {
      filter: `orgId = "${ORG}" && name = "people"`,
    });

    if (listRes.items.length === 0) {
      console.log('No existe el dataset "people" para esta org. Nada que hacer.');
      return;
    }

    const recordId = listRes.items[0].id;
    const people = Array.isArray(listRes.items[0].data) ? listRes.items[0].data : [];
    console.log(`Poblacion actual: ${people.length} personas.`);

    // Detectar y reparar ids duplicados (o vacios)
    const seen = new Set();
    const remaps = []; // { name, oldId, newId }
    const fixed = people.map((p) => {
      if (!p || typeof p !== 'object') return p;
      const id = p.id;
      if (!id || seen.has(id)) {
        let newId = newPersonId();
        while (seen.has(newId)) newId = newPersonId();
        seen.add(newId);
        remaps.push({ name: p.name || '(sin nombre)', oldId: id || '(vacio)', newId });
        return { ...p, id: newId };
      }
      seen.add(id);
      return p;
    });

    if (remaps.length === 0) {
      console.log('No se encontraron ids duplicados. El censo ya esta limpio. ✅');
      return;
    }

    console.log(`\nSe encontraron ${remaps.length} registro(s) con id duplicado/vacio:`);
    for (const r of remaps) {
      console.log(`  - ${r.name}: ${r.oldId}  ->  ${r.newId}`);
    }

    // Cuantos ids distintos estaban colisionados
    const collidedIds = new Set(remaps.map((r) => r.oldId));
    console.log(`\nIds unicos afectados por colision: ${collidedIds.size}`);

    if (!APPLY) {
      console.log('\n[DRY RUN] No se escribio nada. Ejecuta con --apply para guardar los cambios.');
      return;
    }

    await pb.collection('datasets').update(recordId, { data: fixed });
    console.log(`\n✅ Aplicado: ${remaps.length} id(s) reasignado(s). Ninguna persona fue eliminada.`);
  } catch (e) {
    console.error('Error:', e.message);
  }
}

run();
