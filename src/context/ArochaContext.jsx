import { createContext, useContext, useState, useMemo, useCallback, useEffect } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import {
  ORG, mockTransactions, mockInventory, mockRequirements, mockPlanner,
  mockPeople, mockActivities, RECIPES, HYGIENE_RATES, DAYS, MEALS, DEFAULT_ADMINS,
} from '../data/mockData';
import {
  firebaseReady, watchAuth, signInWithGoogle, signOutGoogle, fetchAdminRole,
  getAdminsList, setAdminRoleInFirestore, removeAdminFromFirestore,
} from '../firebase';

const ArochaContext = createContext(null);

function nowLabel() {
  return new Date().toLocaleString('es-VE', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

function roleForEmail(email) {
  if (!email) return 'regular';
  const e = email.toLowerCase();
  if (DEFAULT_ADMINS.includes(e)) return 'admin';
  return 'regular';
}

const norm = (s) => String(s || '').toLowerCase()
  .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
  .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n').trim();

export function ArochaProvider({ children }) {
  // ---- Datos (todo asociado a orgId "arocha-1") ----
  const [transactions, setTransactions] = useLocalStorage('arocha_wallet', mockTransactions);
  const [inventory, setInventory] = useLocalStorage('arocha_inventory', mockInventory);
  const [requirements, setRequirements] = useLocalStorage('arocha_requirements', mockRequirements);
  const [planner, setPlanner] = useLocalStorage('arocha_planner', mockPlanner);
  const [people, setPeople] = useLocalStorage('arocha_people', mockPeople);
  const [activities, setActivities] = useLocalStorage('arocha_activities', mockActivities);
  const [demoUser, setDemoUser] = useLocalStorage('arocha_demo_user', null);
  const [manualRate, setManualRate] = useLocalStorage('arocha_manual_rate', null);
  const [localAdmins, setLocalAdmins] = useLocalStorage('arocha_admins', DEFAULT_ADMINS.map(email => ({ email, role: 'admin' })));
  const [firestoreAdmins, setFirestoreAdmins] = useState([]);

  // ---- Auth + roles ----
  const [fbUser, setFbUser] = useState(null);
  const [fsRole, setFsRole] = useState(null); // rol leido de Firestore /admins
  const [authLoading, setAuthLoading] = useState(firebaseReady);

  const loadAdmins = useCallback(async () => {
    if (firebaseReady) {
      const list = await getAdminsList();
      setFirestoreAdmins(list);
    }
  }, []);

  useEffect(() => {
    if (!firebaseReady) return undefined;
    const unsub = watchAuth(async (u) => {
      setFbUser(u);
      if (u?.email) {
        setFsRole(await fetchAdminRole(u.email));
        await loadAdmins();
      } else {
        setFsRole(null);
      }
      setAuthLoading(false);
    });
    return unsub;
  }, [loadAdmins]);

  const defaultAdminUser = {
    displayName: 'Administrador Arocha',
    email: 'mama@refugio.org',
    demo: true,
    demoRole: 'admin',
  };

  const user = (firebaseReady ? fbUser : demoUser) || defaultAdminUser;
  // Mapeamos el rol final a: admin, collaborator, regular.
  // Es retrocompatible con 'owner', 'editor', 'guest' si estuvieran en la BD de Firebase.
  const role = useMemo(() => {
    if (!user) return 'admin';
    const raw = user.demoRole || (user.demo ? 'owner' : null) || fsRole || roleForEmail(user.email);
    const r = String(raw || 'admin').toLowerCase();
    if (r === 'owner' || r === 'admin') return 'admin';
    if (r === 'editor' || r === 'collaborator' || r === 'colaborador') return 'collaborator';
    return 'regular';
  }, [user, fsRole]);

  const can = useCallback((action) => {
    if (role === 'admin') return true;
    if (role === 'collaborator') return action === 'add' || action === 'edit';
    return false;
  }, [role]);
  const canWallet = role === 'admin';
  const canDelete = role === 'admin';

  const loginGoogle = useCallback(async () => {
    const u = await signInWithGoogle();
    setFbUser(u);
    if (u?.email) setFsRole(await fetchAdminRole(u.email));
  }, []);
  const loginDemo = useCallback((demoRole = 'admin') => {
    const names = { admin: 'Administrador 👑', collaborator: 'Colaborador ✏️', regular: 'Usuario Regular 👁️' };
    const emails = { admin: DEFAULT_ADMINS[0], collaborator: 'colaborador@arocha.local', regular: 'regular@arocha.local' };
    setDemoUser({ displayName: names[demoRole], email: emails[demoRole], demo: true, demoRole });
  }, [setDemoUser]);
  const logout = useCallback(async () => {
    if (firebaseReady) await signOutGoogle();
    setDemoUser(null);
    setFbUser(null);
    setFsRole(null);
  }, [setDemoUser]);

  // ---- Tasa cambiaria (API Finve via proxy /api/rates) ----
  const [rates, setRates] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch('/api/rates');
        if (!r.ok) throw new Error('proxy no disponible');
        const data = await r.json();
        if (alive && data.rate) setRates({ ...data, manual: false });
      } catch {
        if (alive) {
          setRates(manualRate
            ? { rate: manualRate.rate, date: manualRate.date, source: 'Tasa manual', manual: true }
            : { rate: 639.7, date: '2026-07-02', source: 'BCV (referencial)', manual: true });
        }
      }
    };
    load();
    const t = setInterval(load, 30 * 60 * 1000);
    return () => { alive = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setManualExchangeRate = useCallback((rate) => {
    const entry = { rate: Number(rate), date: new Date().toISOString().slice(0, 10) };
    setManualRate(entry);
    setRates({ rate: entry.rate, date: entry.date, source: 'Tasa manual', manual: true });
  }, [setManualRate]);

  // ---- Navegacion ----
  const [view, setView] = useState('dashboard');
  const navigate = useCallback((v) => { setView(v); window.scrollTo({ top: 0 }); }, []);

  // ---- Censo ----
  const addPerson = useCallback((p) => {
    setPeople((prev) => [{ ...p, id: `p${Date.now()}`, orgId: ORG.id, age: Number(p.age) || 0 }, ...prev]);
  }, [setPeople]);
  const updatePerson = useCallback((id, patch) => {
    setPeople((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, [setPeople]);
  const deletePerson = useCallback((id) => {
    setPeople((prev) => prev.filter((p) => p.id !== id));
  }, [setPeople]);

  const demographics = useMemo(() => {
    const total = people.length;
    const kids = people.filter((p) => p.age <= 12).length;
    const toddlers = people.filter((p) => p.age <= 3).length;
    const teens = people.filter((p) => p.age >= 13 && p.age <= 17).length;
    const adults = people.filter((p) => p.age >= 18 && p.age <= 59).length;
    const seniors = people.filter((p) => p.age >= 60).length;
    const female = people.filter((p) => p.sex === 'Femenino').length;
    const male = people.filter((p) => p.sex === 'Masculino').length;
    const medicalAlerts = people.filter((p) => p.medication && !/^(ninguna|ninguno|no|—|-)?$/i.test(p.medication.trim()));
    return { total, kids, toddlers, teens, adults, seniors, female, male, medicalAlerts };
  }, [people]);

  // ---- Billetera + tesoreria ----
  const wallet = useMemo(() => {
    const sum = (currency, type) => transactions
      .filter((t) => t.currency === currency && t.type === type)
      .reduce((s, t) => s + Number(t.amount), 0);
    const usdIn = sum('USD', 'Ingreso'); const usdOut = sum('USD', 'Egreso');
    const bsIn = sum('Bs', 'Ingreso'); const bsOut = sum('Bs', 'Egreso');
    return { usd: usdIn - usdOut, bs: bsIn - bsOut, income: { usd: usdIn, bs: bsIn }, expense: { usd: usdOut, bs: bsOut } };
  }, [transactions]);

  const treasury = useMemo(() => {
    const inventoryValue = inventory.reduce((s, i) => s + Number(i.stock || 0) * Number(i.unitCost || 0), 0);
    const deficitCost = inventory.reduce((s, i) => s + Math.max(0, Number(i.goal || 0) - Number(i.stock || 0)) * Number(i.unitCost || 0), 0);
    const rate = rates?.rate || 0;
    const totalUsdEquivalent = wallet.usd + (rate > 0 ? wallet.bs / rate : 0);
    const donationGap = Math.max(0, deficitCost - Math.max(0, totalUsdEquivalent));
    return { inventoryValue, deficitCost, donationGap, totalUsdEquivalent };
  }, [inventory, wallet, rates]);

  const addTransaction = useCallback((tx) => {
    setTransactions((prev) => [
      { ...tx, id: `t${Date.now()}`, orgId: ORG.id, amount: Math.abs(Number(tx.amount) || 0), date: nowLabel() },
      ...prev,
    ]);
  }, [setTransactions]);
  const deleteTransaction = useCallback((id) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  }, [setTransactions]);

  // ---- Inventario ----
  const addInventoryItem = useCallback((item) => {
    setInventory((prev) => [{
      ...item, id: `i${Date.now()}`, orgId: ORG.id,
      stock: Number(item.stock) || 0, goal: Number(item.goal) || 0,
      unitCost: Number(item.unitCost) || 0, gramsPerUnit: Number(item.gramsPerUnit) || 0,
    }, ...prev]);
  }, [setInventory]);
  const updateInventoryItem = useCallback((id, patch) => {
    setInventory((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }, [setInventory]);
  const deleteInventoryItem = useCallback((id) => {
    setInventory((prev) => prev.filter((i) => i.id !== id));
  }, [setInventory]);

  // ---- Requerimientos ----
  const addRequirement = useCallback((req) => {
    setRequirements((prev) => [{
      ...req, id: `r${Date.now()}${Math.floor(Math.random() * 1000)}`, orgId: ORG.id,
      qty: Number(req.qty) || 1, cost: Number(req.cost) || 0, date: nowLabel().split(',')[0],
    }, ...prev]);
  }, [setRequirements]);
  const updateRequirement = useCallback((id, patch) => {
    setRequirements((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, [setRequirements]);
  const deleteRequirement = useCallback((id) => {
    setRequirements((prev) => prev.filter((r) => r.id !== id));
  }, [setRequirements]);

  // ---- Planificador ----
  const setMeal = useCallback((day, meal, recipeId) => {
    setPlanner((prev) => {
      const key = `${day}|${meal}`;
      const next = { ...prev };
      if (!recipeId) delete next[key];
      else next[key] = { recipeId };
      return next;
    });
  }, [setPlanner]);

  const verifyWeeklySupply = useCallback(() => {
    const totalPeople = Math.max(1, people.length);
    const gramsNeeded = {};
    Object.values(planner).forEach((cell) => {
      const recipe = RECIPES.find((r) => r.id === cell.recipeId);
      if (!recipe) return;
      recipe.ingredients.forEach((ing) => {
        gramsNeeded[ing.name] = (gramsNeeded[ing.name] || 0) + ing.grams * totalPeople;
      });
    });
    return Object.entries(gramsNeeded).map(([name, grams]) => {
      const item = inventory.find((i) => norm(i.name) === norm(name));
      const gpu = item && Number(item.gramsPerUnit) > 0 ? Number(item.gramsPerUnit) : 0;
      const unitsNeeded = gpu ? Math.ceil(grams / gpu) : null;
      const stock = item ? Number(item.stock) : 0;
      const ok = Boolean(item) && (unitsNeeded === null ? true : stock >= unitsNeeded);
      return {
        name, grams, unitsNeeded, stock,
        unit: item ? item.unit : 'unidades',
        unitCost: item ? Number(item.unitCost) || 0 : 0,
        inInventory: Boolean(item),
        missingUnits: item && unitsNeeded !== null ? Math.max(0, unitsNeeded - stock) : (item ? null : 1),
        ok: Boolean(item) && ok,
      };
    });
  }, [planner, inventory, people.length]);

  /** 🛒 Crea requerimientos automaticos por cada faltante del reporte semanal. */
  const createRequirementsFromReport = useCallback((report) => {
    let created = 0;
    report.forEach((r) => {
      if (r.ok) return;
      const qty = r.missingUnits && r.missingUnits > 0 ? r.missingUnits : 1;
      addRequirement({
        item: r.name,
        qty,
        cost: Number((qty * (r.unitCost || 0)).toFixed(2)),
        urgency: 'Crítico',
        parish: 'Petare',
        status: 'Pendiente',
      });
      created += 1;
    });
    return created;
  }, [addRequirement]);

  // ---- Censo medico <-> inventario de medicinas ----
  /** Estado del stock de la medicina que necesita una persona. */
  const medicineStatusFor = useCallback((person) => {
    const med = norm(person.medication);
    if (!med || ['ninguna', 'ninguno', 'no', '', '—', '-'].includes(med)) return null;
    // match difuso: el nombre del item contiene la 1ra palabra de la medicina o viceversa
    const firstWord = med.split(/\s+/)[0];
    const item = inventory.find((i) => {
      const n = norm(i.name);
      return n.includes(firstWord) || med.includes(n.split(/\s+/)[0]);
    });
    if (!item) return { found: false, stock: 0, label: 'No registrado en almacén' };
    const low = Number(item.stock) <= 0 || Number(item.stock) < Number(item.goal) * 0.25;
    return { found: true, stock: Number(item.stock), unit: item.unit, low, label: Number(item.stock) <= 0 ? 'Agotado en almacén' : (low ? 'Stock bajo' : 'En stock') };
  }, [inventory]);

  /** ➕ Requerimiento critico rapido de una medicina (10 unidades). */
  const requireMedicine = useCallback((medicationName) => {
    addRequirement({
      item: medicationName,
      qty: 10,
      cost: 0,
      urgency: 'Crítico',
      parish: 'Petare',
      status: 'Pendiente',
    });
  }, [addRequirement]);

  // ---- Calculadora demografica de aseo ----
  const hygieneDemand = useMemo(() => {
    const totalPeople = demographics.total;
    return HYGIENE_RATES.map((h) => {
      let demand;
      if (h.per === 'toddler') demand = Math.ceil(demographics.toddlers * h.qtyPerWeek);
      else demand = Math.ceil((totalPeople / h.people) * h.qtyPerWeek);
      demand = Math.max(h.per === 'toddler' && demographics.toddlers === 0 ? 0 : demand, demographics.toddlers === 0 && h.per === 'toddler' ? 0 : demand);
      const item = inventory.find((i) => norm(i.name) === norm(h.item));
      const stock = item ? Number(item.stock) : 0;
      const deficit = Math.max(0, demand - stock);
      return {
        item: h.item, rule: h.rule, demand, stock,
        unit: item ? item.unit : 'unidades',
        unitCost: item ? Number(item.unitCost) || 0 : 0,
        registered: Boolean(item),
        ok: deficit === 0,
        deficit,
      };
    });
  }, [inventory, demographics]);

  const addHygieneDeficitToRequirements = useCallback((row) => {
    addRequirement({
      item: row.item,
      qty: row.deficit,
      cost: Number((row.deficit * (row.unitCost || 0)).toFixed(2)),
      urgency: 'Alto',
      parish: 'Petare',
      status: 'Pendiente',
    });
  }, [addRequirement]);

  // ---- Vencimientos (proximos 15 dias) ----
  const expiringItems = useMemo(() => {
    const today = new Date();
    const limit = new Date(today.getTime() + 15 * 24 * 3600 * 1000);
    return inventory
      .filter((i) => i.expiryDate)
      .map((i) => ({ ...i, expiry: new Date(`${i.expiryDate}T12:00:00`) }))
      .filter((i) => !Number.isNaN(i.expiry.getTime()) && i.expiry <= limit)
      .sort((a, b) => a.expiry - b.expiry)
      .map((i) => ({
        ...i,
        expired: i.expiry < today,
        daysLeft: Math.ceil((i.expiry - today) / (24 * 3600 * 1000)),
      }));
  }, [inventory]);

  // ---- Reporte WhatsApp ----
  const buildWhatsAppReport = useCallback(() => {
    const D = demographics;
    const low = inventory.filter((i) => Number(i.stock) < Number(i.goal) * 0.25);
    const missingMeds = D.medicalAlerts
      .map((p) => ({ p, st: medicineStatusFor(p) }))
      .filter(({ st }) => st && (st.stock <= 0 || !st.found));
    const fmt = (n) => Number(n).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const lines = [
      '🏫 *REFUGIO AROCHA - REPORTE DE SITUACIÓN*',
      '📍 Municipio Sucre, Miranda (Caracas)',
      `📅 ${nowLabel()}`,
      '',
      '🧑‍🤝‍🧑 *CENSO DE DAMNIFICADOS:*',
      `- Total alojados: ${D.total} personas (${D.kids} niños, ${D.medicalAlerts.length} alertas médicas activas).`,
      '',
      '💰 *BILLETERA Y CAPITAL:*',
      `- Saldo de Caja: $${fmt(wallet.usd)} USD / Bs. ${fmt(wallet.bs)}`,
      rates?.rate ? `- Tasa BCV: Bs. ${fmt(rates.rate)} por USD (${rates.date})` : null,
      `- Déficit para metas de insumos: ${treasury.donationGap > 0 ? `$${fmt(treasury.donationGap)} pendiente por donar` : 'cubierto ✅'}`,
      '',
      '🚨 *INSUMOS CRÍTICOS EN ALERTA (STOCK BAJO):*',
      ...(low.length ? low.map((i) => `- ${i.name}: ${i.stock}/${i.goal} ${i.unit}`) : ['- Sin alertas ✅']),
      '',
      '💊 *MEDICINAS FALTANTES PARA PACIENTES:*',
      ...(missingMeds.length ? missingMeds.map(({ p }) => `- ${p.medication} (${p.name})`) : ['- Cobertura completa ✅']),
      '',
      '🍽️ *MENÚ SEMANAL:*',
      `- Comidas planificadas: ${Object.keys(planner).length} / ${DAYS.length * MEALS.length} comidas.`,
    ].filter((l) => l !== null);
    return lines.join('\n');
  }, [demographics, inventory, wallet, treasury, planner, rates, medicineStatusFor]);

  // ---- Actividades recreativas ----
  const addActivity = useCallback((a) => {
    setActivities((prev) => [{ ...a, id: `a${Date.now()}`, orgId: ORG.id }, ...prev]);
  }, [setActivities]);
  const updateActivity = useCallback((id, patch) => {
    setActivities((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  }, [setActivities]);
  const deleteActivity = useCallback((id) => {
    setActivities((prev) => prev.filter((a) => a.id !== id));
  }, [setActivities]);
  const consumeActivityMaterials = useCallback((id) => {
    setActivities((prev) => {
      const act = prev.find((a) => a.id === id);
      if (!act || act.consumed || !(act.materials || []).length) return prev;
      setInventory((inv) => inv.map((i) => {
        const m = act.materials.find((x) => norm(x.name) === norm(i.name));
        return m ? { ...i, stock: Math.max(0, Number(i.stock) - Number(m.qty || 0)) } : i;
      }));
      return prev.map((a) => (a.id === id ? { ...a, consumed: true } : a));
    });
  }, [setActivities, setInventory]);

  // ---- Administradores y Roles ----
  const adminsList = useMemo(() => {
    return firebaseReady ? firestoreAdmins : localAdmins;
  }, [firestoreAdmins, localAdmins]);

  const saveAdminRole = useCallback(async (email, targetRole) => {
    const e = email.toLowerCase().trim();
    if (firebaseReady) {
      await setAdminRoleInFirestore(e, targetRole);
      await loadAdmins();
    } else {
      setLocalAdmins(prev => {
        const filtered = prev.filter(a => a.email !== e);
        return [...filtered, { email: e, role: targetRole }];
      });
    }
  }, [loadAdmins, setLocalAdmins]);

  const removeAdminRole = useCallback(async (email) => {
    const e = email.toLowerCase().trim();
    if (firebaseReady) {
      await removeAdminFromFirestore(e);
      await loadAdmins();
    } else {
      setLocalAdmins(prev => prev.filter(a => a.email !== e));
    }
  }, [loadAdmins, setLocalAdmins]);

  // ---- Stats ----
  const stats = useMemo(() => ({
    walletUsd: wallet.usd,
    walletBs: wallet.bs,
    people: demographics.total,
    medicalAlerts: demographics.medicalAlerts.length,
    criticalPending: requirements.filter((r) => r.urgency === 'Crítico' && r.status !== 'Adquirido').length,
    stockItems: inventory.reduce((s, i) => s + Number(i.stock || 0), 0),
    lowStock: inventory.filter((i) => Number(i.stock) < Number(i.goal) * 0.25).length,
    plannedMeals: Object.keys(planner).length,
    totalSlots: DAYS.length * MEALS.length,
    activities: activities.length,
    donationGap: treasury.donationGap,
    expiring: expiringItems.length,
  }), [wallet, demographics, requirements, inventory, planner, activities, treasury, expiringItems]);

  const value = {
    org: ORG,
    user, role, can, canWallet, canDelete,
    authLoading, firebaseReady, loginGoogle, loginDemo, logout,
    view, navigate,
    rates, setManualExchangeRate,
    transactions, wallet, treasury, addTransaction, deleteTransaction,
    inventory, addInventoryItem, updateInventoryItem, deleteInventoryItem,
    requirements, addRequirement, updateRequirement, deleteRequirement,
    planner, setMeal, verifyWeeklySupply, createRequirementsFromReport,
    people, demographics, addPerson, updatePerson, deletePerson,
    medicineStatusFor, requireMedicine,
    hygieneDemand, addHygieneDeficitToRequirements,
    expiringItems, buildWhatsAppReport,
    activities, addActivity, updateActivity, deleteActivity, consumeActivityMaterials,
    adminsList, saveAdminRole, removeAdminRole,
    stats,
  };

  return <ArochaContext.Provider value={value}>{children}</ArochaContext.Provider>;
}

export function useArocha() {
  const ctx = useContext(ArochaContext);
  if (!ctx) throw new Error('useArocha must be used within ArochaProvider');
  return ctx;
}
