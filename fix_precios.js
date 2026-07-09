import fs from 'fs';
import path from 'path';
import PocketBase from 'pocketbase';

// ---------------------------------------------------------------------------
// Auditoria y reparacion de unitCost rotos en el inventario (dataset inventory).
// Causa tipica: matches erroneos del scraper de precios en categorias no-food.
//
// Uso:
//   node fix_precios.js            -> DRY RUN: lista sospechosos y que haria
//   node fix_precios.js --apply    -> aplica overrides + limpieza de outliers
// ---------------------------------------------------------------------------

try {
  const envPath = path.resolve('.env.local');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (m) {
        let v = m[2] || '';
        if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
        process.env[m[1]] = v.trim();
      }
    }
  }
} catch (e) {}

const PB_URL = process.env.AROCHA_PB_URL || 'https://pb.157.173.104.214.nip.io';
const PB_USER = process.env.AROCHA_PB_USER;
const PB_PASS = process.env.AROCHA_PB_PASS;
const ORG = 'arocha-1';
const APPLY = process.argv.includes('--apply');

const norm = (s) => String(s || '').toLowerCase()
  .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
  .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n').trim();

// Overrides manuales (USD por unidad). 0 = donacion, sin costo.
const OVERRIDES = {
  // OJO: el orden importa — la clave mas especifica va primero
  'bolsas blancas para papelera (paq': 1.67, // paquete de 15 uds (~$0.11/bolsa) — correcto
  'bolsas blancas para papelera': 0.12,   // bolsa individual ~$0.10-0.15
  'ganchos para carpeta': 0.25,           // gancho/clip individual
  'sillas de colores': 8,                 // silla plastica estandar
  'sillas plasticas': 8,                  // idem — $100/u era un match roto del scraper
  'paraban medico': 150,                  // biombo clinico realista
  'colchones': 0,                         // DONACION — instruccion del usuario
};

// Tope maximo razonable de unitCost por categoria (USD/unidad).
const CAT_CAPS = {
  'Alimentos': 120, 'Hortalizas y Verduras': 80, 'Comida preparada': 50,
  'Medicinas': 60, 'Insumos médicos': 200, 'Higiene': 40, 'Limpieza': 60,
  'Químicos y Detergentes': 120, 'Contenedores y Desechos': 120,
  'Artículos Personales': 60, 'Ropa': 40, 'Colchonetas': 80,
  'Electrodomésticos': 1500, 'Mobiliario': 250, 'Oficina': 30,
  'Iluminación': 60, 'Bebés': 60, 'Energía/Gas': 300, 'Juguetes': 40,
};

async function run() {
  if (!PB_USER || !PB_PASS) { console.log('Faltan AROCHA_PB_USER / AROCHA_PB_PASS'); return; }
  const pb = new PocketBase(PB_URL);
  try { await pb.collection('users').authWithPassword(PB_USER, PB_PASS); }
  catch { await pb.admins.authWithPassword(PB_USER, PB_PASS); }
  console.log('OK auth.');

  const res = await pb.collection('datasets').getList(1, 1, { filter: `orgId = "${ORG}" && name = "inventory"` });
  if (!res.items.length) { console.log('No hay dataset inventory.'); return; }
  const recordId = res.items[0].id;
  const inv = res.items[0].data || [];
  console.log(`Inventario: ${inv.length} items.\n`);

  let changes = 0;
  const report = [];
  const fixed = inv.map((it) => {
    const n = norm(it.name);
    const cost = Number(it.unitCost) || 0;
    const stock = Number(it.stock) || 0;
    const cap = CAT_CAPS[it.category] ?? 200;

    // 1) override manual
    for (const [key, val] of Object.entries(OVERRIDES)) {
      if (n.includes(key)) {
        if (cost !== val) {
          report.push(`OVERRIDE  ${it.name} [${it.category}]: $${cost} -> $${val}  (total antes: $${(cost * stock).toFixed(0)})`);
          changes++;
          return { ...it, unitCost: val, price_usd: val, price_source: 'manual_fix', price_locked: true };
        }
        return { ...it, price_locked: true }; // ya esta bien: solo blindar
      }
    }
    // 2) outlier por tope de categoria -> se ANULA el precio roto (queda 0 = sin valorar)
    if (cost > cap) {
      report.push(`OUTLIER   ${it.name} [${it.category}]: $${cost} > tope $${cap}  (total: $${(cost * stock).toFixed(0)}) -> se anula a 0`);
      changes++;
      return { ...it, unitCost: 0, price_usd: 0, price_source: 'outlier_reset' };
    }
    // 3) sospechoso informativo (no se toca): valor total del item muy alto
    if (cost * stock > 3000 && it.category !== 'Electrodomésticos') {
      report.push(`REVISAR?  ${it.name} [${it.category}]: $${cost} x ${stock} = $${(cost * stock).toFixed(0)} (no se modifica)`);
    }
    return it;
  });

  console.log(report.length ? report.join('\n') : 'Sin hallazgos.');
  console.log(`\nCambios a aplicar: ${changes}`);

  // ---- Limpieza de refuge_prices (la fuente que el app cruza en vivo) ----
  const rpRes = await pb.collection('datasets').getList(1, 1, { filter: `orgId = "${ORG}" && name = "refuge_prices"` });
  let rpChanges = 0;
  let rpClean = null;
  if (rpRes.items.length) {
    const rp = rpRes.items[0].data || [];
    rpClean = rp.filter((p) => {
      const n = norm(p.item_name);
      const price = Number(p.price_usd) || 0;
      const cap = CAT_CAPS[p.category] ?? 200;
      const isOverridden = Object.keys(OVERRIDES).some((k) => n.includes(k));
      if (isOverridden || price > cap) {
        console.log(`RP-DROP   ${p.item_name} [${p.category || '?'}]: $${price}${isOverridden ? ' (override manual)' : ` > tope $${cap}`}`);
        rpChanges++;
        return false;
      }
      return true;
    });
    console.log(`refuge_prices: ${rp.length} -> ${rpClean.length} entradas (${rpChanges} eliminadas)`);
  }

  if (!APPLY) { console.log('\n[DRY RUN] Nada escrito. Ejecuta con --apply para guardar.'); return; }
  await pb.collection('datasets').update(recordId, { data: fixed });
  if (rpClean && rpChanges) await pb.collection('datasets').update(rpRes.items[0].id, { data: rpClean });
  console.log('\n✅ Inventario y refuge_prices actualizados en PocketBase.');
}

run().catch((e) => { console.error('Error:', e.message); process.exit(1); });
