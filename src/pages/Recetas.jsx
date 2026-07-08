import { useState, useEffect, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import { useLocalStorage } from '../hooks/useLocalStorage';
import pb from '../pocketbase';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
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
  const { inventory, demographics } = useArocha();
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

  const costPerPortion = (r, seen = new Set()) => {
    if (!r || seen.has(r.id)) return 0;
    seen.add(r.id);
    let total = 0;
    for (const ing of (r.ingredients || [])) {
      if (ing.isSubRecipe && ing.subRecipeId && recById.has(ing.subRecipeId)) {
        const sub = recById.get(ing.subRecipeId);
        total += costPerPortion(sub, seen) * ((Number(ing.netRawGrams) || 0) / (sub.totals?.yieldGrams || 1000));
      } else total += Number(ing.cost) || 0;
    }
    const cpp = total / Math.max(1, r.portions || 1);
    return cpp > 0 ? cpp : (Number(r.totals?.costPerPortion) || 0);
  };

  // Explosión recursiva: acumula ingredientes base (resolviendo sub-recetas)
  const explode = (recipeId, scale, acc, seen) => {
    const r = recById.get(recipeId);
    if (!r || seen.has(recipeId)) return;
    const seen2 = new Set(seen); seen2.add(recipeId);
    for (const ing of (r.ingredients || [])) {
      const grams = (Number(ing.netRawGrams) || 0) * scale;
      if (ing.isSubRecipe && ing.subRecipeId && recById.has(ing.subRecipeId)) {
        const sub = recById.get(ing.subRecipeId);
        explode(ing.subRecipeId, grams / (sub.totals?.yieldGrams || 1000), acc, seen2);
      } else {
        const key = ing.name.trim();
        const e = acc.get(key) || { name: key, grams: 0, cost: 0 };
        e.grams += grams; e.cost += (Number(ing.cost) || 0) * scale;
        acc.set(key, e);
      }
    }
  };

  const categories = useMemo(() => ['Todas', ...Array.from(new Set(recetario.map((r) => r.category).filter(Boolean)))], [recetario]);
  const filtered = useMemo(() => recetario.filter((r) =>
    (catFilter === 'Todas' || r.category === catFilter) && (vizFilter === 'Todas' || r.viability?.level === vizFilter)
  ).sort((a, b) => { const ca = costPerPortion(a), cb = costPerPortion(b); if ((ca > 0) !== (cb > 0)) return cb > 0 ? 1 : -1; return (b.viability?.score || 0) - (a.viability?.score || 0); }), [recetario, catFilter, vizFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Requisición consolidada del menú (para N comensales)
  const menuReq = useMemo(() => {
    const acc = new Map();
    let kcal = 0, prot = 0, platos = 0;
    for (const m of menu) {
      const r = recById.get(m.recipeId);
      if (!r) continue;
      const scale = (m.veces || 1) * comensales / Math.max(1, r.portions || 1);
      explode(m.recipeId, scale, acc, new Set());
      kcal += (Number(r.totals?.kcalTotal) || 0) * scale;
      prot += (Number(r.totals?.proteinPerPortion) || 0) * Math.max(1, r.portions || 1) * scale;
      platos += (m.veces || 1) * comensales;
    }
    const groups = {}; let totalCost = 0, missingFactor = [];
    for (const e of acc.values()) {
      const cf = corrFactor(e.name);
      const buy = e.grams * cf;
      const inv = invByNorm.get(norm(e.name)) || findCatalog(e.name) && [...invByNorm.values()].find((i) => norm(i.name).includes(norm(e.name)));
      const g = reqCategory(e.name);
      (groups[g] = groups[g] || []).push({ name: e.name, grams: e.grams, cf, buy, cost: e.cost, inBodega: !!inv, hasFactor: hasFactor(e.name) });
      totalCost += e.cost;
      if (!hasFactor(e.name)) missingFactor.push(e.name);
    }
    return { groups, totalCost, kcal, prot, platos, missingFactor, ingredientCount: acc.size };
  }, [menu, comensales, recetario, catalog, mermaAI, inventory]); // eslint-disable-line react-hooks/exhaustive-deps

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
    </>
  );
}
