import { createContext, useContext, useState, useMemo, useCallback } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { mockNeeds, mockOrganizations, DEMO_ADMIN } from '../data/mockData';

const AppContext = createContext(null);

function nowLabel() {
  return new Date().toLocaleString('es-VE', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

export function AppProvider({ children }) {
  // ---- Datos persistidos ----
  const [needs, setNeeds] = useLocalStorage('aec_needs', mockNeeds);
  const [organizations, setOrganizations] = useLocalStorage('aec_orgs', mockOrganizations);
  const [donations, setDonations] = useLocalStorage('aec_donations', []);
  const [stockAdjustments, setStockAdjustments] = useLocalStorage('aec_stock_adjust', {});
  const [session, setSession] = useLocalStorage('aec_session', null);

  // ---- Navegacion SPA (vista + parametros) ----
  const [view, setView] = useState('home');
  const [viewParams, setViewParams] = useState({});
  const navigate = useCallback((v, params = {}) => {
    setView(v);
    setViewParams(params);
    window.scrollTo({ top: 0 });
  }, []);

  // ---- Estadisticas reactivas ----
  const stats = useMemo(() => ({
    activeNeeds: needs.filter((n) => n.received < n.goal).length,
    orgs: organizations.length,
    inTransit: needs.reduce((s, n) => s + n.inTransit, 0),
    delivered: needs.reduce((s, n) => s + n.received, 0),
  }), [needs, organizations]);

  // ---- Acciones publicas ----
  const commitDonation = useCallback((needId, { name, phone, qty }) => {
    const quantity = Math.max(1, Number(qty) || 1);
    setNeeds((prev) => prev.map((n) => (
      n.id === needId ? { ...n, inTransit: n.inTransit + quantity } : n
    )));
    setDonations((prev) => [
      {
        id: `d${Date.now()}`,
        needId,
        donorName: name.trim(),
        donorPhone: phone.trim(),
        qty: quantity,
        status: 'transit',
        date: nowLabel(),
      },
      ...prev,
    ]);
  }, [setNeeds, setDonations]);

  // ---- Acciones admin ----
  const confirmReception = useCallback((donationId) => {
    setDonations((prev) => {
      const donation = prev.find((d) => d.id === donationId);
      if (!donation || donation.status === 'received') return prev;
      setNeeds((needsPrev) => needsPrev.map((n) => {
        if (n.id !== donation.needId) return n;
        return {
          ...n,
          inTransit: Math.max(0, n.inTransit - donation.qty),
          received: n.received + donation.qty,
        };
      }));
      return prev.map((d) => (d.id === donationId ? { ...d, status: 'received', receivedAt: nowLabel() } : d));
    });
  }, [setDonations, setNeeds]);

  const createNeed = useCallback((orgId, { title, goal, category, urgency }) => {
    setNeeds((prev) => [
      {
        id: `n${Date.now()}`,
        title: title.trim(),
        category,
        urgency,
        orgId,
        received: 0,
        inTransit: 0,
        goal: Math.max(1, Number(goal) || 1),
        publishedAt: nowLabel(),
      },
      ...prev,
    ]);
  }, [setNeeds]);

  const updateNeed = useCallback((needId, patch) => {
    setNeeds((prev) => prev.map((n) => (n.id === needId ? { ...n, ...patch } : n)));
  }, [setNeeds]);

  const deleteNeed = useCallback((needId) => {
    setNeeds((prev) => prev.filter((n) => n.id !== needId));
    setDonations((prev) => prev.filter((d) => d.needId !== needId));
  }, [setNeeds, setDonations]);

  const adjustStock = useCallback((category, delta) => {
    setStockAdjustments((prev) => ({ ...prev, [category]: (prev[category] || 0) + delta }));
  }, [setStockAdjustments]);

  // ---- Registro de organizaciones ----
  const registerOrganization = useCallback((org) => {
    setOrganizations((prev) => [...prev, { ...org, id: `o${Date.now()}`, verified: false }]);
  }, [setOrganizations]);

  // ---- Auth demo ----
  const login = useCallback((email, password) => {
    if (email.trim().toLowerCase() === DEMO_ADMIN.email && password === DEMO_ADMIN.password) {
      const s = { email: DEMO_ADMIN.email, orgId: DEMO_ADMIN.orgId };
      setSession(s);
      return { ok: true };
    }
    return { ok: false, error: 'Credenciales incorrectas. Verifica el correo y la contraseña.' };
  }, [setSession]);

  const logout = useCallback(() => {
    setSession(null);
    setView('home');
  }, [setSession]);

  // ---- Helpers ----
  const orgById = useCallback((id) => organizations.find((o) => o.id === id), [organizations]);
  const needsCountByOrg = useCallback(
    (orgId) => needs.filter((n) => n.orgId === orgId && n.received < n.goal).length,
    [needs],
  );

  const value = {
    needs, organizations, donations, stockAdjustments, session, stats,
    view, viewParams, navigate,
    commitDonation, confirmReception, createNeed, updateNeed, deleteNeed,
    adjustStock, registerOrganization, login, logout,
    orgById, needsCountByOrg,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
