import { useState, useEffect, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { useLocalStorage } from '../hooks/useLocalStorage';
import pb from '../pocketbase';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const isCarb = (name) => /(arroz|pasta|platano|yuca|pan|maiz|harina|caraota|lenteja|grano)/.test(norm(name));
const fmt = (n) => Number(n || 0).toLocaleString('es-VE', { maximumFractionDigits: 0 });
const usd = (n) => '$' + Number(n || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const vizColor = (lvl) => (lvl === 'Alta' ? 'var(--low)' : lvl === 'Baja' ? 'var(--critical)' : 'var(--medium)');

function reqCategory(name) {
  const n = norm(name);
  if (/(pollo|res|cerdo|carne|pescado|huevo|jamon|tocino|mortadela|camaron|langostino|ave|hueso|lomo|pechuga|solomo|chocozuela)/.test(n)) return 'Proteínas';
  if (/(cebolla|ajo|aji|pimenton|tomate|zanahoria|celery|apio|cilantro|perejil|papa|yuca|platano|verdura|hortaliza|calabacin|puerro|ajoporro|laurel|vegetal|jengibre|cebollin|auyama|eneldo|tomillo|langostino)/.test(n)) return 'Hortalizas y Especias';
  if (/(leche|crema|queso|mantequilla|nata)/.test(n)) return 'Lácteos';
  if (/(harina|arroz|pasta|azucar|sal|aceite|pan|noodle|maiz|lenteja|caraota|grano|vinagre|ron|vino)/.test(n)) return 'Víveres y Abarrotes';
  return 'Otros';
}

export default function Recetas() {
  const { inventory, demographics, kitchenPlan30 } = useArocha();
  const [recetario, setRecetario] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('recetas');
  const [sel, setSel] = useState(null);
  const [catFilter, setCatFilter] = useState('Todas');
  const [vizFilter, setVizFilter] = useState('Todas');
  // Cocina / menú
  const [menu, setMenu] = useLocalStorage('arocha2_menu', []); // [{recipeId, veces}]
  const [comensales, setComensales] = useState(60);
  const [mermaAI, setMermaAI] = useLocalStorage('arocha2_merma_ai', {}); // norm -> factor
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState('');
  const [optCarbs, setOptCarbs] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const load = async (name) => {
          const r = await pb.collection('datasets').getList(1, 1, { filter: `orgId = "arocha-1" && name = "${name}"` });
          return r.items.length ? (r.items[0].data || []) : [];
        };
        const [rec, cat] = await Promise.all([load('recetario'), load('ingredient_catalog')]);
        if (alive) { setRecetario(rec); setCatalog(cat); }
      } catch { /* sin sesión / sin datos */ }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => { if (demographics?.total > 0) setComensales(demographics.total); }, [demographics?.total]);

  const catByNorm = useMemo(() => { const m = new Map(); catalog.forEach((c) => m.set(c.norm || norm(c.commonName), c)); return m; }, [catalog]);
  const recById = useMemo(() => { const m = new Map(); recetario.forEach((r) => m.set(r.id, r)); return m; }, [recetario]);
  const invByNorm = useMemo(() => { const m = new Map(); inventory.forEach((i) => m.set(norm(i.name), i)); return m; }, [inventory]);

  const findCatalog = (name) => {
    const n = norm(name);
    return catByNorm.get(n) || catalog.find((x) => x.norm && x.norm.length > 3 && (n.includes(x.norm) || x.norm.includes(n)));
  };
  const corrFactor = (name) => {
    const n = norm(name);
    if (mermaAI[n]) return mermaAI[n];
    const c = findCatalog(name);
    return c ? (Number(c.correctionFactor) || 1) : 1;
  };
  const hasFactor = (name) => !!(mermaAI[norm(name)] || findCatalog(name));

  // Memoizamos los costos para no recalcularlos miles de veces en el sort()
  const recipeCosts = useMemo(() => {
    const costs = new Map();
    const getCost = (r, seen = new Set()) => {
      if (!r || seen.has(r.id)) return 0;
      if (costs.has(r.id)) return costs.get(r.id);
      seen.add(r.id);
      let total = 0;
      for (const ing of (r.ingredients || [])) {
        if (ing.isSubRecipe && ing.subRecipeId && recById.has(ing.subRecipeId)) {
          const sub = recById.get(ing.subRecipeId);
          total += getCost(sub, seen) * ((Number(ing.netRawGrams) || 0) / (sub.totals?.yieldGrams || 1000));
        } else total += Number(ing.cost) || 0;
      }
      const cpp = total / Math.max(1, r.portions || 1);
      const finalCost = cpp > 0 ? cpp : (Number(r.totals?.costPerPortion) || 0);
      costs.set(r.id, finalCost);
      return finalCost;
    };
    recetario.forEach((r) => getCost(r));
    return costs;
  }, [recetario, recById]);

  const costPerPortion = (r) => r ? (recipeCosts.get(r.id) || 0) : 0;

  // Explosión recursiva: acumula ingredientes base (resolviendo sub-recetas)
  const explode = (recipeId, scale, acc, seen, carbMult = 1.0) => {
    const r = recById.get(recipeId);
    if (!r || seen.has(recipeId)) return;
    const seen2 = new Set(seen); seen2.add(recipeId);
    for (const ing of (r.ingredients || [])) {
      const mult = isCarb(ing.name) ? carbMult : 1.0;
      const grams = (Number(ing.netRawGrams) || 0) * scale * mult;
      if (ing.isSubRecipe && ing.subRecipeId && recById.has(ing.subRecipeId)) {
        const sub = recById.get(ing.subRecipeId);
        explode(ing.subRecipeId, grams / (sub.totals?.yieldGrams || 1000), acc, seen2, carbMult);
      } else {
        const key = ing.name.trim();
        const e = acc.get(key) || { name: key, grams: 0, cost: 0 };
        e.grams += grams; e.cost += (Number(ing.cost) || 0) * scale * mult;
        acc.set(key, e);
      }
    }
  };

  const categories = useMemo(() => ['Todas', ...Array.from(new Set(recetario.map((r) => r.category).filter(Boolean)))], [recetario]);
  const filtered = useMemo(() => recetario.filter((r) =>
    (catFilter === 'Todas' || r.category === catFilter) && (vizFilter === 'Todas' || r.viability?.level === vizFilter)
  ).sort((a, b) => { const ca = costPerPortion(a), cb = costPerPortion(b); if ((ca > 0) !== (cb > 0)) return cb > 0 ? 1 : -1; return (b.viability?.score || 0) - (a.viability?.score || 0); }), [recetario, catFilter, vizFilter, recipeCosts]); // eslint-disable-line react-hooks/exhaustive-deps

  // Requisición consolidada del menú (para N comensales)
  const menuReq = useMemo(() => {
    let baseKcal = 0;
    let baseCarbKcal = 0;
    
    for (const m of menu) {
      const r = recById.get(m.recipeId);
      if (!r) continue;
      const scale = (m.veces || 1) * comensales / Math.max(1, r.portions || 1);
      const rKcal = Number(r.totals?.kcalTotal) || ((Number(r.totals?.kcalPerPortion) || 0) * (r.portions || 1));
      baseKcal += rKcal * scale;
      for (const ing of (r.ingredients || [])) {
        if (isCarb(ing.name)) {
          const ingKcal = Number(ing.nutritional?.kcal) || 0;
          baseCarbKcal += ingKcal * scale;
        }
      }
    }

    const kcalPerPerson = baseKcal / Math.max(1, comensales);
    const deficit = Math.max(0, 2000 - kcalPerPerson);
    const carbKcalPerPerson = baseCarbKcal / Math.max(1, comensales);
    
    let carbMultiplier = 1.0;
    if (deficit > 0 && carbKcalPerPerson > 0) {
      carbMultiplier = (carbKcalPerPerson + deficit) / carbKcalPerPerson;
      if (carbMultiplier > 2.5) carbMultiplier = 2.5;
    }

    const activeMult = optCarbs ? carbMultiplier : 1.0;
    const acc = new Map();
    let kcal = 0, prot = 0, platos = 0;
    
    for (const m of menu) {
      const r = recById.get(m.recipeId);
      if (!r) continue;
      const scale = (m.veces || 1) * comensales / Math.max(1, r.portions || 1);
      explode(m.recipeId, scale, acc, new Set(), activeMult);
      
      let addedKcal = 0;
      let addedProt = 0;
      for (const ing of (r.ingredients || [])) {
        if (isCarb(ing.name)) {
          const ingKcal = Number(ing.nutritional?.kcal) || 0;
          const ingProt = Number(ing.nutritional?.proteinGrams) || 0;
          addedKcal += ingKcal * (activeMult - 1.0);
          addedProt += ingProt * (activeMult - 1.0);
        }
      }
      
      const rKcal = Number(r.totals?.kcalTotal) || ((Number(r.totals?.kcalPerPortion) || 0) * (r.portions || 1));
      const rProt = (Number(r.totals?.proteinPerPortion) || 0) * Math.max(1, r.portions || 1);
      
      kcal += (rKcal + addedKcal) * scale;
      prot += (rProt + addedProt) * scale;
      platos += (m.veces || 1) * comensales;
    }
    
    const groups = {}; let totalCost = 0, missingFactor = [];
    for (const e of acc.values()) {
      const cf = corrFactor(e.name);
      const buy = e.grams * cf;
      const inv = invByNorm.get(norm(e.name)) || (findCatalog(e.name) && inventory.find((i) => norm(i.name).includes(norm(e.name))));
      const g = reqCategory(e.name);
      (groups[g] = groups[g] || []).push({ name: e.name, grams: e.grams, cf, buy, cost: e.cost, inBodega: !!inv, hasFactor: hasFactor(e.name) });
      totalCost += e.cost;
      if (!hasFactor(e.name)) missingFactor.push(e.name);
    }
    
    return { 
      groups, 
      totalCost, 
      kcal, 
      prot, 
      platos, 
      missingFactor, 
      ingredientCount: acc.size,
      carbMultiplier,
      deficit,
      originalKcal: baseKcal
    };
  }, [menu, comensales, recetario, catalog, mermaAI, inventory, optCarbs]);

  const addToMenu = (id) => setMenu((prev) => prev.some((m) => m.recipeId === id) ? prev : [...prev, { recipeId: id, veces: 1 }]);
  const setVeces = (id, v) => setMenu((prev) => prev.map((m) => m.recipeId === id ? { ...m, veces: Math.max(1, Number(v) || 1) } : m));
  const removeMenu = (id) => setMenu((prev) => prev.filter((m) => m.recipeId !== id));

  const estimarMermas = async () => {
    const faltan = Array.from(new Set(menuReq.missingFactor)).slice(0, 25);
    if (!faltan.length) { setAiMsg('Todos los ingredientes ya tienen factor de corrección.'); return; }
    setAiBusy(true); setAiMsg(`Estimando ${faltan.length} mermas con IA…`);
    const upd = { ...mermaAI };
    for (const name of faltan) {
      try {
        const r = await fetch(`/api/arocha/merma?ingredient=${encodeURIComponent(name)}`, { headers: { Authorization: pb.authStore.token || '' } });
        const d = await r.json();
        if (d.correctionFactor) upd[norm(name)] = d.correctionFactor;
      } catch { /* seguir */ }
    }
    setMermaAI(upd); setAiBusy(false); setAiMsg(`✓ ${faltan.length} mermas estimadas con IA.`);
    setTimeout(() => setAiMsg(''), 4000);
  };

  if (loading) return <div className="page-head"><h1 className="page-title">🍲 Recetas y Cocina</h1><p className="page-sub">Cargando recetario…</p></div>;

  return (
    <>
      <div className="page-head no-print">
        <div>
          <h1 className="page-title">🍲 Recetas y Cocina</h1>
          <p className="page-sub">{recetario.length} recetas · {catalog.length} ingredientes · costeo con mermas profesionales.</p>
        </div>
        <div className="login-tabs" style={{ display: 'flex', background: 'var(--card-2)', padding: 4, borderRadius: 9 }}>
          <button className={tab === 'recetas' ? 'btn-primary' : 'btn-ghost'} style={{ padding: '8px 14px', border: 'none' }} onClick={() => setTab('recetas')}>📖 Recetas</button>
          <button className={tab === 'menu' ? 'btn-primary' : 'btn-ghost'} style={{ padding: '8px 14px', border: 'none' }} onClick={() => setTab('menu')}>🍽️ Menú y Requisición {menu.length ? `(${menu.length})` : ''}</button>
          <button className={tab === 'plan30' ? 'btn-primary' : 'btn-ghost'} style={{ padding: '8px 14px', border: 'none' }} onClick={() => setTab('plan30')}>📅 Plan 30 días</button>
        </div>
      </div>

      {recetario.length === 0 && <div className="panel no-print"><p className="empty-state">No hay recetas cargadas. Inicia sesión con tu cuenta real para verlas.</p></div>}

      {tab === 'recetas' && (
        <>
          <div className="panel no-print" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select>
            <select value={vizFilter} onChange={(e) => setVizFilter(e.target.value)}><option>Todas</option><option>Alta</option><option>Media</option><option>Baja</option></select>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-3)', marginLeft: 'auto' }}>Toca ➕ para añadir una receta al menú.</span>
          </div>
          <div className="panel no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
            {filtered.map((r) => { const cpp = costPerPortion(r); const noCost = !(cpp > 0); const inMenu = menu.some((m) => m.recipeId === r.id); return (
              <div key={r.id} className="recipe-card" style={{ background: 'var(--card-2)', border: `1px solid ${inMenu ? 'var(--low)' : 'var(--border-strong)'}`, borderRadius: 12, padding: 14, opacity: noCost ? 0.7 : 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <b style={{ fontSize: '0.9rem', cursor: 'pointer' }} onClick={() => setSel(sel?.id === r.id ? null : r)}>{r.name}</b>
                  <span className="badge" style={{ background: noCost ? 'var(--text-3)' : vizColor(r.viability?.level), color: '#fff', flexShrink: 0 }}>{noCost ? 'Sin costo' : r.viability?.level}</span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-3)', marginTop: 4 }}>{r.category} · {r.code} · {r.portions} porc.{r.week > 0 ? ` · Semana ${r.week}` : ''}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', marginTop: 4, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {Number(r.totals?.kcalPerPortion) > 0 && <span>🔥 {fmt(r.totals.kcalPerPortion)} kcal</span>}
                  {Number(r.totals?.proteinPerPortion) > 0 && <span>🥩 {Number(r.totals.proteinPerPortion).toFixed(0)} g prot</span>}
                  {r.priceCoverage != null && <span style={{ color: r.priceCoverage >= 0.8 ? 'var(--low)' : 'var(--medium)' }} title="ingredientes con precio real de mercado (Central Madeirense y catálogo actualizado)">🏷️ {Math.round(r.priceCoverage * 100)}% precio real</span>}
                </div>
                {!noCost && <div style={{ marginTop: 8, fontWeight: 800, color: 'var(--accent)', fontSize: '1.15rem' }}>{usd(cpp)}<span style={{ fontSize: '0.7rem', color: 'var(--text-3)', fontWeight: 400 }}> /porción</span></div>}
                <button className="btn-sm" style={{ marginTop: 8, width: '100%', background: inMenu ? 'var(--low-bg)' : 'var(--accent)', color: inMenu ? 'var(--low)' : 'var(--accent-ink)' }}
                  onClick={() => (inMenu ? removeMenu(r.id) : addToMenu(r.id))}>{inMenu ? '✓ En el menú' : '➕ Añadir al menú'}</button>
              </div>
            ); })}
          </div>
          {sel && (
            <div className="panel no-print">
              <h3 className="panel-title">{sel.name} — ingredientes (por {sel.portions} porción/es)</h3>
              <div className="table-wrap"><table className="data"><thead><tr><th>Ingrediente</th><th>Neto (g)</th><th>Merma cocción</th><th>Costo</th></tr></thead><tbody>
                {sel.ingredients.map((i, ix) => <tr key={ix}><td style={{ fontWeight: 600 }}>{i.name}{i.isSubRecipe && <span className="badge" style={{ marginLeft: 6, background: 'var(--info-bg)', color: 'var(--info)' }}>sub-receta</span>}</td><td>{fmt(i.netRawGrams)}</td><td>{i.cookingMermaPct ? Math.round(i.cookingMermaPct * 100) + '%' : '—'}</td><td>{usd(i.cost)}</td></tr>)}
              </tbody></table></div>
            </div>
          )}
        </>
      )}

      {tab === 'menu' && (
        <>
          <div className="panel no-print">
            <h3 className="panel-title">🍽️ Menú planificado ({menu.length} platos)</h3>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
              <label style={{ fontSize: '0.85rem' }}>👥 Comensales: <input type="number" min="1" value={comensales} onChange={(e) => setComensales(Number(e.target.value) || 1)} style={{ width: 80, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 7, padding: '6px 10px' }} /></label>
              {demographics?.total > 0 && <button className="btn-ghost btn-sm" onClick={() => setComensales(demographics.total)}>Usar censo ({demographics.total})</button>}
            </div>
            {menu.length === 0 ? <p className="empty-state">Añade recetas desde la pestaña 📖 Recetas.</p> : (
              <div className="table-wrap"><table className="data"><thead><tr><th>Receta</th><th>Veces</th><th>$/porción</th><th /></tr></thead><tbody>
                {menu.map((m) => { const r = recById.get(m.recipeId); if (!r) return null; return (
                  <tr key={m.recipeId}><td style={{ fontWeight: 600 }}>{r.name}</td>
                    <td><input type="number" min="1" value={m.veces} onChange={(e) => setVeces(m.recipeId, e.target.value)} style={{ width: 60, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 6, padding: '4px 8px' }} /></td>
                    <td>{usd(costPerPortion(r))}</td>
                    <td><button className="btn-ghost btn-sm" style={{ color: 'var(--critical)' }} onClick={() => removeMenu(m.recipeId)}>✕</button></td></tr>
                ); })}
              </tbody></table></div>
            )}
          </div>

          {menu.length > 0 && (
            <>
              {/* Recomendación de Carbohidratos para cerrar la brecha calórica */}
              {menuReq.deficit > 0 && (
                <div className="panel alert-panel no-print" style={{
                  background: optCarbs ? 'var(--low-bg)' : 'var(--medium-bg)',
                  borderLeft: `5px solid ${optCarbs ? 'var(--low)' : 'var(--medium)'}`,
                  borderRadius: 12,
                  padding: 16,
                  marginBottom: 16,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 16
                }}>
                  <div style={{ flex: 1 }}>
                    <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, color: optCarbs ? 'var(--low)' : 'var(--medium)' }}>
                      <span>💡</span> {optCarbs ? 'Optimización de Acompañantes Activa' : 'Brecha Calórica Detectada'}
                    </h4>
                    <p style={{ margin: '6px 0 0 0', fontSize: '0.82rem', color: 'var(--text-2)', lineHeight: '1.3' }}>
                      {optCarbs 
                        ? `Se ha aplicado un multiplicador de x${menuReq.carbMultiplier.toFixed(2)} a los acompañantes (arroz, pasta, plátano, etc.) aumentando las calorías a ${fmt(menuReq.kcal / comensales)} kcal/persona por un costo extra mínimo.`
                        : `La proteína cubre el ${Math.round(menuReq.prot / comensales / 55 * 100)}% de la meta, pero la energía solo cubre el ${Math.round(menuReq.originalKcal / comensales / 2000 * 100)}% (${fmt(menuReq.originalKcal / comensales)} de 2.000 kcal). Puedes agrandar los acompañantes económicos para cerrar la brecha de forma barata.`
                      }
                    </p>
                  </div>
                  <button 
                    className="btn-primary" 
                    style={{ 
                      background: optCarbs ? 'var(--low)' : 'var(--medium)', 
                      color: '#fff',
                      border: 'none', 
                      borderRadius: 8, 
                      padding: '8px 16px',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                    onClick={() => setOptCarbs(!optCarbs)}
                  >
                    {optCarbs ? 'Restablecer Porciones' : 'Optimizar Acompañantes'}
                  </button>
                </div>
              )}

              {/* Mediciones de cocina */}
              <div className="stats-grid no-print">
                <div className="stat-card"><span className="ico">💵</span><div className="num">{usd(menuReq.totalCost)}</div><div className="lbl">Costo total del menú</div><div className="extra">para {comensales} comensales</div></div>
                <div className="stat-card"><span className="ico">🙍</span><div className="num">{usd(menuReq.totalCost / Math.max(1, comensales))}</div><div className="lbl">Costo por persona</div><div className="extra">≈ {usd((menuReq.totalCost / Math.max(1, comensales)) * 30)}/mes por persona</div></div>
                <div className="stat-card"><span className="ico">🔥</span><div className="num">{fmt(menuReq.kcal / Math.max(1, comensales))}</div><div className="lbl">kcal por persona</div><div className="extra">{Math.round((menuReq.kcal / Math.max(1, comensales)) / 2000 * 100)}% de la meta diaria (2.000)</div></div>
                <div className="stat-card"><span className="ico">🥩</span><div className="num">{fmt(menuReq.prot / Math.max(1, comensales))} g</div><div className="lbl">Proteína por persona</div><div className="extra">{Math.round((menuReq.prot / Math.max(1, comensales)) / 55 * 100)}% de la meta (55 g)</div></div>
                <div className="stat-card"><span className="ico">📦</span><div className="num">{menuReq.ingredientCount}</div><div className="lbl">Insumos a gestionar</div><div className="extra">{Object.values(menuReq.groups).flat().filter((x) => x.inBodega).length} en bodega</div></div>
              </div>

              <div className="panel">
                <div className="page-head no-print" style={{ marginBottom: 12 }}>
                  <h3 className="panel-title" style={{ margin: 0 }}>📋 Requisición de compra consolidada — {comensales} comensales</h3>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {menuReq.missingFactor.length > 0 && <button className="btn-ghost btn-sm" onClick={estimarMermas} disabled={aiBusy}>{aiBusy ? '🤖 Estimando…' : `🤖 Estimar ${new Set(menuReq.missingFactor).size} mermas (IA)`}</button>}
                    <button className="btn-ghost" onClick={() => window.print()}>🖨️ Imprimir requisa</button>
                  </div>
                </div>
                {aiMsg && <div className="badge adquirido no-print" style={{ display: 'inline-block', marginBottom: 10, textTransform: 'none', padding: 8 }}>{aiMsg}</div>}
                <p className="page-sub" style={{ marginBottom: 12 }}>Costo total <b style={{ color: 'var(--accent)' }}>{usd(menuReq.totalCost)}</b> · <b>{usd(menuReq.totalCost / Math.max(1, comensales))}</b>/persona · gramos <b>a comprar</b> con factor de corrección aplicado.</p>
                {Object.entries(menuReq.groups).sort().map(([grp, items]) => (
                  <div key={grp} style={{ marginBottom: 14 }}>
                    <h4 style={{ fontSize: '0.85rem', color: 'var(--accent-light)', borderBottom: '1px solid var(--border)', paddingBottom: 4, marginBottom: 6 }}>{grp} ({items.length})</h4>
                    <div className="table-wrap"><table className="data"><thead><tr><th>Ingrediente</th><th>Neto (g)</th><th>F. Corr.</th><th>A comprar (g)</th><th>Costo</th><th>Bodega</th></tr></thead><tbody>
                      {items.sort((a, b) => b.buy - a.buy).map((it, i) => (
                        <tr key={i}>
                          <td style={{ fontWeight: 600 }}>{it.name}</td>
                          <td>{fmt(it.grams)}</td>
                          <td>{it.cf.toFixed(2)}{!it.hasFactor && <span title="factor por defecto — usa la IA" style={{ color: 'var(--medium)' }}> ⚠️</span>}</td>
                          <td style={{ fontWeight: 700 }}>{it.buy >= 1000 ? (it.buy / 1000).toFixed(2) + ' kg' : fmt(it.buy) + ' g'}</td>
                          <td>{usd(it.cost)}</td>
                          <td>{it.inBodega ? <span className="badge adquirido">✓</span> : <span className="badge critico">comprar</span>}</td>
                        </tr>
                      ))}
                    </tbody></table></div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {tab === 'plan30' && (
        !kitchenPlan30 ? (
          <div className="panel"><p className="empty-state">El plan de 30 días se genera con el recetario profesional. Inicia sesión con tu cuenta real para verlo.</p></div>
        ) : (
          <>
            <div className="stats-grid no-print">
              <div className="stat-card"><span className="ico">💵</span><div className="num">{usd(kitchenPlan30.monthTotal)}</div><div className="lbl">Presupuesto de comida / mes</div><div className="extra">{kitchenPlan30.comensales} comensales × 30 días</div></div>
              <div className="stat-card"><span className="ico">🙍</span><div className="num">{usd(kitchenPlan30.perCapitaDay)}</div><div className="lbl">Costo per cápita / día</div><div className="extra">{usd(kitchenPlan30.perCapitaMonth)}/mes por persona</div></div>
              <div className="stat-card"><span className="ico">🔥</span><div className="num">{fmt(kitchenPlan30.kcalPerPersonDay)}</div><div className="lbl">kcal / persona / día</div><div className="extra">{Math.round(kitchenPlan30.kcalPerPersonDay / 2000 * 100)}% de la meta (2.000)</div></div>
              <div className="stat-card"><span className="ico">🥩</span><div className="num">{fmt(kitchenPlan30.protPerPersonDay)} g</div><div className="lbl">Proteína / persona / día</div><div className="extra">{Math.round(kitchenPlan30.protPerPersonDay / 55 * 100)}% de la meta (55 g)</div></div>
              <div className="stat-card"><span className="ico">⏳</span><div className="num" style={{ color: kitchenPlan30.supplyDays <= 3 ? 'var(--critical)' : kitchenPlan30.supplyDays <= 7 ? 'var(--medium)' : 'var(--low)' }}>{kitchenPlan30.supplyDays} días</div><div className="lbl">Abastecimiento en bodega</div><div className="extra">{kitchenPlan30.bottleneck ? `limita: ${kitchenPlan30.bottleneck.name}` : 'sin datos de bodega'}</div></div>
              <div className="stat-card"><span className="ico">🛒</span><div className="num">{usd(kitchenPlan30.buyCost30)}</div><div className="lbl">Compra para 30 días</div><div className="extra">1ª quincena {usd(kitchenPlan30.buyCost15)} · en unidades completas (bultos/cestas)</div></div>
            </div>

            <div className="panel">
              <div className="page-head no-print" style={{ marginBottom: 10 }}>
                <h3 className="panel-title" style={{ margin: 0 }}>📅 Menú de 30 días — {kitchenPlan30.comensales} comensales (censo)</h3>
                <button className="btn-ghost" onClick={() => window.print()}>🖨️ Imprimir plan</button>
              </div>
              <div className="table-wrap"><table className="data"><thead><tr><th>Día</th><th>Desayuno</th><th>Almuerzo</th><th>Cena</th><th>$/persona</th><th>kcal</th></tr></thead><tbody>
                {kitchenPlan30.days.map((d) => (
                  <tr key={d.day}>
                    <td style={{ fontWeight: 700 }}>{d.day}</td>
                    {d.meals.map((m) => <td key={m.meal} style={{ fontSize: '0.8rem' }}>{m.recipes.map((r) => r.name).join(' + ') || '—'}</td>)}
                    <td style={{ fontWeight: 600 }}>{usd(d.costPerPerson)}</td>
                    <td>{fmt(d.kcalPerPerson)}</td>
                  </tr>
                ))}
              </tbody></table></div>
            </div>

            <div className="panel">
              <h3 className="panel-title">📦 Bodega vs plan — días de abastecimiento y compra ({kitchenPlan30.inBodegaCount} ítems)</h3>
              <p className="page-sub" style={{ marginBottom: 10 }}>Demanda real del plan (con merma aplicada) contra el stock actual. "A comprar" ya descuenta lo que hay en bodega.</p>
              <div className="table-wrap"><table className="data"><thead><tr><th>Ítem de bodega</th><th>Demanda 30d</th><th>En bodega</th><th>Días</th><th>Comprar 15d</th><th>Comprar 30d</th><th>Costo 30d</th></tr></thead><tbody>
                {kitchenPlan30.rows.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600 }} title={r.ingredients.join(', ')}>{r.name}</td>
                    <td>{(r.demand30 / 1000).toFixed(1)} kg</td>
                    <td>{r.stock} {r.unit}{r.stockGrams > 0 ? ` (${(r.stockGrams / 1000).toFixed(0)} kg)` : ''}</td>
                    <td><span className="badge" style={{ background: r.daysLeft <= 3 ? 'var(--critical)' : r.daysLeft <= 7 ? 'var(--medium)' : 'var(--low)', color: '#fff' }}>{r.daysLeft >= 999 ? '∞' : r.daysLeft}</span></td>
                    <td>{r.units15 !== null ? `${r.units15} ${r.unit}` : `${(r.buy15 / 1000).toFixed(1)} kg`}</td>
                    <td style={{ fontWeight: 700 }}>{r.units30 !== null ? `${r.units30} ${r.unit}` : `${(r.buy30 / 1000).toFixed(1)} kg`}</td>
                    <td>{usd(r.cost30)}</td>
                  </tr>
                ))}
              </tbody></table></div>
              {kitchenPlan30.unmatchedRows.length > 0 && (
                <>
                  <h4 style={{ fontSize: '0.85rem', color: 'var(--medium)', margin: '14px 0 6px' }}>🆕 No registrados en bodega ({kitchenPlan30.unmatchedRows.length}) — comprar completo</h4>
                  <div className="table-wrap"><table className="data"><thead><tr><th>Ingrediente</th><th>Necesario 30d</th><th>Costo est.</th></tr></thead><tbody>
                    {kitchenPlan30.unmatchedRows.map((r, i) => (
                      <tr key={i}><td>{r.name}</td><td>{(r.buy30 / 1000).toFixed(1)} kg</td><td>{usd(r.cost30)}</td></tr>
                    ))}
                  </tbody></table></div>
                </>
              )}
            </div>
          </>
        )
      )}
    </>
  );
}
