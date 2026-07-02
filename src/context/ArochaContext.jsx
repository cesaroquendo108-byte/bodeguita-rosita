import { createContext, useContext, useState, useMemo, useCallback, useEffect } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { ORG, mockTransactions, mockInventory, mockRequirements, mockPlanner, MEALS, DAYS } from '../data/mockData';
import { firebaseReady, watchAuth, signInWithGoogle, signOutGoogle } from '../firebase';

const ArochaContext = createContext(null);

function nowLabel() {
  return new Date().toLocaleString('es-VE', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

export function ArochaProvider({ children }) {
  // ---- Datos (escalable: todo lleva orgId; hoy solo "arocha-1") ----
  const [transactions, setTransactions] = useLocalStorage('arocha_wallet', mockTransactions);
  const [inventory, setInventory] = useLocalStorage('arocha_inventory', mockInventory);
  const [requirements, setRequirements] = useLocalStorage('arocha_requirements', mockRequirements);
  const [planner, setPlanner] = useLocalStorage('arocha_planner', mockPlanner);
  const [demoUser, setDemoUser] = useLocalStorage('arocha_demo_user', null);

  // ---- Auth (Firebase Google o modo demo) ----
  const [fbUser, setFbUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(firebaseReady);
  useEffect(() => {
    if (!firebaseReady) return undefined;
    const unsub = watchAuth((u) => { setFbUser(u); setAuthLoading(false); });
    return unsub;
  }, []);
  const user = firebaseReady ? fbUser : demoUser;

  const loginGoogle = useCallback(async () => {
    const u = await signInWithGoogle();
    setFbUser(u);
  }, []);
  const loginDemo = useCallback(() => {
    setDemoUser({ displayName: 'Administradora Arocha', email: 'demo@arocha.local', demo: true });
  }, [setDemoUser]);
  const logout = useCallback(async () => {
    if (firebaseReady) await signOutGoogle();
    setDemoUser(null);
    setFbUser(null);
  }, [setDemoUser]);

  // ---- Navegacion ----
  const [view, setView] = useState('dashboard');
  const navigate = useCallback((v) => { setView(v); window.scrollTo({ top: 0 }); }, []);

  // ---- Billetera ----
  const wallet = useMemo(() => {
    const sum = (currency, type) => transactions
      .filter((t) => t.currency === currency && t.type === type)
      .reduce((s, t) => s + Number(t.amount), 0);
    const usdIn = sum('USD', 'Ingreso'); const usdOut = sum('USD', 'Egreso');
    const bsIn = sum('Bs', 'Ingreso'); const bsOut = sum('Bs', 'Egreso');
    return {
      usd: usdIn - usdOut, bs: bsIn - bsOut,
      income: { usd: usdIn, bs: bsIn },
      expense: { usd: usdOut, bs: bsOut },
    };
  }, [transactions]);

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
    setInventory((prev) => [
      { ...item, id: `i${Date.now()}`, orgId: ORG.id, stock: Number(item.stock) || 0, goal: Number(item.goal) || 0 },
      ...prev,
    ]);
  }, [setInventory]);
  const updateInventoryItem = useCallback((id, patch) => {
    setInventory((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }, [setInventory]);
  const deleteInventoryItem = useCallback((id) => {
    setInventory((prev) => prev.filter((i) => i.id !== id));
  }, [setInventory]);

  // ---- Requerimientos ----
  const addRequirement = useCallback((req) => {
    setRequirements((prev) => [
      { ...req, id: `r${Date.now()}`, orgId: ORG.id, qty: Number(req.qty) || 1, cost: Number(req.cost) || 0, date: nowLabel().split(',')[0] },
      ...prev,
    ]);
  }, [setRequirements]);
  const updateRequirement = useCallback((id, patch) => {
    setRequirements((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, [setRequirements]);
  const deleteRequirement = useCallback((id) => {
    setRequirements((prev) => prev.filter((r) => r.id !== id));
  }, [setRequirements]);

  // ---- Planificador ----
  const setMeal = useCallback((day, meal, data) => {
    setPlanner((prev) => {
      const key = `${day}|${meal}`;
      const next = { ...prev };
      if (!data || (!data.menu && (!data.ingredients || data.ingredients.length === 0))) delete next[key];
      else next[key] = data;
      return next;
    });
  }, [setPlanner]);

  /**
   * Verificador de stock: agrega los ingredientes de toda la semana y los
   * compara contra el inventario fisico (match por nombre, sin mayusculas).
   */
  const verifyStock = useCallback(() => {
    const required = {};
    Object.values(planner).forEach((cell) => {
      (cell.ingredients || []).forEach((ing) => {
        const key = ing.name.trim().toLowerCase();
        required[key] = { name: ing.name.trim(), qty: (required[key]?.qty || 0) + Number(ing.qty || 0) };
      });
    });
    return Object.values(required).map(({ name, qty }) => {
      const item = inventory.find((i) => i.name.trim().toLowerCase() === name.toLowerCase());
      const stock = item ? Number(item.stock) : 0;
      return {
        name, required: qty, stock,
        unit: item ? item.unit : '',
        inInventory: Boolean(item),
        missing: Math.max(0, qty - stock),
        ok: Boolean(item) && stock >= qty,
      };
    });
  }, [planner, inventory]);

  // ---- Stats del dashboard ----
  const stats = useMemo(() => ({
    walletUsd: wallet.usd,
    walletBs: wallet.bs,
    criticalPending: requirements.filter((r) => r.urgency === 'Crítico' && r.status !== 'Adquirido').length,
    stockItems: inventory.reduce((s, i) => s + Number(i.stock || 0), 0),
    plannedMeals: Object.keys(planner).length,
    totalSlots: DAYS.length * MEALS.length,
    lowStock: inventory.filter((i) => Number(i.stock) < Number(i.goal) * 0.25).length,
  }), [wallet, requirements, inventory, planner]);

  const value = {
    org: ORG,
    user, authLoading, firebaseReady, loginGoogle, loginDemo, logout,
    view, navigate,
    transactions, wallet, addTransaction, deleteTransaction,
    inventory, addInventoryItem, updateInventoryItem, deleteInventoryItem,
    requirements, addRequirement, updateRequirement, deleteRequirement,
    planner, setMeal, verifyStock,
    stats,
  };

  return <ArochaContext.Provider value={value}>{children}</ArochaContext.Provider>;
}

export function useArocha() {
  const ctx = useContext(ArochaContext);
  if (!ctx) throw new Error('useArocha must be used within ArochaProvider');
  return ctx;
}
