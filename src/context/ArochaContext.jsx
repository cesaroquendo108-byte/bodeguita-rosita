import { createContext, useContext, useState, useMemo, useCallback, useEffect } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import {
  ORG, mockTransactions, mockInventory, mockRequirements, mockPlanner,
  mockPeople, mockActivities, RECIPES, DAYS, MEALS, OWNER_EMAIL,
} from '../data/mockData';
import { firebaseReady, watchAuth, signInWithGoogle, signOutGoogle } from '../firebase';

const ArochaContext = createContext(null);

// Correos del personal con rol Editor (ademas de la duena)
export const EDITOR_EMAILS = [];

function nowLabel() {
  return new Date().toLocaleString('es-VE', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

function roleForEmail(email) {
  if (!email) return 'guest';
  const e = email.toLowerCase();
  if (e === OWNER_EMAIL) return 'owner';
  if (EDITOR_EMAILS.includes(e)) return 'editor';
  return 'guest';
}

export function ArochaProvider({ children }) {
  // ---- Datos (todo asociado a orgId "arocha-1") ----
  const [transactions, setTransactions] = useLocalStorage('arocha_wallet', mockTransactions);
  const [inventory, setInventory] = useLocalStorage('arocha_inventory', mockInventory);
  const [requirements, setRequirements] = useLocalStorage('arocha_requirements', mockRequirements);
  const [planner, setPlanner] = useLocalStorage('arocha_planner', mockPlanner);
  const [people, setPeople] = useLocalStorage('arocha_people', mockPeople);
  const [activities, setActivities] = useLocalStorage('arocha_activities', mockActivities);
  const [demoUser, setDemoUser] = useLocalStorage('arocha_demo_user', null);

  // ---- Auth + roles ----
  const [fbUser, setFbUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(firebaseReady);
  useEffect(() => {
    if (!firebaseReady) return undefined;
    const unsub = watchAuth((u) => { setFbUser(u); setAuthLoading(false); });
    return unsub;
  }, []);
  const user = firebaseReady ? fbUser : demoUser;
  const role = user ? (user.demoRole || roleForEmail(user.email)) : 'guest';

  // Permisos: owner todo; editor registra pero no elimina ni toca billetera; guest lee.
  const can = useCallback((action) => {
    if (role === 'owner') return true;
    if (role === 'editor') return action === 'add' || action === 'edit';
    return false;
  }, [role]);
  const canWallet = role === 'owner';
  const canDelete = role === 'owner';

  const loginGoogle = useCallback(async () => {
    const u = await signInWithGoogle();
    setFbUser(u);
  }, []);
  const loginDemo = useCallback((demoRole = 'owner') => {
    const names = { owner: 'Dueña del Refugio', editor: 'Personal de Apoyo', guest: 'Visitante' };
    setDemoUser({ displayName: names[demoRole], email: demoRole === 'owner' ? OWNER_EMAIL : `${demoRole}@arocha.local`, demo: true, demoRole });
  }, [setDemoUser]);
  const logout = useCallback(async () => {
    if (firebaseReady) await signOutGoogle();
    setDemoUser(null);
    setFbUser(null);
  }, [setDemoUser]);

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
    const teens = people.filter((p) => p.age >= 13 && p.age <= 17).length;
    const adults = people.filter((p) => p.age >= 18 && p.age <= 59).length;
    const seniors = people.filter((p) => p.age >= 60).length;
    const female = people.filter((p) => p.sex === 'Femenino').length;
    const male = people.filter((p) => p.sex === 'Masculino').length;
    const medicalAlerts = people.filter((p) => p.medication && !/^(ninguna|ninguno|no|—|-)?$/i.test(p.medication.trim()));
    return { total, kids, teens, adults, seniors, female, male, medicalAlerts };
  }, [people]);

  // ---- Billetera ----
  const wallet = useMemo(() => {
    const sum = (currency, type) => transactions
      .filter((t) => t.currency === currency && t.type === type)
      .reduce((s, t) => s + Number(t.amount), 0);
    const usdIn = sum('USD', 'Ingreso'); const usdOut = sum('USD', 'Egreso');
    const bsIn = sum('Bs', 'Ingreso'); const bsOut = sum('Bs', 'Egreso');
    return { usd: usdIn - usdOut, bs: bsIn - bsOut, income: { usd: usdIn, bs: bsIn }, expense: { usd: usdOut, bs: bsOut } };
  }, [transactions]);

  // Tesoreria: valor del inventario, costo del deficit y brecha de donacion
  const treasury = useMemo(() => {
    const inventoryValue = inventory.reduce((s, i) => s + Number(i.stock || 0) * Number(i.unitCost || 0), 0);
    const deficitCost = inventory.reduce((s, i) => s + Math.max(0, Number(i.goal || 0) - Number(i.stock || 0)) * Number(i.unitCost || 0), 0);
    const donationGap = Math.max(0, deficitCost - Math.max(0, wallet.usd));
    return { inventoryValue, deficitCost, donationGap };
  }, [inventory, wallet.usd]);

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
      ...req, id: `r${Date.now()}`, orgId: ORG.id,
      qty: Number(req.qty) || 1, cost: Number(req.cost) || 0, date: nowLabel().split(',')[0],
    }, ...prev]);
  }, [setRequirements]);
  const updateRequirement = useCallback((id, patch) => {
    setRequirements((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, [setRequirements]);
  const deleteRequirement = useCallback((id) => {
    setRequirements((prev) => prev.filter((r) => r.id !== id));
  }, [setRequirements]);

  // ---- Planificador (recetas por censo) ----
  const setMeal = useCallback((day, meal, recipeId) => {
    setPlanner((prev) => {
      const key = `${day}|${meal}`;
      const next = { ...prev };
      if (!recipeId) delete next[key];
      else next[key] = { recipeId };
      return next;
    });
  }, [setPlanner]);

  /**
   * Verificador de abastecimiento semanal:
   * gramos por persona x total del censo x veces planificada la receta,
   * convertidos a unidades de inventario via gramsPerUnit.
   */
  const verifyWeeklySupply = useCallback(() => {
    const totalPeople = Math.max(1, people.length);
    const gramsNeeded = {}; // nombre -> gramos totales
    Object.values(planner).forEach((cell) => {
      const recipe = RECIPES.find((r) => r.id === cell.recipeId);
      if (!recipe) return;
      recipe.ingredients.forEach((ing) => {
        gramsNeeded[ing.name] = (gramsNeeded[ing.name] || 0) + ing.grams * totalPeople;
      });
    });
    return Object.entries(gramsNeeded).map(([name, grams]) => {
      const item = inventory.find((i) => i.name.trim().toLowerCase() === name.trim().toLowerCase());
      const gpu = item && Number(item.gramsPerUnit) > 0 ? Number(item.gramsPerUnit) : 0;
      const unitsNeeded = gpu ? Math.ceil(grams / gpu) : null;
      const stock = item ? Number(item.stock) : 0;
      const ok = Boolean(item) && (unitsNeeded === null ? true : stock >= unitsNeeded);
      return {
        name, grams, unitsNeeded, stock,
        unit: item ? item.unit : '',
        inInventory: Boolean(item),
        missingUnits: item && unitsNeeded !== null ? Math.max(0, unitsNeeded - stock) : null,
        ok: Boolean(item) && ok,
      };
    });
  }, [planner, inventory, people.length]);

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
  /** Descuenta del inventario los materiales de una actividad (una sola vez). */
  const consumeActivityMaterials = useCallback((id) => {
    setActivities((prev) => {
      const act = prev.find((a) => a.id === id);
      if (!act || act.consumed || !(act.materials || []).length) return prev;
      setInventory((inv) => inv.map((i) => {
        const m = act.materials.find((x) => x.name.trim().toLowerCase() === i.name.trim().toLowerCase());
        return m ? { ...i, stock: Math.max(0, Number(i.stock) - Number(m.qty || 0)) } : i;
      }));
      return prev.map((a) => (a.id === id ? { ...a, consumed: true } : a));
    });
  }, [setActivities, setInventory]);

  // ---- Stats globales ----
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
  }), [wallet, demographics, requirements, inventory, planner, activities, treasury]);

  const value = {
    org: ORG,
    user, role, can, canWallet, canDelete,
    authLoading, firebaseReady, loginGoogle, loginDemo, logout,
    view, navigate,
    transactions, wallet, treasury, addTransaction, deleteTransaction,
    inventory, addInventoryItem, updateInventoryItem, deleteInventoryItem,
    requirements, addRequirement, updateRequirement, deleteRequirement,
    planner, setMeal, verifyWeeklySupply,
    people, demographics, addPerson, updatePerson, deletePerson,
    activities, addActivity, updateActivity, deleteActivity, consumeActivityMaterials,
    stats,
  };

  return <ArochaContext.Provider value={value}>{children}</ArochaContext.Provider>;
}

export function useArocha() {
  const ctx = useContext(ArochaContext);
  if (!ctx) throw new Error('useArocha must be used within ArochaProvider');
  return ctx;
}
