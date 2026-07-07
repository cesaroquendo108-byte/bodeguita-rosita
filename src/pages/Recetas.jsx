import { useState, useEffect, useMemo } from 'react';
import { useArocha } from '../context/ArochaContext';
import pb from '../pocketbase';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const fmt = (n) => Number(n || 0).toLocaleString('es-VE', { maximumFractionDigits: 0 });
const usd = (n) => '$' + Number(n || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const vizColor = (lvl) => (lvl === 'Alta' ? 'var(--low)' : lvl === 'Baja' ? 'var(--critical)' : 'var(--medium)');

// Categoría de requisa (para agrupar la lista de compras como el Formato de compras)
function reqCategory(name) {
  const n = norm(name);
  if (/(pollo|res|cerdo|carne|pescado|huevo|jamon|tocino|mortadela|camaron|ave|hueso|lomo|pechuga)/.test(n)) return 'Proteínas';
  if (/(cebolla|ajo|aji|pimenton|tomate|zanahoria|celery|apio|cilantro|perejil|papa|yuca|platano|verdura|hortaliza|calabacin|puerro|ajoporro|laurel|vegetal)/.test(n)) return 'Hortalizas y Verduras';
  if (/(leche|crema|queso|mantequilla|nata)/.test(n)) return 'Lácteos';
  if (/(harina|arroz|pasta|azucar|sal|aceite|pan|noodle|maiz|lenteja|caraota|grano)/.test(n)) return 'Víveres';
  return 'Otros';
}

export default function Recetas() {
  const { inventory } = useArocha();
  const [recetario, setRecetario] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState(null);
  const [comensales, setComensales] = useState(50);
  const [catFilter, setCatFilter] = useState('Todas');
  const [vizFilter, setVizFilter] = useState('Todas');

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

  const catByNorm = useMemo(() => { const m = new Map(); catalog.forEach((c) => m.set(c.norm || norm(c.commonName), c)); return m; }, [catalog]);
  const recById = useMemo(() => { const m = new Map(); recetario.forEach((r) => m.set(r.id, r)); return m; }, [recetario]);

  // Factor de corrección (merma de habilitación) de un ingrediente
  const corrFactor = (name) => {
    const n = norm(name);
    let c = catByNorm.get(n);
    if (!c) c = catalog.find((x) => x.norm && x.norm.length > 3 && (n.includes(x.norm) || x.norm.includes(n)));
    return c ? (Number(c.correctionFactor) || 1) : 1;
  };

  // Costo por porción recursivo (resuelve sub-recetas); respaldo al total precalculado
  const costPerPortion = (r, seen = new Set()) => {
    if (!r || seen.has(r.id)) return 0;
    seen.add(r.id);
    let total = 0;
    for (const ing of (r.ingredients || [])) {
      if (ing.isSubRecipe && ing.subRecipeId && recById.has(ing.subRecipeId)) {
        const sub = recById.get(ing.subRecipeId);
        const subCpp = costPerPortion(sub, seen);
        const grams = Number(ing.netRawGrams) || 0;
        const subYield = sub.totals?.yieldGrams || 1000;
        total += subCpp * (grams / subYield);
      } else {
        total += Number(ing.cost) || 0;
      }
    }
    const cpp = total / Math.max(1, r.portions || 1);
    return cpp > 0 ? cpp : (Number(r.totals?.costPerPortion) || 0);
  };

  const categories = useMemo(() => ['Todas', ...Array.from(new Set(recetario.map((r) => r.category).filter(Boolean)))], [recetario]);
  const filtered = useMemo(() => recetario.filter((r) =>
    (catFilter === 'Todas' || r.category === catFilter) &&
    (vizFilter === 'Todas' || r.viability?.level === vizFilter)
  ).sort((a, b) => {
    const ca = costPerPortion(a), cb = costPerPortion(b);
    if ((ca > 0) !== (cb > 0)) return cb > 0 ? 1 : -1;             // recetas con costo primero
    return (b.viability?.score || 0) - (a.viability?.score || 0);
  }), [recetario, catFilter, vizFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Requisa del plato seleccionado escalada por comensales (con factor de corrección)
  const requisa = useMemo(() => {
    if (!sel) return null;
    const factor = comensales / Math.max(1, sel.portions || 1);
    const groups = {};
    let totalCost = 0;
    for (const ing of (sel.ingredients || [])) {
      const net = (Number(ing.netRawGrams) || 0) * factor;
      const cf = corrFactor(ing.name);
      const buy = net * cf;
      const cost = (Number(ing.cost) || 0) * factor;
      totalCost += cost;
      const g = reqCategory(ing.name);
      (groups[g] = groups[g] || []).push({ name: ing.name, net, buy, cf, cost, merma: ing.cookingMermaPct });
    }
    return { groups, totalCost, comensales };
  }, [sel, comensales]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <div className="page-head"><h1 className="page-title">🍲 Recetas y Costos</h1><p className="page-sub">Cargando recetario…</p></div>;

  return (
    <>
      <div className="page-head no-print">
        <div>
          <h1 className="page-title">🍲 Recetas y Costos</h1>
          <p className="page-sub">{recetario.length} recetas estandarizadas · costeo con mermas profesionales · {catalog.length} ingredientes en catálogo.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select>
          <select value={vizFilter} onChange={(e) => setVizFilter(e.target.value)}><option>Todas</option><option>Alta</option><option>Media</option><option>Baja</option></select>
        </div>
      </div>

      {recetario.length === 0 && <div className="panel no-print"><p className="empty-state">No hay recetas cargadas todavía. (Se inyectan desde el recetario en Excel.)</p></div>}

      <div className="panel no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
        {filtered.map((r) => { const cpp = costPerPortion(r); const noCost = !(cpp > 0); return (
          <button key={r.id} onClick={() => setSel(r)} className="recipe-card" style={{ textAlign: 'left', background: sel?.id === r.id ? 'var(--accent-light)' : 'var(--card-2)', border: `1px solid ${sel?.id === r.id ? 'var(--accent)' : 'var(--border-strong)'}`, borderRadius: 12, padding: 14, cursor: 'pointer', opacity: noCost ? 0.7 : 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <b style={{ fontSize: '0.92rem' }}>{r.name}</b>
              <span className="badge" style={{ background: noCost ? 'var(--text-3)' : vizColor(r.viability?.level), color: '#fff', flexShrink: 0 }}>{noCost ? 'Sin costo' : r.viability?.level}</span>
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: 4 }}>{r.category} · {r.code} · {r.portions} porc.</div>
            {noCost
              ? <div style={{ marginTop: 8, fontSize: '0.8rem', color: 'var(--text-3)' }}>Receta incompleta en el Excel</div>
              : <div style={{ marginTop: 8, fontWeight: 800, color: 'var(--accent)', fontSize: '1.2rem' }}>{usd(cpp)}<span style={{ fontSize: '0.7rem', color: 'var(--text-3)', fontWeight: 400 }}> /porción</span></div>}
            {r.totals?.kcalTotal ? <div style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>{fmt(r.totals.kcalTotal / Math.max(1, r.portions))} kcal/porción</div> : null}
          </button>
        ); })}
      </div>

      {sel && requisa && (
        <div className="panel">
          <div className="page-head no-print" style={{ marginBottom: 12 }}>
            <h3 className="panel-title" style={{ margin: 0 }}>📋 {sel.name} — Requisa de compra</h3>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <label style={{ fontSize: '0.8rem' }}>Comensales:</label>
              <input type="number" min="1" value={comensales} onChange={(e) => setComensales(Number(e.target.value) || 1)} style={{ width: 80, background: 'var(--bg)', border: '1px solid var(--border-strong)', color: 'var(--text-1)', borderRadius: 7, padding: '6px 10px' }} />
              <button className="btn-ghost" onClick={() => window.print()}>🖨️ Imprimir requisa</button>
            </div>
          </div>
          <p className="page-sub" style={{ marginBottom: 12 }}>
            {sel.viability?.level === 'Baja' && <span style={{ color: 'var(--critical)' }}>⚠️ Viabilidad baja ({sel.viability.note}). </span>}
            Escalada de {sel.portions} → <b>{comensales}</b> comensales · Costo total: <b style={{ color: 'var(--accent)' }}>{usd(requisa.totalCost)}</b> ({usd(requisa.totalCost / comensales)}/persona)
          </p>
          {Object.entries(requisa.groups).map(([grp, items]) => (
            <div key={grp} style={{ marginBottom: 14 }}>
              <h4 style={{ fontSize: '0.85rem', color: 'var(--accent-light)', borderBottom: '1px solid var(--border)', paddingBottom: 4, marginBottom: 6 }}>{grp}</h4>
              <div className="table-wrap">
                <table className="data">
                  <thead><tr><th>Ingrediente</th><th>Neto (g)</th><th>F. Corr.</th><th>A comprar (g)</th><th>Costo</th></tr></thead>
                  <tbody>
                    {items.map((it, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 600 }}>{it.name}</td>
                        <td>{fmt(it.net)}</td>
                        <td>{it.cf.toFixed(2)}{it.cf > 1 && <span style={{ color: 'var(--medium)', fontSize: '0.7rem' }}> (merma {Math.round((1 - 1 / it.cf) * 100)}%)</span>}</td>
                        <td style={{ fontWeight: 700 }}>{fmt(it.buy)}</td>
                        <td>{usd(it.cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          {sel.ingredients?.some((i) => i.procedure) && (
            <div className="no-print" style={{ marginTop: 10, fontSize: '0.82rem', color: 'var(--text-2)' }}>
              <b>Procedimiento:</b>
              <ol style={{ marginTop: 6, paddingLeft: 20 }}>
                {sel.ingredients.filter((i) => i.procedure).map((i, ix) => <li key={ix} style={{ marginBottom: 3 }}>{i.procedure}</li>)}
              </ol>
            </div>
          )}
        </div>
      )}
    </>
  );
}
