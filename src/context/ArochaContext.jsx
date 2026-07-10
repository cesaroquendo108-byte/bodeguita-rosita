import { createContext, useContext, useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  ORG, mockTransactions, mockInventory, mockRequirements, mockPlanner,
  mockPeople, mockActivities, mockHabitability, mockAssets, mockComplaints,
  RECIPES, HYGIENE_RATES, DAYS, MEALS, DEFAULT_ADMINS, nextBarcode, OWNER_EMAIL,
} from '../data/mockData';
import { perishTierOf, cycleStatus } from '../data/perishability';
import pb, {
  pbUser, loginPassword, registerUser, loginGoogle as pbLoginGoogle, logoutPB,
  fetchRole, listRoles, setRole, removeRole,
  loadDataset, saveDataset, subscribeDatasets, noteRecordId, pingPB,
} from '../pocketbase';

const ArochaContext = createContext(null);

function nowLabel() {
  return new Date().toLocaleString('es-VE', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
}
function todayKey() { return new Date().toISOString().slice(0, 10); }
function timeLabel() {
  return new Date().toLocaleTimeString('es-VE', { hour: 'numeric', minute: '2-digit', hour12: true });
}

// Generador de IDs unico por sesion. Date.now() solo NO basta: al crear varios
// registros en el mismo milisegundo (altas rapidas, importes en lote) el timestamp
// se repite y Math.random() colisiona. El contador monotonico _idSeq garantiza
// unicidad dentro de la sesion; el timestamp la separa entre sesiones/dispositivos.
// Este era el origen de los ids de persona duplicados del censo (ver seed_censo.js).
let _idSeq = 0;
function makeId(prefix) {
  _idSeq = (_idSeq + 1) % 1000000;
  return `${prefix}${Date.now()}${_idSeq}${Math.floor(Math.random() * 1000)}`;
}

const norm = (s) => String(s || '').toLowerCase()
  .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
  .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n').trim();

// Migra el inventario del servidor o local cargado para asegurar que contenga los nuevos datos reales
function migrateInventoryToRealData(loadedInventory) {
  if (!Array.isArray(loadedInventory)) return { changed: false, inventory: loadedInventory };

  let changed = false;

  // 0. Deduplicar por nombre normado
  const seen = new Set();
  const deduped = [];
  loadedInventory.forEach(item => {
    const n = norm(item.name);
    if (!seen.has(n)) {
      seen.add(n);
      deduped.push({ ...item });
    } else {
      changed = true;
      const first = deduped.find(i => norm(i.name) === n);
      if (first) {
        first.stock = Number(first.stock || 0) + Number(item.stock || 0);
      }
    }
  });

  // 1. Revertir el ente donante de los primeros ítems a "Donación China" si se migraron por error
  const chinaMap = {
    'papel higienico (rollos)': 'Donación China',
    'refresco 2l': 'Donación China',
    'arroz (paquete 1kg)': 'Donación China',
    'harina juana (paquete 1kg)': 'Donación China',
    'agua mineral': 'Donación China'
  };

  let updated = deduped.map(item => {
    const n = norm(item.name);
    if (chinaMap[n] && item.ente !== 'Donación China') {
      changed = true;
      return { ...item, ente: 'Donación China' };
    }
    return item;
  });

  // 2. Eliminar Agua mineral (1.5L) si se agregó por error
  const initialLen = updated.length;
  updated = updated.filter(item => norm(item.name) !== 'agua mineral (1.5l)');
  if (updated.length !== initialLen) {
    changed = true;
  }

  // 3. Verificar si existen los ítems de FASMEE - MPPEE
  const hasMedical = updated.some(item => item.ente === 'FASMEE - MPPEE');
  if (!hasMedical) {
    changed = true;
    const medicalItems = mockInventory.filter(item => item.ente === 'FASMEE - MPPEE');
    updated.push(...medicalItems);
  }

  // 4. Verificar si existen los ítems de FUNSASEN
  const hasFunsasen = updated.some(item => item.ente === 'FUNSASEN');
  if (!hasFunsasen) {
    changed = true;
    const funsasenItems = mockInventory.filter(item => item.ente === 'FUNSASEN');
    updated.push(...funsasenItems);
  }

  // 5. Verificar si existen los ítems de Viejo Almacén
  const hasViejoAlmacen = updated.some(item => item.ente === 'Viejo Almacén');
  if (!hasViejoAlmacen) {
    changed = true;
    const viejoAlmacenItems = mockInventory.filter(item => item.ente === 'Viejo Almacén');
    updated.push(...viejoAlmacenItems);
  }

  // 6. Alinear categorías y gramos por unidad (gpu) de los ítems ya guardados
  const catFixMap = {
    'refresco 2l': 'Alimentos',
    'bebida konga (caja)': 'Alimentos',
    'agua mineral': 'Alimentos',
    'pollo picado (bolsa)': 'Alimentos',
    'mortadela (pieza)': 'Alimentos',
    'jamon (pieza)': 'Alimentos',
    'queso duro (caja)': 'Alimentos',
    'queso amarillo (pieza)': 'Alimentos',
    'queso mozzarella (panela)': 'Alimentos',
    'yuca (kg)': 'Hortalizas y Verduras',
    'name (kg)': 'Hortalizas y Verduras',
    'ocumo (kg)': 'Hortalizas y Verduras',
    'calabacin (cesta)': 'Hortalizas y Verduras',
    'pimenton (cesta)': 'Hortalizas y Verduras',
    'platano (cesta)': 'Hortalizas y Verduras',
    'papa (cesta)': 'Hortalizas y Verduras',
    'zanahoria (cesta)': 'Hortalizas y Verduras',
    'cebolla (cesta)': 'Hortalizas y Verduras',
    'cebollin (cesta)': 'Hortalizas y Verduras',
    'cilantro (kg)': 'Hortalizas y Verduras',
    'pulpa de fruta (kg)': 'Hortalizas y Verduras',
    'lentejas (kg)': 'Alimentos',
    'arroz (bulto)': 'Alimentos',
    'pasta corta (bulto)': 'Alimentos',
    'harina de maiz (bulto)': 'Alimentos',
    'leche en polvo (bulto)': 'Alimentos',
    'mantequilla (caja)': 'Alimentos',
    'azucar (bulto)': 'Alimentos',
    'papelon (bulto)': 'Alimentos',
    'cafe (kg)': 'Alimentos',
    'aceite comestible (caja)': 'Alimentos',
    'sal (bulto)': 'Alimentos',
    'cubito de caldo (kg)': 'Alimentos',
    'cubito de caldo (g)': 'Alimentos',
    'carmencita (kg)': 'Alimentos',
    'carmencita (g)': 'Alimentos',
    'color de cocina (kg)': 'Alimentos',
    'color de cocina (g)': 'Alimentos',
    'pasta de tomate': 'Alimentos',
    'salsa de tomate (galon)': 'Alimentos',
    'salsa de ajo (galon)': 'Alimentos',
    'salsa de soya (galon)': 'Alimentos',
    'vinagre (galon)': 'Alimentos',
    'cloro (cunete 20l)': 'Químicos y Detergentes',
    'lavaplatos (cunete 20l)': 'Químicos y Detergentes',
    'desengrasante (cunete 20l)': 'Químicos y Detergentes',
    'aromatizante (cunete 20l)': 'Químicos y Detergentes',
    'detergente titan en polvo (20kg)': 'Químicos y Detergentes',
    'ambientador glade aerosol': 'Químicos y Detergentes',
    'contenedor para agua (150l)': 'Contenedores y Desechos',
    'pipote con tapa (50l)': 'Contenedores y Desechos',
    'papelera (23.5l)': 'Contenedores y Desechos'
  };

  const gpuFixMap = {
    'pollo picado (bolsa)': 3000,
    'mortadela (pieza)': 2000,
    'jamon (pieza)': 5000,
    'queso duro (caja)': 2500,
    'queso amarillo (pieza)': 2500,
    'queso mozzarella (panela)': 2500,
    'calabacin (cesta)': 15000,
    'pimenton (cesta)': 15000,
    'platano (cesta)': 15000,
    'papa (cesta)': 15000,
    'zanahoria (cesta)': 15000,
    'cebolla (cesta)': 15000,
    'cebollin (cesta)': 15000
  };

  const durableStateAssets = [
    'lavadora/secadora daewoo 9kg',
    'nevera daewoo',
    'cafetera sankey',
    'microondas sansy',
    'filtro de agua hyundai',
    'televisor 32"',
    'sillas plasticas',
    'literas',
    'colchones',
    'aire acondicionado 14.500 btu',
    'sillas de colores',
    'mesas de comedor',
    'bancos de comedor',
    'ventiladores de pared',
    'televisor (comedor)',
    'filtro de agua (comedor)',
    'carrito de transporte de bandejas (acero, 15 bandejas)',
    'reloj de pared',
    'lamparas de iluminacion',
    'camilla clinica',
    'silla de ruedas (adulto/pediatrica)',
    'paraban medico',
    'tensiometro',
    'nebulizador',
    'contenedor para agua (150l)',
    'pipote con tapa (50l)',
    'papelera (23.5l)'
  ];

  // 6. Asegurar re-incorporación de sábanas y toallas bajo la categoría 'Artículos Personales'
  const hasSabanas = updated.some(item => norm(item.name) === 'juegos de sabanas individuales');
  if (!hasSabanas) {
    changed = true;
    const sabanasItems = mockInventory.filter(item => norm(item.name) === 'juegos de sabanas individuales' || norm(item.name) === 'toallas de bano');
    updated.push(...sabanasItems);
  }

  updated = updated.map(item => {
    const n = norm(item.name);
    let itemChanged = false;
    let newCategory = item.category;
    let newGpu = item.gramsPerUnit;
    let newStateAsset = item.isStateAsset;
    let newState = item.state;
    let newMunicipality = item.municipality;

    // Alinear Estado y Municipio
    if (item.state !== 'Miranda' || item.municipality !== 'Sucre') {
      newState = 'Miranda';
      newMunicipality = 'Sucre';
      itemChanged = true;
    }

    // Alinear categorías
    const oldFoodCategories = ['Agua', 'Bebidas', 'Salsas', 'Víveres Secos', 'Proteínas y Lácteos', 'Proteinas y Lacteos'];
    if (oldFoodCategories.includes(item.category)) {
      newCategory = 'Alimentos';
      itemChanged = true;
    } else if (item.category === 'Lencería') {
      newCategory = 'Artículos Personales';
      itemChanged = true;
    } else if (catFixMap[n] && item.category !== catFixMap[n]) {
      newCategory = catFixMap[n];
      itemChanged = true;
    }

    // Alinear gpu
    if (gpuFixMap[n] && item.gramsPerUnit !== gpuFixMap[n]) {
      newGpu = gpuFixMap[n];
      itemChanged = true;
    } else if (catFixMap[n] && !item.gramsPerUnit) {
      const mockVer = mockInventory.find(m => norm(m.name) === n);
      if (mockVer) {
        newGpu = mockVer.gramsPerUnit;
        itemChanged = true;
      }
    }

    // Alinear bienes de estado (remover de consumibles/perecederos)
    if (item.isStateAsset && !durableStateAssets.includes(n)) {
      newStateAsset = false;
      itemChanged = true;
    }

    if (itemChanged) {
      changed = true;
      return {
        ...item,
        category: newCategory,
        gramsPerUnit: newGpu,
        isStateAsset: newStateAsset,
        state: newState,
        municipality: newMunicipality
      };
    }
    return item;
  });

  return { changed, inventory: updated };
}

/**
 * Sincroniza un dataset local -> PocketBase con reintento y reporte de estado.
 * - Sin conexion: marca el dataset como pendiente (no pierde nada, queda en localStorage).
 * - Al volver `online`, el efecto se re-ejecuta (online es dependencia) y como NO
 *   actualizamos lastRemote en un fallo, el valor sigue "sucio" y se reenvia solo.
 * - Un fallo por tamano (blob > 5MB) o red se reporta como 'error'/'pending' en vez
 *   de tragarse en silencio.
 */
function mergeDatasets(localVal, lastRemoteVal, serverVal) {
  if (localVal === undefined || localVal === null) return serverVal;
  if (serverVal === undefined || serverVal === null) return localVal;

  // Arreglos: Fusion granular por id
  if (Array.isArray(localVal) && Array.isArray(serverVal)) {
    const lastRemoteArr = Array.isArray(lastRemoteVal) ? lastRemoteVal : [];
    const localMap = new Map(localVal.map(item => [item && item.id, item]));
    const remoteMap = new Map(lastRemoteArr.map(item => [item && item.id, item]));

    const additions = [];
    const updates = new Map();
    const deletions = new Set();

    for (const item of localVal) {
      if (!item || !item.id) continue;
      const oldItem = remoteMap.get(item.id);
      if (!oldItem) {
        additions.push(item);
      } else if (JSON.stringify(item) !== JSON.stringify(oldItem)) {
        updates.set(item.id, item);
      }
    }

    for (const oldItem of lastRemoteArr) {
      if (oldItem && oldItem.id && !localMap.has(oldItem.id)) {
        deletions.add(oldItem.id);
      }
    }

    const merged = [];
    for (const serverItem of serverVal) {
      if (!serverItem || !serverItem.id) {
        merged.push(serverItem);
        continue;
      }
      if (deletions.has(serverItem.id)) {
        continue; // Borrado localmente
      }
      if (updates.has(serverItem.id)) {
        merged.push({ ...serverItem, ...updates.get(serverItem.id) }); // Fusionar
      } else {
        merged.push(serverItem); // Mantener del servidor
      }
    }

    for (const item of additions) {
      merged.push(item);
    }
    return merged;
  }

  // Objetos: Fusion granular por clave
  if (typeof localVal === 'object' && typeof serverVal === 'object') {
    const lastRemoteObj = (lastRemoteVal && typeof lastRemoteVal === 'object') ? lastRemoteVal : {};
    const merged = { ...serverVal };

    for (const key of Object.keys(localVal)) {
      const localValAtKey = localVal[key];
      const remoteValAtKey = lastRemoteObj[key];
      if (JSON.stringify(localValAtKey) !== JSON.stringify(remoteValAtKey)) {
        if (localValAtKey && typeof localValAtKey === 'object' && serverVal[key] && typeof serverVal[key] === 'object') {
          merged[key] = mergeDatasets(localValAtKey, remoteValAtKey, serverVal[key]);
        } else {
          merged[key] = localValAtKey;
        }
      }
    }

    for (const key of Object.keys(lastRemoteObj)) {
      if (!(key in localVal)) {
        delete merged[key];
      }
    }

    return merged;
  }

  return localVal;
}

function useDatasetSync(connected, online, name, value, hydrated, lastRemote, timers, reportSync, setter) {
  useEffect(() => {
    if (!connected || !hydrated.current[name]) return undefined;
    const json = JSON.stringify(value);
    if (json === lastRemote.current[name]) return undefined;
    if (!online) { reportSync(name, 'pending'); return undefined; }
    clearTimeout(timers.current[name]);
    timers.current[name] = setTimeout(async () => {
      reportSync(name, 'syncing');
      try {
        const serverVal = await loadDataset(ORG.id, name);
        const lastRemoteVal = lastRemote.current[name] ? JSON.parse(lastRemote.current[name]) : null;
        const merged = mergeDatasets(value, lastRemoteVal, serverVal);
        
        await saveDataset(ORG.id, name, merged);
        const mergedJson = JSON.stringify(merged);
        lastRemote.current[name] = mergedJson;
        if (JSON.stringify(value) !== mergedJson && setter) {
          setter(merged);
        }
        reportSync(name, 'synced');
      } catch (e) {
        reportSync(name, navigator.onLine ? 'error' : 'pending', e);
      }
    }, 800);
    return () => clearTimeout(timers.current[name]);
  }, [connected, online, name, value, hydrated, lastRemote, timers, reportSync, setter]);
}

export function ArochaProvider({ children }) {
  // ---- Datos (cache local SIEMPRE; PocketBase cuando hay sesion real) ----
  const [transactions, setTransactions] = useLocalStorage('arocha2_wallet', mockTransactions);
  const [inventory, setInventory] = useLocalStorage('arocha5_inventory', mockInventory);
  const [movements, setMovements] = useLocalStorage('arocha2_movements', []);
  const [requirements, setRequirements] = useLocalStorage('arocha2_requirements', mockRequirements);
  const [planner, setPlanner] = useLocalStorage('arocha2_planner', mockPlanner);
  const [plannerLocked, setPlannerLocked] = useLocalStorage('arocha2_planner_locked', false);
  const [people, setPeople] = useLocalStorage('arocha2_people', mockPeople);
  const [medsLog, setMedsLog] = useLocalStorage('arocha2_meds_log', {});
  const [activities, setActivities] = useLocalStorage('arocha2_activities', mockActivities);
  const [habitability, setHabitability] = useLocalStorage('arocha2_habitability', mockHabitability);
  const [logbook, setLogbook] = useLocalStorage('arocha2_logbook', []);
  const [shifts, setShifts] = useLocalStorage('arocha2_shifts', []);
  const [assets, setAssets] = useLocalStorage('arocha2_assets', mockAssets);
  const [exitPasses, setExitPasses] = useLocalStorage('arocha2_exit_passes', []);
  const [kits, setKits] = useLocalStorage('arocha2_kits', []);
  const [recipes, setRecipes] = useLocalStorage('arocha2_recipes', RECIPES);
  const [demoUser, setDemoUser] = useLocalStorage('arocha2_demo_user', null);
  const [manualRate, setManualRate] = useLocalStorage('arocha2_manual_rate', null);
  const [psyRequests, setPsyRequests] = useLocalStorage('arocha2_psy_requests', []);
  const [complaints, setComplaints] = useLocalStorage('arocha2_complaints', mockComplaints);
  const [refugePrices, setRefugePrices] = useLocalStorage('arocha2_refuge_prices', []);

  // Migrar recetas para asegurar que todas las por defecto estén disponibles
  useEffect(() => {
    if (Array.isArray(recipes)) {
      const missingDefault = RECIPES.some(defaultRec => !recipes.some(r => r.name === defaultRec.name));
      if (missingDefault) {
        const updatedRecipes = [...recipes];
        RECIPES.forEach(defaultRec => {
          if (!updatedRecipes.some(r => r.name === defaultRec.name)) {
            updatedRecipes.push(defaultRec);
          }
        });
        setRecipes(updatedRecipes);
      }
    }
  }, [recipes, setRecipes]);

  // Migrar inventario para asegurar que todos los items por defecto estén disponibles y tengan la estructura correcta
  useEffect(() => {
    if (Array.isArray(inventory)) {
      let changed = false;

      // 0. Deduplicar por nombre normado para corregir acumulaciones de duplicaciones de migraciones
      const seen = new Set();
      const deduped = [];
      inventory.forEach(item => {
        const n = norm(item.name);
        if (!seen.has(n)) {
          seen.add(n);
          deduped.push({ ...item });
        } else {
          changed = true;
          const first = deduped.find(i => norm(i.name) === n);
          if (first) {
            first.stock = Number(first.stock || 0) + Number(item.stock || 0);
          }
        }
      });

      // 1. Convertir condimentos antiguos de gramos a kg, o eliminar duplicados si existen
      let cleanedInventory = deduped.filter(item => {
        const nameLower = item.name.toLowerCase();
        if (nameLower.includes('(g)') && (nameLower.includes('cubito') || nameLower.includes('carmencita') || nameLower.includes('color'))) {
          const hasKgVersion = deduped.some(i => i.name.toLowerCase() === nameLower.replace('(g)', '(kg)'));
          if (hasKgVersion) {
            changed = true;
            return false;
          }
        }
        return true;
      }).map(item => {
        const nameLower = item.name.toLowerCase();
        if (nameLower.includes('(g)') && (nameLower.includes('cubito') || nameLower.includes('carmencita') || nameLower.includes('color'))) {
          changed = true;
          return {
            ...item,
            name: item.name.replace('(g)', '(kg)'),
            unit: 'kg',
            stock: item.stock === 3000 ? 3 : Math.ceil(Number(item.stock || 0) / 1000),
            goal: 3,
            gramsPerUnit: 1000
          };
        }
        return item;
      });

      // 2. Mapear propiedades de mockInventory
      const updatedInventory = cleanedInventory.map(item => {
        const defaultItem = mockInventory.find(d => d.name === item.name);
        if (defaultItem) {
          const needsStateUpdate = !!defaultItem.isStateAsset !== !!item.isStateAsset;
          const needsSerialUpdate = item.serialNumber === undefined;
          if (needsStateUpdate || needsSerialUpdate) {
            changed = true;
            return {
              ...item,
              isStateAsset: defaultItem.isStateAsset,
              serialNumber: item.serialNumber !== undefined ? item.serialNumber : (defaultItem.serialNumber || ''),
            };
          }
        }
        return item;
      });

      // 3. Añadir ítems faltantes de mockInventory
      mockInventory.forEach(defaultItem => {
        if (!updatedInventory.some(i => i.name === defaultItem.name)) {
          updatedInventory.push(defaultItem);
          changed = true;
        }
      });

      if (changed) {
        setInventory(updatedInventory);
      }
    }
  }, [inventory, setInventory]);

  // ---- Auth (PocketBase con fallback demo) ----
  const [pbAuth, setPbAuth] = useState(() => pbUser());
  const [serverRole, setServerRole] = useState(null);
  const user = pbAuth
    ? { id: pbAuth.id, displayName: pbAuth.name || pbAuth.email, email: pbAuth.email, pb: true }
    : demoUser;

  const role = useMemo(() => {
    if (!user) return 'regular';
    const email = (user.email || '').toLowerCase();
    if (DEFAULT_ADMINS.includes(email)) return 'admin';
    if (user.demo) return user.demoRole === 'owner' ? 'admin' : (user.demoRole || 'admin');
    const r = String(serverRole || 'regular').toLowerCase();
    if (r === 'admin' || r === 'owner') return 'admin';
    if (r === 'collaborator' || r === 'editor' || r === 'colaborador') return 'collaborator';
    return 'regular';
  }, [user, serverRole]);

  useEffect(() => {
    let alive = true;
    if (pbAuth?.email && !DEFAULT_ADMINS.includes(pbAuth.email.toLowerCase())) {
      fetchRole(pbAuth.email).then((r) => { if (alive) setServerRole(r); });
    }
    return () => { alive = false; };
  }, [pbAuth]);

  // ---- Notificaciones locales (Capacitor) ----
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      LocalNotifications.requestPermissions().then((res) => {
        console.log('Permisos de notificaciones:', res.display);
      });
    }
  }, []);

  const triggerLocalNotification = useCallback(async (title, body) => {
    if (Capacitor.isNativePlatform()) {
      try {
        await LocalNotifications.schedule({
          notifications: [
            {
              title,
              body,
              id: Math.floor(Math.random() * 100000),
              schedule: { at: new Date(Date.now() + 1000) },
            }
          ]
        });
      } catch (err) {
        console.warn('Error programando notificación local:', err);
      }
    } else {
      console.log(`[Notificación] ${title}: ${body}`);
      if ('Notification' in window) {
        if (Notification.permission === 'granted') {
          new Notification(title, { body });
        } else if (Notification.permission !== 'denied') {
          Notification.requestPermission().then((permission) => {
            if (permission === 'granted') {
              new Notification(title, { body });
            }
          });
        }
      }
    }
  }, []);

  // ---- Matriz de permisos ----
  const COLLAB_ACTIONS = useMemo(() => new Set([
    'add', 'edit',                 // compatibilidad paginas existentes
    'req.add', 'req.status',
    'inv.move',
    'census.add', 'census.edit', 'census.presence',
    'meds.log', 'log.add',
    'shift.assign', 'asset.loan', 'pass.manage',
    'activity.add', 'activity.edit', 'activity.attendance',
  ]), []);
  const can = useCallback((action) => {
    if (role === 'admin') return true;
    if (role === 'collaborator') {
      if (action === 'planner.edit') return !plannerLocked;
      return COLLAB_ACTIONS.has(action);
    }
    return false;
  }, [role, plannerLocked, COLLAB_ACTIONS]);
  const canWallet = role === 'admin';
  const canDelete = role === 'admin';
  const canEditInventory = role === 'admin';        // edicion directa de stock/fichas
  const canMoveInventory = role !== 'regular';       // bitacora entrada/salida
  const canManageRoles = role === 'admin';
  const plannerEditable = role === 'admin' || (role === 'collaborator' && !plannerLocked);

  // ---- Login / registro ----
  const doLoginPassword = useCallback(async (email, password) => {
    const rec = await loginPassword(email, password);
    setPbAuth(rec);
    setDemoUser(null);
  }, [setDemoUser]);
  const doRegister = useCallback(async (name, email, password) => {
    const rec = await registerUser(name, email, password);
    setPbAuth(rec);
    setDemoUser(null);
  }, [setDemoUser]);
  const doLoginGoogle = useCallback(async () => {
    const rec = await pbLoginGoogle();
    setPbAuth(rec);
    setDemoUser(null);
  }, [setDemoUser]);
  const loginDemo = useCallback((demoRole = 'admin') => {
    const names = { admin: 'Administrador (demo)', collaborator: 'Colaborador (demo)', regular: 'Usuario Regular (demo)' };
    setDemoUser({ displayName: names[demoRole] || 'Demo', email: `${demoRole}@arocha.local`, demo: true, demoRole });
  }, [setDemoUser]);
  const logout = useCallback(() => {
    logoutPB();
    setPbAuth(null);
    setDemoUser(null);
    setServerRole(null);
  }, [setDemoUser]);

  // ---- Gestion de roles (solo admins) ----
  const [rolesList, setRolesList] = useState([]);
  const refreshRoles = useCallback(async () => {
    try { setRolesList(await listRoles()); } catch { setRolesList([]); }
  }, []);
  const assignRole = useCallback(async (email, newRole) => {
    await setRole(email, newRole);
    await refreshRoles();
  }, [refreshRoles]);
  const revokeRole = useCallback(async (email) => {
    await removeRole(email);
    await refreshRoles();
  }, [refreshRoles]);

  // ---- Sincronizacion con PocketBase ----
  const [connected, setConnected] = useState(false);
  const hydrated = useRef({});
  const lastRemote = useRef({});
  const timers = useRef({});

  // Estado online/offline (falla electrica o internet en el colegio)
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Reporte de sincronizacion para la UI + reintento automatico
  const pendingRef = useRef(new Set());
  const backlogRef = useRef(false);
  const [syncState, setSyncState] = useState({ status: 'idle', pending: 0 });
  const [syncMessage, setSyncMessage] = useState('');
  const clearSyncMessage = useCallback(() => setSyncMessage(''), []);
  const reportSync = useCallback((name, status) => {
    const pend = pendingRef.current;
    if (status === 'syncing') {
      pend.add(name);
      if (pend.size > 1) backlogRef.current = true;
      setSyncState({ status: 'syncing', pending: pend.size });
    } else if (status === 'pending') {
      pend.add(name); backlogRef.current = true;
      setSyncState({ status: 'offline', pending: pend.size });
    } else if (status === 'error') {
      pend.add(name); backlogRef.current = true;
      setSyncState({ status: 'error', pending: pend.size });
    } else if (status === 'synced') {
      pend.delete(name);
      if (pend.size === 0) {
        setSyncState({ status: 'synced', pending: 0 });
        if (backlogRef.current) {
          setSyncMessage('Sincronización de datos completada ✓');
          setTimeout(() => setSyncMessage(''), 3500);
          backlogRef.current = false;
        }
      } else {
        setSyncState({ status: 'syncing', pending: pend.size });
      }
    }
  }, []);
  useEffect(() => {
    if (!online) setSyncState((s) => (s.status === 'offline' ? s : { ...s, status: 'offline' }));
  }, [online]);

  const setterMap = useMemo(() => ({
    wallet: setTransactions, inventory: setInventory, movements: setMovements,
    requirements: setRequirements, planner: setPlanner, plannerLocked: setPlannerLocked,
    people: setPeople, medsLog: setMedsLog, activities: setActivities,
    habitability: setHabitability, logbook: setLogbook, shifts: setShifts,
    assets: setAssets, exitPasses: setExitPasses, kits: setKits, recipes: setRecipes,
    psyRequests: setPsyRequests, complaints: setComplaints, refuge_prices: setRefugePrices,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  useEffect(() => {
    if (!pbAuth) { setConnected(false); return undefined; }
    let alive = true;
    let unsub = () => {};
    (async () => {
      const ok = await pingPB();
      if (!alive || !ok) return;
      // hidratar cada dataset (primera vez: sube lo local)
      const current = {
        wallet: transactions, inventory, movements, requirements, planner, plannerLocked,
        people, medsLog, activities, habitability, logbook, shifts, assets, exitPasses, kits,
        recipes, psyRequests, complaints,
      };
      for (const name of Object.keys(setterMap)) {
        try {
          let data = await loadDataset(ORG.id, name);
          if (data !== undefined && data !== null) {
            if (name === 'inventory') {
              const migration = migrateInventoryToRealData(data);
              if (migration.changed) {
                data = migration.inventory;
                await saveDataset(ORG.id, name, data);
              }
            }
            lastRemote.current[name] = JSON.stringify(data);
            setterMap[name](data);
          } else {
            if (name === 'inventory') {
              const migration = migrateInventoryToRealData(current[name]);
              if (migration.changed) {
                current[name] = migration.inventory;
              }
            }
            lastRemote.current[name] = JSON.stringify(current[name]);
            await saveDataset(ORG.id, name, current[name]);
          }
          hydrated.current[name] = true;
        } catch (e) { console.warn('hydrate', name, e?.message); }
      }
      if (!alive) return;
      setConnected(true);
      unsub = subscribeDatasets((name, data, id) => {
        noteRecordId(name, id);
        if (!setterMap[name]) return;
        const json = JSON.stringify(data);
        if (json === lastRemote.current[name]) return;
        lastRemote.current[name] = json;
        setterMap[name](data);
      });
      refreshRoles();
    })();
    return () => { alive = false; unsub(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pbAuth?.id]);

  useDatasetSync(connected, online, 'wallet', transactions, hydrated, lastRemote, timers, reportSync, setTransactions);
  useDatasetSync(connected, online, 'inventory', inventory, hydrated, lastRemote, timers, reportSync, setInventory);
  useDatasetSync(connected, online, 'movements', movements, hydrated, lastRemote, timers, reportSync, setMovements);
  useDatasetSync(connected, online, 'requirements', requirements, hydrated, lastRemote, timers, reportSync, setRequirements);
  useDatasetSync(connected, online, 'planner', planner, hydrated, lastRemote, timers, reportSync, setPlanner);
  useDatasetSync(connected, online, 'plannerLocked', plannerLocked, hydrated, lastRemote, timers, reportSync, setPlannerLocked);
  useDatasetSync(connected, online, 'people', people, hydrated, lastRemote, timers, reportSync, setPeople);
  useDatasetSync(connected, online, 'medsLog', medsLog, hydrated, lastRemote, timers, reportSync, setMedsLog);
  useDatasetSync(connected, online, 'activities', activities, hydrated, lastRemote, timers, reportSync, setActivities);
  useDatasetSync(connected, online, 'habitability', habitability, hydrated, lastRemote, timers, reportSync, setHabitability);
  useDatasetSync(connected, online, 'logbook', logbook, hydrated, lastRemote, timers, reportSync, setLogbook);
  useDatasetSync(connected, online, 'shifts', shifts, hydrated, lastRemote, timers, reportSync, setShifts);
  useDatasetSync(connected, online, 'assets', assets, hydrated, lastRemote, timers, reportSync, setAssets);
  useDatasetSync(connected, online, 'exitPasses', exitPasses, hydrated, lastRemote, timers, reportSync, setExitPasses);
  useDatasetSync(connected, online, 'kits', kits, hydrated, lastRemote, timers, reportSync, setKits);
  useDatasetSync(connected, online, 'recipes', recipes, hydrated, lastRemote, timers, reportSync, setRecipes);
  useDatasetSync(connected, online, 'psyRequests', psyRequests, hydrated, lastRemote, timers, reportSync, setPsyRequests);
  useDatasetSync(connected, online, 'complaints', complaints, hydrated, lastRemote, timers, reportSync, setComplaints);
  useDatasetSync(connected, online, 'refuge_prices', refugePrices, hydrated, lastRemote, timers, reportSync, setRefugePrices);

  // ---- Recetario profesional + catálogo de ingredientes (solo lectura; los escribe el injector del VPS) ----
  // Cacheados en localStorage: se muestran al instante y se revalidan en segundo plano.
  const [recetario, setRecetario] = useLocalStorage('arocha2_recetario', []);
  const [ingredientCatalog, setIngredientCatalog] = useLocalStorage('arocha2_ingredient_catalog', []);
  // Config de secciones (visibilidad/acceso) administrada desde el backoffice.
  const [sectionsConfig, setSectionsConfig] = useLocalStorage('arocha2_sections_config', []);
  useEffect(() => {
    if (!pbAuth?.id) return;
    let alive = true;
    (async () => {
      try {
        const [rec, cat, sec] = await Promise.all([
          loadDataset(ORG.id, 'recetario'),
          loadDataset(ORG.id, 'ingredient_catalog'),
          loadDataset(ORG.id, 'sections_config'),
        ]);
        if (!alive) return;
        if (Array.isArray(rec) && rec.length) setRecetario(rec);
        if (Array.isArray(cat) && cat.length) setIngredientCatalog(cat);
        if (Array.isArray(sec)) setSectionsConfig(sec);
      } catch { /* sin datos; se conserva la caché */ }
    })();
    return () => { alive = false; };
  }, [pbAuth?.id]);

  // ¿El rol actual puede ver una sección, según la config del backoffice?
  const canSeeSection = useCallback((key) => {
    const cfg = (sectionsConfig || []).find((s) => s.key === key);
    if (!cfg) return true; // sin config = visible (comportamiento por defecto)
    if (cfg.enabled === false) return false;
    const rank = { regular: 0, collaborator: 1, admin: 2 };
    const need = { all: 0, collaborator: 1, admin: 2 }[cfg.access || 'all'];
    return (rank[role] ?? 0) >= need;
  }, [sectionsConfig, role]);

  // Precio de mercado por unidad derivado del catálogo profesional (respaldo cuando
  // el scraper no cubre el ítem). Devuelve USD por "unidad de compra" del inventario.
  const catalogPrice = useMemo(() => {
    const priced = (ingredientCatalog || []).filter((c) => Number(c.cpgUsd) > 0);
    if (!priced.length) return () => null;
    const STOP = new Set(['de', 'en', 'la', 'el', 'con', 'sin', 'y', 'del', 'los', 'las', 'a', 'al', 'tipo', 'para',
      'kg', 'bulto', 'caja', 'cesta', 'galon', 'paquete', 'pieza', 'bolsa', 'panela', 'comestible', '1kg', 'lt', 'litro', 'litros']);
    const toks = (s) => norm(s).replace(/\([^)]*\)/g, ' ').split(/\s+/).filter((t) => t.length > 2 && !STOP.has(t));
    const teq = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));
    const ALIAS = { 'harina juana': 'harina maiz precocida', 'pasta corta': 'pasta', 'papa': 'papa cruda', 'name': 'name raiz' };
    return (name, gpu) => {
      if (!gpu || gpu <= 0) return null;
      const q = ALIAS[norm(name).replace(/\([^)]*\)/g, '').trim()] || name;
      const ti = toks(q);
      if (!ti.length) return null;
      let best = null, bs = 0;
      for (const c of priced) {
        const tt = toks(c.commonName);
        if (!tt.length) continue;
        const w1 = ti.filter((x) => tt.some((y) => teq(x, y))).length / ti.length;
        const w2 = tt.filter((y) => ti.some((x) => teq(x, y))).length / tt.length;
        const s = Math.max(w1, w2 * 0.9) + (teq(ti[0], tt[0]) ? 0.15 : 0);
        if (s > bs) { best = c; bs = s; }
      }
      return bs >= 0.6 && best ? Number(best.cpgUsd) * gpu : null;
    };
  }, [ingredientCatalog]);

  // ---- Tasa cambiaria (API Finve) ----
  const [rates, setRates] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      // En el APK la ruta relativa no existe (no hay serverless local); el
      // dominio absoluto es el que responde (ya con CORS). Se prueban ambos.
      const urls = ['https://arocha.vercel.app/api/rates', '/api/rates'];
      for (const u of urls) {
        try {
          const r = await fetch(u, { signal: AbortSignal.timeout(8000) });
          if (!r.ok) continue;
          const data = await r.json();
          if (alive && data.rate) {
            setRates({ ...data, manual: false });
            // recordar la ultima tasa real para el modo sin conexion
            try { localStorage.setItem('arocha2_last_rate', JSON.stringify({ rate: data.rate, date: data.date })); } catch { /* noop */ }
            return;
          }
        } catch { /* siguiente */ }
      }
      if (alive) {
        let cached = null;
        try { cached = JSON.parse(localStorage.getItem('arocha2_last_rate') || 'null'); } catch { /* noop */ }
        setRates(manualRate
          ? { rate: manualRate.rate, date: manualRate.date, source: 'Tasa manual', manual: true }
          : cached && cached.rate
            ? { rate: cached.rate, date: cached.date, source: 'BCV (última conocida)', manual: true }
            : { rate: 709.69, date: '2026-07-10', source: 'BCV (referencial)', manual: true });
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
  const [view, setView] = useState(() => {
    const hash = window.location.hash.replace('#/', '');
    return hash || 'dashboard';
  });

  const navigate = useCallback((v) => {
    setView(v);
    window.location.hash = `#/${v}`;
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#/', '');
      if (hash && hash !== view) {
        setView(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [view]);

  useEffect(() => {
    const hash = window.location.hash.replace('#/', '');
    if (!hash && view) {
      window.history.replaceState(null, '', `#/${view}`);
    }
  }, [view]);

  // ---- Censo ----
  const addPerson = useCallback((p) => {
    setPeople((prev) => [{ presence: 'Presente', schooling: 'No aplica', employment: 'No aplica', skills: 'Sin experiencia técnica', email: '', state: 'Miranda', municipality: 'Sucre', parish: 'Petare', ...p, id: makeId('p'), orgId: ORG.id, age: Number(p.age) || 0 }, ...prev]);
  }, [setPeople]);
  // Importacion masiva (Excel de instituciones): dedupe por cedula y,
  // si la fila no trae cedula, por nombre normado. Devuelve el resumen.
  const addPeopleBulk = useCallback((list) => {
    const byCi = new Set(people.map((p) => String(p.ci || '').replace(/\D/g, '')).filter(Boolean));
    const byName = new Set(people.map((p) => norm(p.name)));
    const nuevos = [];
    let skipped = 0;
    for (const raw of list) {
      const ci = String(raw.ci || '').replace(/\D/g, '');
      const nameKey = norm(raw.name);
      if ((ci && byCi.has(ci)) || (!ci && byName.has(nameKey))) { skipped++; continue; }
      nuevos.push({
        presence: 'Presente', schooling: 'No aplica', employment: 'No aplica',
        skills: 'Sin experiencia técnica', email: '', state: 'Miranda',
        municipality: 'Sucre', parish: 'Petare', condition: 'Ninguna',
        medication: 'Ninguna', sex: 'Sin determinar',
        ...raw, ci, id: makeId('p'), orgId: ORG.id, age: Number(raw.age) || 0,
        importSource: 'excel',
      });
      if (ci) byCi.add(ci);
      byName.add(nameKey);
    }
    if (nuevos.length) setPeople((prev) => [...nuevos, ...prev]);
    return { added: nuevos.length, skipped };
  }, [people, setPeople]);
  const updatePerson = useCallback((id, patch) => {
    setPeople((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, [setPeople]);
  const deletePerson = useCallback((id) => {
    setPeople((prev) => prev.filter((p) => p.id !== id));
  }, [setPeople]);

  const demographics = useMemo(() => {
    const active = people.filter((p) => p.presence !== 'Egresado');
    const present = people.filter((p) => !p.presence || p.presence === 'Presente');
    const total = active.length;
    const kids = active.filter((p) => p.age <= 12).length;
    const toddlers = active.filter((p) => p.age <= 3).length;
    const teens = active.filter((p) => p.age >= 13 && p.age <= 17).length;
    const adults = active.filter((p) => p.age >= 18 && p.age <= 59).length;
    const seniors = active.filter((p) => p.age >= 60).length;
    const female = active.filter((p) => p.sex === 'Femenino').length;
    const male = active.filter((p) => p.sex === 'Masculino').length;
    const women1250 = active.filter((p) => p.sex === 'Femenino' && p.age >= 12 && p.age <= 50).length;
    const medicalAlerts = active.filter((p) => p.medication && !/^(ninguna|ninguno|no|—|-)?$/i.test(p.medication.trim()));
    const unschooledMinors = active.filter((p) => p.age < 18 && p.schooling === 'Desescolarizado');

    const totalMinors = active.filter((p) => p.age < 18).length;
    const uascCount = active.filter((p) => p.age < 18 && p.isUnaccompanied === true).length;
    const uascPct = totalMinors > 0 ? (uascCount / totalMinors) * 100 : 0;

    const fhhCount = active.filter((p) => p.sex === 'Femenino' && p.isFhh === true).length;
    const fhhPct = female > 0 ? (fhhCount / female) * 100 : 0;

    return {
      total, presentCount: present.length, kids, toddlers, teens, adults, seniors, female, male, women1250,
      medicalAlerts, unschooledMinors, uascCount, uascPct, fhhCount, fhhPct
    };
  }, [people]);

  // ---- Toma de medicamentos (anti doble dosis) ----
  const medDoseToday = useCallback((personId) => medsLog[`${personId}|${todayKey()}`] || null, [medsLog]);
  const registerMedDose = useCallback((personId) => {
    const key = `${personId}|${todayKey()}`;
    const existing = medsLog[key];
    if (existing) return { ok: false, existing };
    const entry = { time: timeLabel(), by: user?.displayName || user?.email || 'desconocido' };
    setMedsLog((prev) => ({ ...prev, [key]: entry }));
    return { ok: true, entry };
  }, [medsLog, setMedsLog, user]);

  // ---- Billetera + tesoreria ----
  const wallet = useMemo(() => {
    const sum = (currency, type) => transactions
      .filter((t) => t.currency === currency && t.type === type)
      .reduce((s, t) => s + Number(t.amount), 0);
    const usdIn = sum('USD', 'Ingreso'); const usdOut = sum('USD', 'Egreso');
    const bsIn = sum('Bs', 'Ingreso'); const bsOut = sum('Bs', 'Egreso');
    return { usd: usdIn - usdOut, bs: bsIn - bsOut, income: { usd: usdIn, bs: bsIn }, expense: { usd: usdOut, bs: bsOut } };
  }, [transactions]);

  const inventoryWithPrices = useMemo(() => {
    if (!Array.isArray(inventory)) return [];

    return inventory.map((item) => {
      let updatedItem = { ...item };

      // 1. Ajustar meta de medicina dinámicamente según perfil epidemiológico para N personas
      if (item.category === 'Medicinas') {
        const N = (demographics && demographics.total > 0) ? demographics.total : 100;
        const nameLower = item.name.toLowerCase();
        if (nameLower.includes('captopril')) {
          updatedItem.goal = Math.ceil(N * 0.15 * 1.5); // Hipertensos (15% población, 1.5 cajas/mes)
        } else if (nameLower.includes('acetaminofen')) {
          updatedItem.goal = Math.ceil(N * 0.10 * 1.0); // Fiebre/dolor agudo (10% población, 1 caja/mes)
        } else if (nameLower.includes('ibuprofeno')) {
          updatedItem.goal = Math.ceil(N * 0.30 * 0.15 * 1.0); // Niños con fiebre (30% niños, 15% enferman/mes, 1 frasco)
        } else if (nameLower.includes('omeprazol')) {
          updatedItem.goal = Math.ceil(N * 0.08 * 1.0); // Gastritis (8% población, 1 caja/mes)
        } else if (nameLower.includes('ketoprofeno')) {
          updatedItem.goal = Math.ceil(N * 0.05 * 1.0); // Dolor fuerte (5% población, 1 caja/mes)
        } else if (nameLower.includes('diclofenac')) {
          updatedItem.goal = Math.ceil(N * 0.03 * 1.0); // Dolor/inflamación (3% población, 1 caja/mes)
        }
      }

      // 2. Cruzar precios del scraper
      // price_locked = precio fijado a mano (fix_precios.js): el scraper NO lo pisa
      if (Array.isArray(refugePrices) && refugePrices.length > 0 && !item.price_locked) {
        const itemNameNorm = norm(item.name);
        let matchedPriceItem = refugePrices.find(p => norm(p.item_name) === itemNameNorm);

        // --- Mapeos especiales para nombres modificados ---
        if (!matchedPriceItem) {
          if (itemNameNorm === 'harina de maiz bulto') {
            matchedPriceItem = refugePrices.find(p => norm(p.item_name) === 'harina pan bulto' 
                              || norm(p.item_name) === 'harina juana bulto');
          }
          else if (itemNameNorm === 'harina juana paquete 1kg') {
            const bultoPrice = refugePrices.find(p => norm(p.item_name) === 'harina juana bulto'
                              || norm(p.item_name) === 'harina pan bulto');
            if (bultoPrice) {
              matchedPriceItem = {
                price_usd: Number((bultoPrice.price_usd / 20).toFixed(2)),
                matched_on: bultoPrice.matched_on,
                is_fallback: bultoPrice.is_fallback
              };
            }
          }
          else if (itemNameNorm === 'arroz paquete 1kg') {
            const bultoPrice = refugePrices.find(p => norm(p.item_name) === 'arroz bulto');
            if (bultoPrice) {
              matchedPriceItem = {
                price_usd: Number((bultoPrice.price_usd / 24).toFixed(2)),
                matched_on: bultoPrice.matched_on,
                is_fallback: bultoPrice.is_fallback
              };
            }
          }
          // --- Mapeos manuales para alimentos sin coincidencia exacta en scraper ---
          else if (itemNameNorm === 'pollo picado bolsa') {
            matchedPriceItem = { price_usd: 9.46, matched_on: 'manual_fallback', is_fallback: true };
          }
          else if (itemNameNorm === 'queso duro caja') {
            matchedPriceItem = { price_usd: 65.00, matched_on: 'manual_fallback', is_fallback: true };
          }
          else if (itemNameNorm === 'calabacin cesta') {
            matchedPriceItem = { price_usd: 25.00, matched_on: 'manual_fallback', is_fallback: true };
          }
          else if (itemNameNorm === 'cilantro kg') {
            matchedPriceItem = { price_usd: 3.50, matched_on: 'manual_fallback', is_fallback: true };
          }
          else if (itemNameNorm === 'pulpa de fruta kg') {
            matchedPriceItem = { price_usd: 4.50, matched_on: 'manual_fallback', is_fallback: true };
          }
          else if (itemNameNorm === 'name kg') {
            matchedPriceItem = { price_usd: 2.50, matched_on: 'manual_fallback', is_fallback: true };
          }
        }

        // Tope de sanidad: un precio de retail absurdo para la categoria es un
        // falso positivo del fuzzy del scraper (ej. bolsas a $334) — se ignora.
        const PRICE_CAPS = {
          'Alimentos': 120, 'Hortalizas y Verduras': 80, 'Comida preparada': 50,
          'Medicinas': 60, 'Insumos médicos': 200, 'Higiene': 40, 'Limpieza': 60,
          'Químicos y Detergentes': 120, 'Contenedores y Desechos': 120,
          'Artículos Personales': 60, 'Ropa': 40, 'Colchonetas': 80,
          'Electrodomésticos': 1500, 'Mobiliario': 250, 'Oficina': 30,
          'Iluminación': 60, 'Bebés': 60, 'Energía/Gas': 300, 'Juguetes': 40,
        };
        const cap = PRICE_CAPS[item.category] ?? 200;
        if (matchedPriceItem && Number(matchedPriceItem.price_usd) <= cap) {
          updatedItem.price_usd = matchedPriceItem.price_usd;
          updatedItem.unitCost = matchedPriceItem.price_usd;
          updatedItem.price_source = matchedPriceItem.matched_on;
          updatedItem.is_fallback_price = matchedPriceItem.is_fallback;
        }
      }

      // 3. Respaldo: precio del catálogo profesional de recetas (víveres a granel que
      //    el scraper no cubre: arroz/harina/azúcar/aceite/café por bulto, cestas, etc.)
      const FOODCATS = ['Alimentos', 'Proteínas y Lácteos', 'Hortalizas y Verduras', 'Víveres Secos', 'Salsas', 'Bebidas', 'Comida preparada'];
      if (!(Number(updatedItem.unitCost) > 0) && !updatedItem.isStateAsset && FOODCATS.includes(item.category)) {
        const p = catalogPrice(item.name, Number(item.gramsPerUnit) || 0);
        if (p && p > 0) {
          updatedItem.unitCost = Number(p.toFixed(2));
          updatedItem.price_usd = updatedItem.unitCost;
          updatedItem.price_source = 'catalogo-recetas';
          updatedItem.is_fallback_price = true;
        }
      }

      return updatedItem;
    });
  }, [inventory, refugePrices, demographics?.total, catalogPrice]);

  const treasury = useMemo(() => {
    const consumableCategories = [
      'Alimentos', 'Proteínas y Lácteos', 'Hortalizas y Verduras', 'Víveres Secos',
      'Salsas', 'Bebidas', 'Agua', 'Comida preparada', 'Medicinas', 'Insumos médicos',
      'Higiene', 'Limpieza', 'Químicos y Detergentes', 'Bebés', 'Energía/Gas'
    ];
    
    // Filtro reutilizable para excluir activos durables
    const isConsumable = (i) => {
      if (i.isStateAsset) return false;
      if (!consumableCategories.includes(i.category)) return false;
      
      const nameLower = i.name.toLowerCase();
      if (
        nameLower.includes('lampara') ||
        nameLower.includes('tobo') ||
        nameLower.includes('escoba') ||
        nameLower.includes('cepillo') ||
        nameLower.includes('haragan') ||
        nameLower.includes('haragán') ||
        nameLower.includes('mopa') ||
        nameLower.includes('pala') ||
        nameLower.includes('palo') ||
        nameLower.includes('vaso') ||
        nameLower.includes('coleto') ||
        nameLower.includes('contenedor') ||
        nameLower.includes('pipote') ||
        nameLower.includes('cubierto') ||
        nameLower.includes('tenedor') ||
        nameLower.includes('cuchillo') ||
        nameLower.includes('cucharilla') ||
        nameLower.includes('banera') ||
        nameLower.includes('bañera') ||
        nameLower.includes('tabla') ||
        i.category === 'Iluminación' ||
        i.category === 'Contenedores y Desechos'
      ) {
        return false;
      }
      return true;
    };

    const inventoryValue = inventoryWithPrices.reduce((s, i) => s + Number(i.stock || 0) * Number(i.unitCost || 0), 0);
    
    const deficitCost = inventoryWithPrices
      .filter(isConsumable)
      .reduce((s, i) => s + Math.max(0, Number(i.goal || 0) - Number(i.stock || 0)) * Number(i.unitCost || 0), 0);

    const monthlyCost = inventoryWithPrices
      .filter(isConsumable)
      .reduce((s, i) => s + Number(i.goal || 0) * Number(i.unitCost || 0), 0);

    const N = (demographics && demographics.total > 0) ? demographics.total : 100;
    const budgetPerCapita = monthlyCost / N;
    const budgetPerCapitaAnnual = budgetPerCapita * 12;

    const rate = rates?.rate || 0;
    const totalUsdEquivalent = wallet.usd + (rate > 0 ? wallet.bs / rate : 0);
    const donationGap = Math.max(0, deficitCost - Math.max(0, totalUsdEquivalent));
    
    return { inventoryValue, deficitCost, donationGap, totalUsdEquivalent, monthlyCost, budgetPerCapita, budgetPerCapitaAnnual };
  }, [inventoryWithPrices, wallet, rates, demographics]);

  const addTransaction = useCallback((tx) => {
    setTransactions((prev) => [
      { ...tx, id: `t${Date.now()}`, orgId: ORG.id, amount: Math.abs(Number(tx.amount) || 0), date: nowLabel(), by: user?.email || '' },
      ...prev,
    ]);
  }, [setTransactions, user]);
  const deleteTransaction = useCallback((id) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  }, [setTransactions]);

  // ---- Inventario (edicion directa: solo admin) ----
  const addInventoryItem = useCallback((item) => {
    setInventory((prev) => [{
      state: 'Miranda', municipality: 'Sucre', parish: 'Petare',
      ente: 'Otro', isStateAsset: false, notaEntrega: '',
      ...item, id: `i${Date.now()}`, orgId: ORG.id,
      barcode: item.barcode || nextBarcode(prev),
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

  // ---- Movimientos de almacen (bitacora auditable, para colaboradores) ----
  const applyMovement = useCallback(({ itemId, type, qty, concept }) => {
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return { ok: false, error: 'Insumo no encontrado' };
    const q = Math.max(1, Number(qty) || 0);
    if (type === 'Salida' && Number(item.stock) < q) {
      return { ok: false, error: `Stock insuficiente: solo hay ${item.stock} ${item.unit}` };
    }
    setInventory((prev) => prev.map((i) => (
      i.id === itemId ? { ...i, stock: type === 'Entrada' ? Number(i.stock) + q : Number(i.stock) - q } : i
    )));
    setMovements((prev) => [{
      id: `m${Date.now()}`, orgId: ORG.id, itemId, itemName: item.name, type, qty: q,
      concept: concept || '', by: user?.displayName || user?.email || 'desconocido', date: nowLabel(),
    }, ...prev]);
    return { ok: true };
  }, [inventory, setInventory, setMovements, user]);

  // ---- Requerimientos (con deteccion de duplicados) ----
  const findDuplicateRequirement = useCallback((itemName) => {
    const n = norm(itemName);
    return requirements.find((r) => norm(r.item) === n && r.status !== 'Adquirido') || null;
  }, [requirements]);
  const addRequirement = useCallback((req) => {
    setRequirements((prev) => [{
      state: 'Miranda', municipality: 'Sucre', parish: 'Petare',
      ...req, id: `r${Date.now()}${Math.floor(Math.random() * 1000)}`, orgId: ORG.id,
      qty: Number(req.qty) || 1, cost: Number(req.cost) || 0,
      date: nowLabel().split(',')[0], createdBy: user?.displayName || user?.email || 'sistema',
    }, ...prev]);
  }, [setRequirements, user]);
  const updateRequirement = useCallback((id, patch) => {
    setRequirements((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, [setRequirements]);
  const deleteRequirement = useCallback((id) => {
    setRequirements((prev) => prev.filter((r) => r.id !== id));
  }, [setRequirements]);

  // ---- Planificador (con candado y presencia) ----
  const setMeal = useCallback((day, meal, recipeId) => {
    setPlanner((prev) => {
      const key = `${day}|${meal}`;
      const next = { ...prev };
      if (!recipeId) delete next[key];
      else next[key] = { recipeId };
      return next;
    });
  }, [setPlanner]);
  const togglePlannerLock = useCallback(() => setPlannerLocked((v) => !v), [setPlannerLocked]);

  const verifyWeeklySupply = useCallback(() => {
    const totalPeople = Math.max(1, demographics.presentCount);
    const gramsNeeded = {};
    Object.values(planner).forEach((cell) => {
      const recipe = recipes.find((r) => r.id === cell.recipeId);
      if (!recipe) return;
      recipe.ingredients.forEach((ing) => {
        let perPersonGrams = ing.grams;
        const n = norm(ing.name);
        if (n.includes('carmencita') || n.includes('color') || n.includes('cubito') || n.includes('sal')) {
          if (perPersonGrams > 5) {
            perPersonGrams = perPersonGrams / totalPeople;
          }
          if (perPersonGrams > 2) {
            perPersonGrams = 2;
          }
        }
        gramsNeeded[ing.name] = (gramsNeeded[ing.name] || 0) + perPersonGrams * totalPeople;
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
  }, [planner, inventory, demographics.presentCount, recipes]);

  const createRequirementsFromReport = useCallback((report) => {
    let created = 0;
    report.forEach((r) => {
      if (r.ok || findDuplicateRequirement(r.name)) return;
      const qty = r.missingUnits && r.missingUnits > 0 ? r.missingUnits : 1;
      addRequirement({
        item: r.name, qty,
        cost: Number((qty * (r.unitCost || 0)).toFixed(2)),
        urgency: 'Crítico', parish: 'Petare', status: 'Pendiente',
      });
      created += 1;
    });
    return created;
  }, [addRequirement, findDuplicateRequirement]);

  // ---- Censo medico <-> inventario ----
  const medicineStatusFor = useCallback((person) => {
    const med = norm(person.medication);
    if (!med || ['ninguna', 'ninguno', 'no', '', '—', '-'].includes(med)) return null;
    const firstWord = med.split(/\s+/)[0];
    const item = inventory.find((i) => {
      const n = norm(i.name);
      return n.includes(firstWord) || med.includes(n.split(/\s+/)[0]);
    });
    if (!item) return { found: false, stock: 0, label: 'No registrado en almacén' };
    const low = Number(item.stock) <= 0 || Number(item.stock) < Number(item.goal) * 0.25;
    return { found: true, stock: Number(item.stock), unit: item.unit, low, label: Number(item.stock) <= 0 ? 'Agotado en almacén' : (low ? 'Stock bajo' : 'En stock') };
  }, [inventory]);
  const requireMedicine = useCallback((medicationName, loc = {}) => {
    if (findDuplicateRequirement(medicationName)) return false;
    addRequirement({
      item: medicationName,
      qty: 10,
      cost: 0,
      urgency: 'Crítico',
      state: loc.state || 'Miranda',
      municipality: loc.municipality || 'Sucre',
      parish: loc.parish || 'Petare',
      status: 'Pendiente'
    });
    return true;
  }, [addRequirement, findDuplicateRequirement]);

  // ---- Calculadora de aseo (incluye higiene femenina) ----
  const hygieneDemand = useMemo(() => {
    const totalPeople = demographics.total;
    return HYGIENE_RATES.map((h) => {
      let demand;
      if (h.per === 'toddler') demand = demographics.toddlers * h.qtyPerWeek;
      else if (h.per === 'women') demand = Math.ceil(demographics.women1250 * (h.qtyPerWeek || 0.25));
      else demand = Math.ceil((totalPeople / h.people) * h.qtyPerWeek);
      const item = inventory.find((i) => norm(i.name) === norm(h.item));
      const stock = item ? Number(item.stock) : 0;
      const deficit = Math.max(0, Math.ceil(demand) - stock);
      return {
        item: h.item, rule: h.rule, demand: Math.ceil(demand), stock,
        unit: item ? item.unit : 'unidades',
        unitCost: item ? Number(item.unitCost) || 0 : 0,
        registered: Boolean(item), ok: deficit === 0, deficit,
      };
    });
  }, [inventory, demographics]);
  const addHygieneDeficitToRequirements = useCallback((row) => {
    if (findDuplicateRequirement(row.item)) return false;
    addRequirement({
      item: row.item, qty: row.deficit,
      cost: Number((row.deficit * (row.unitCost || 0)).toFixed(2)),
      urgency: 'Alto', parish: 'Petare', status: 'Pendiente',
    });
    return true;
  }, [addRequirement, findDuplicateRequirement]);

  // ---- Plan de cocina 30 días (recetario real → presupuesto per cápita, abastecimiento y despachos) ----
  const kitchenPlan30 = useMemo(() => {
    if (!recetario.length) return null;
    const comensales = Math.max(1, demographics.total || 60);
    const recById = new Map(recetario.map((r) => [r.id, r]));

    const cppOf = (r, seen = new Set()) => {
      if (!r || seen.has(r.id)) return 0;
      seen.add(r.id);
      let total = 0;
      for (const ing of (r.ingredients || [])) {
        if (ing.isInternalRef) continue;
        if (ing.isSubRecipe && ing.subRecipeId && recById.has(ing.subRecipeId)) {
          const sub = recById.get(ing.subRecipeId);
          total += cppOf(sub, seen) * Math.max(1, sub.portions || 1) * ((Number(ing.netRawGrams) || 0) / (sub.totals?.yieldGrams || 1000));
        } else total += Number(ing.cost) || 0;
      }
      const cpp = total / Math.max(1, r.portions || 1);
      return cpp > 0 ? cpp : (Number(r.totals?.costPerPortion) || 0);
    };

    // Pools por rol de comida: MODO EXTRA ECONOMICO para refugio.
    // Topes de costo por porcion agresivos; si un tope deja el pool vacio,
    // cae a las 3 recetas mas baratas de la categoria para no romper el plan.
    const pool = (cats, max, maxCpp = 99) => {
      const viable = recetario.filter((r) => cats.includes(r.category) && r.viability?.level !== 'Baja' && cppOf(r) > 0);
      const capped = viable.filter((r) => cppOf(r) <= maxCpp).sort((a, b) => cppOf(a) - cppOf(b)).slice(0, max);
      if (capped.length) return capped;
      return viable.sort((a, b) => cppOf(a) - cppOf(b)).slice(0, 3);
    };
    const desayunos = pool(['desayunos'], 6, 0.5);
    const panes = pool(['panes'], 6, 0.35);
    const almuerzos = pool(['aves', 'carnes', 'pescados', 'principales', 'cereales'], 10, 1.3);
    const sopas = pool(['sopas y cremas'], 6, 0.9);
    const cenas = pool(['ensaladas', 'cereales', 'sopas y cremas', 'desayunos'], 6, 0.65);
    if (!almuerzos.length && !desayunos.length) return null;
    const pick = (arr, i) => (arr.length ? arr[i % arr.length] : null);

    const days = [];
    for (let d = 0; d < 30; d++) {
      const meals = [
        { meal: 'Desayuno', recipes: [pick(desayunos, d), pick(panes, d)].filter(Boolean) },
        { meal: 'Almuerzo', recipes: [d % 3 === 0 ? pick(sopas, d) : null, pick(almuerzos, d)].filter(Boolean) },
        { meal: 'Cena', recipes: [pick(cenas, d + 3)].filter(Boolean) },
      ];
      const all = meals.flatMap((m) => m.recipes);
      days.push({
        day: d + 1, meals,
        costPerPerson: all.reduce((s, r) => s + cppOf(r), 0),
        kcalPerPerson: all.reduce((s, r) => s + (Number(r.totals?.kcalPerPortion) || 0), 0),
        protPerPerson: all.reduce((s, r) => s + (Number(r.totals?.proteinPerPortion) || 0), 0),
      });
    }

    // Explosión de ingredientes de los 30 días (resuelve sub-recetas) → demanda base
    const acc = new Map();
    const explode = (rid, scale, seen) => {
      const r = recById.get(rid);
      if (!r || seen.has(rid)) return;
      const seen2 = new Set(seen); seen2.add(rid);
      for (const ing of (r.ingredients || [])) {
        if (ing.isInternalRef) continue;
        // el agua de cocción no se compra ni cuenta contra la bodega
        if (ing.priceSource === 'agua' || /\b(agua|water|hielo|ice)\b/.test(norm(ing.name))) continue;
        const grams = (Number(ing.netRawGrams) || 0) * scale;
        if (ing.isSubRecipe && ing.subRecipeId && recById.has(ing.subRecipeId)) {
          explode(ing.subRecipeId, grams / (recById.get(ing.subRecipeId).totals?.yieldGrams || 1000), seen2);
        } else {
          const key = norm(ing.name);
          const cf = Math.min(3, Number(ing.correctionFactor) || 1); // clamp: factores >3 son errores de tabla
          const e = acc.get(key) || { name: ing.name, grams: 0, buyGrams: 0, cost: 0, cf };
          e.grams += grams; e.buyGrams += grams * cf; e.cost += (Number(ing.cost) || 0) * scale;
          acc.set(key, e);
        }
      }
    };
    days.forEach((d) => d.meals.forEach((m) => m.recipes.forEach((r) => explode(r.id, comensales / Math.max(1, r.portions || 1), new Set()))));

    // Match ingredientes ↔ ítems del inventario (bodega real)
    const gpuOf = (it) => {
      if (Number(it.gramsPerUnit) > 0) return Number(it.gramsPerUnit);
      const n = norm(it.name); const u = norm(it.unit);
      const m = /\((\d+(?:[.,]\d+)?)\s*(kg|g|gr|l|lt)s?\)/.exec(n);
      if (m) { const v = parseFloat(m[1].replace(',', '.')); return ['kg', 'l', 'lt'].includes(m[2]) ? v * 1000 : v; }
      if (n.includes('(kg)') || ['kg', 'kilos', 'litros'].includes(u)) return 1000;
      if (n.includes('cesta')) return 15000;
      if (n.includes('bulto')) return n.includes('arroz') || n.includes('papelon') ? 24000 : n.includes('pasta') ? 12000 : n.includes('leche') ? 10000 : 20000;
      if (n.includes('galon')) return 3800;
      if (n.includes('bolsa')) return 3000;
      if (n.includes('caja')) return n.includes('aceite') ? 12000 : 10000;
      if (n.includes('pieza')) return 2500;
      return 0;
    };
    const STOPW = new Set(['de', 'en', 'la', 'el', 'con', 'sin', 'y', 'del', 'los', 'las', 'a', 'al', 'tipo', 'para']);
    const toks = (s) => norm(s).replace(/\([^)]*\)/g, ' ').split(/\s+/).filter((t) => t.length > 2 && !STOPW.has(t));
    // prefijo de 6 (no 5) evita falsos tipo aceite↔aceituna
    const tokEq = (a, b) => a === b || (a.length >= 6 && b.length >= 6 && a.slice(0, 6) === b.slice(0, 6));
    const foodItems = inventory.filter((i) => ['Alimentos', 'Proteínas y Lácteos', 'Hortalizas y Verduras', 'Víveres Secos', 'Salsas', 'Bebidas', 'Agua', 'Comida preparada'].includes(i.category));
    const matchItem = (ingName) => {
      const nLower = ingName.toLowerCase();
      if (nLower.includes('pollo') || nLower.includes('gallina') || nLower.includes('pechuga') || nLower.includes('muslo') || nLower.includes('alitas')) {
        const found = foodItems.find(it => it.name.toLowerCase().includes('pollo picado'));
        if (found) return found;
      }
      if (nLower.includes('queso')) {
        if (nLower.includes('mozzarella')) {
          const found = foodItems.find(it => it.name.toLowerCase().includes('mozzarella'));
          if (found) return found;
        }
        if (nLower.includes('amarillo')) {
          const found = foodItems.find(it => it.name.toLowerCase().includes('amarillo'));
          if (found) return found;
        }
        const found = foodItems.find(it => it.name.toLowerCase().includes('queso duro'));
        if (found) return found;
      }
      if (nLower.includes('mantequilla') || nLower.includes('margarina') || nLower.includes('manteca')) {
        const found = foodItems.find(it => it.name.toLowerCase().includes('mantequilla'));
        if (found) return found;
      }

      const ti = toks(ingName);
      let best = null, bs = 0;
      for (const it of foodItems) {
        const tt = toks(it.name);
        if (!ti.length || !tt.length) continue;
        const w1 = ti.filter((x) => tt.some((y) => tokEq(x, y))).length / ti.length;
        const w2 = tt.filter((y) => ti.some((x) => tokEq(x, y))).length / tt.length;
        const s = Math.max(w1, w2 * 0.95) + (tokEq(ti[0], tt[0]) ? 0.15 : 0);
        if (s > bs) { best = it; bs = s; }
      }
      return bs >= 0.6 ? best : null;
    };

    const byItem = new Map(); const unmatched = [];
    for (const e of acc.values()) {
      const it = matchItem(e.name);
      if (!it) { unmatched.push(e); continue; }
      // leche líquida de recetas vs "Leche en polvo" de bodega: ~125 g de polvo por litro
      const toPowder = norm(it.name).includes('polvo') && norm(e.name).includes('leche') && !norm(e.name).includes('polvo');
      const conv = toPowder ? 1 / 8 : 1;
      const g = byItem.get(it.name) || { item: it, grams: 0, buyGrams: 0, cost: 0, ingredients: [] };
      g.grams += e.grams * conv; g.buyGrams += e.buyGrams * conv; g.cost += e.cost;
      g.ingredients.push(e.name);
      byItem.set(it.name, g);
    }

    const demandByInvItem = {};
    const rows = [...byItem.values()].map((g) => {
      const gpu = gpuOf(g.item);
      const stockGrams = gpu > 0 ? (Number(g.item.stock) || 0) * gpu : 0;
      const daily = g.grams / 30;
      demandByInvItem[g.item.name] = daily;
      const buy30 = Math.max(0, g.buyGrams - stockGrams);
      const buy15 = Math.max(0, g.buyGrams / 2 - stockGrams);
      const units30 = gpu > 0 ? Math.ceil(buy30 / gpu) : null;
      const units15 = gpu > 0 ? Math.ceil(buy15 / gpu) : null;
      const unitCost = Number(g.item.unitCost) || 0;
      const cpg = g.grams > 0 ? g.cost / g.grams : 0; // costo por gramo según recetario
      // Perecibilidad: el stock objetivo es el CICLO del tier, no el mes completo.
      // El factor de compra (mermas) se aplica a lo que falta del ciclo.
      const buyFactor = g.grams > 0 ? g.buyGrams / g.grams : 1;
      const cyc = cycleStatus({ name: g.item.name, dailyGrams: daily, stockGrams });
      const buyCycleGrams = cyc.state === 'faltante' ? cyc.missingGrams * buyFactor : 0;
      const unitsCycle = gpu > 0 ? Math.ceil(buyCycleGrams / gpu) : null;
      return {
        name: g.item.name, unit: g.item.unit, gpu, ingredients: g.ingredients,
        demand30: g.grams, daily, stock: Number(g.item.stock) || 0, stockGrams,
        daysLeft: daily > 0 ? Math.floor(stockGrams / daily) : 999,
        buy15, buy30, units15, units30,
        cost15: units15 !== null && unitCost > 0 ? units15 * unitCost : buy15 * cpg,
        cost30: units30 !== null && unitCost > 0 ? units30 * unitCost : buy30 * cpg,
        tier: cyc.tier, cycleState: cyc.state, targetGrams: cyc.targetGrams,
        buyFactor, buyCycleGrams, unitsCycle,
        costCycle: unitsCycle !== null && unitCost > 0 ? unitsCycle * unitCost : buyCycleGrams * cpg,
      };
    }).sort((a, b) => a.daysLeft - b.daysLeft);

    const unmatchedRows = unmatched.filter((e) => e.grams >= 100).map((e) => ({
      name: e.name, demand30: e.grams, buy30: e.buyGrams, cost30: e.cost,
    })).sort((a, b) => b.cost30 - a.cost30);

    const avgDayCost = days.reduce((s, d) => s + d.costPerPerson, 0) / 30;
    const significant = rows.filter((r) => r.daily >= 50);
    const bottleneck = significant[0] || rows[0] || null;
    return {
      comensales, days, rows, unmatchedRows, demandByInvItem,
      perCapitaDay: avgDayCost,
      perCapitaMonth: avgDayCost * 30,
      monthTotal: avgDayCost * 30 * comensales,
      kcalPerPersonDay: days.reduce((s, d) => s + d.kcalPerPerson, 0) / 30,
      protPerPersonDay: days.reduce((s, d) => s + d.protPerPerson, 0) / 30,
      buyCost15: rows.reduce((s, r) => s + r.cost15, 0) + unmatchedRows.reduce((s, r) => s + r.cost30 / 2, 0),
      buyCost30: rows.reduce((s, r) => s + r.cost30, 0) + unmatchedRows.reduce((s, r) => s + r.cost30, 0),
      // compra inmediata: solo lo que falta para cubrir el CICLO de cada tier
      // (secos/congelados: mes completo; frescos: su semana) — sin sobre-stock perecedero
      buyCostCycle: rows.reduce((s, r) => s + r.costCycle, 0),
      faltantesCycle: rows.filter((r) => r.cycleState === 'faltante').length,
      mermaRisk: rows.filter((r) => r.cycleState === 'merma').length,
      supplyDays: bottleneck ? bottleneck.daysLeft : 0,
      bottleneck,
      inBodegaCount: rows.length,
      unmatchedCount: unmatchedRows.length,
    };
  }, [recetario, inventory, demographics.total]);

  // ---- Menu economico → planificador semanal ----
  // Vuelca los primeros 7 dias del plan 30 dias (recetario real, modo extra
  // economico) al planificador, creando recetas sinteticas con los gramos por
  // persona ya explotados (sub-recetas resueltas). "Rematchea" el menu semanal.
  const importEconomicMenu = useCallback(() => {
    if (!kitchenPlan30) return { ok: false, error: 'El recetario profesional no está cargado.' };
    const recById = new Map(recetario.map((r) => [r.id, r]));
    const leafIngredients = (rid, scale, seen = new Set()) => {
      const r = recById.get(rid);
      if (!r || seen.has(rid)) return [];
      const s2 = new Set(seen); s2.add(rid);
      const out = [];
      for (const ing of (r.ingredients || [])) {
        if (ing.isInternalRef) continue;
        if (/\b(agua|water|hielo|ice)\b/.test(norm(ing.name))) continue;
        const grams = (Number(ing.netRawGrams) || 0) * scale;
        if (ing.isSubRecipe && ing.subRecipeId && recById.has(ing.subRecipeId)) {
          out.push(...leafIngredients(ing.subRecipeId, grams / (recById.get(ing.subRecipeId).totals?.yieldGrams || 1000), s2));
        } else if (grams > 0) {
          out.push({ name: ing.name, grams });
        }
      }
      return out;
    };
    const newRecipes = [];
    const cells = {};
    kitchenPlan30.days.slice(0, 7).forEach((d, di) => {
      d.meals.forEach((m) => {
        if (!m.recipes.length) return;
        const id = `eco-${di}-${norm(m.meal)}`;
        const merged = new Map();
        m.recipes.forEach((r) => {
          leafIngredients(r.id, 1 / Math.max(1, r.portions || 1)).forEach((ing) => {
            const k = norm(ing.name);
            const e = merged.get(k) || { name: ing.name, grams: 0 };
            e.grams += ing.grams;
            merged.set(k, e);
          });
        });
        const ingredients = [...merged.values()]
          .map((i) => ({ name: i.name, grams: Math.round(i.grams * 10) / 10 }))
          .filter((i) => i.grams > 0);
        if (!ingredients.length) return;
        newRecipes.push({ id, name: `💰 ${m.recipes.map((r) => r.name).join(' + ')}`, ingredients, economic: true });
        cells[`${DAYS[di]}|${m.meal}`] = { recipeId: id };
      });
    });
    if (!newRecipes.length) return { ok: false, error: 'El plan económico no tiene recetas.' };
    setRecipes((prev) => [...prev.filter((r) => !r.economic), ...newRecipes]);
    setPlanner(cells);
    return { ok: true, count: newRecipes.length };
  }, [kitchenPlan30, recetario, setRecipes, setPlanner]);

  // ---- Calculadora de Duración de Abastecimiento ----
  const supplyDuration = useMemo(() => {
    const ppl = Math.max(1, demographics.total || 50);
    const MEALS_PER_DAY = 3;

    // Consumo diario estimado por persona (gramos) — basado en estándares de
    // refugio y las recetas cargadas. Una comida típica usa ~200-300g de
    // ingredientes por persona; desayuno ~100-150g.
    // Calculamos el promedio ponderado de las recetas que tenemos.
    const avgGramsPerMealByIngredient = {};
    const recipeCount = recipes.length;
    if (recipeCount > 0) {
      recipes.forEach(r => {
        r.ingredients.forEach(ing => {
          if (!avgGramsPerMealByIngredient[ing.name]) {
            avgGramsPerMealByIngredient[ing.name] = { total: 0, count: 0 };
          }
          avgGramsPerMealByIngredient[ing.name].total += ing.grams;
          avgGramsPerMealByIngredient[ing.name].count += 1;
        });
      });
    }

    // Grupos de alimentos y sus ítems en inventario
    const foodCategories = [
      'Alimentos', 'Proteínas y Lácteos', 'Hortalizas y Verduras',
      'Víveres Secos', 'Salsas', 'Bebidas', 'Agua', 'Comida preparada'
    ];
    const foodItems = inventory.filter(i => foodCategories.includes(i.category));

    // Para cada ítem alimenticio, calcular cuántos días dura
    const items = foodItems.map(item => {
      const gpu = Number(item.gramsPerUnit) || 0;
      const stock = Number(item.stock) || 0;
      const totalGrams = gpu > 0 ? stock * gpu : 0;

      // Buscar consumo promedio de este ítem en las recetas
      const recipeData = avgGramsPerMealByIngredient[item.name];
      let gramsPerPersonPerMeal = 0;
      if (recipeData) {
        gramsPerPersonPerMeal = recipeData.total / recipeData.count;
      }

      const n = norm(item.name);
      if (n.includes('carmencita') || n.includes('color') || n.includes('cubito') || n.includes('sal')) {
        if (gramsPerPersonPerMeal > 5) {
          gramsPerPersonPerMeal = gramsPerPersonPerMeal / ppl;
        }
        if (gramsPerPersonPerMeal > 2 || gramsPerPersonPerMeal === 0) {
          gramsPerPersonPerMeal = 1.5;
        }
      } else if (gramsPerPersonPerMeal === 0) {
        if (n.includes('pollo') || n.includes('carne') || n.includes('queso') || n.includes('jamon') || n.includes('mortadela')) {
          gramsPerPersonPerMeal = 80;
        } else if (item.category === 'Hortalizas y Verduras' || n.includes('yuca') || n.includes('name') || n.includes('ocumo') || n.includes('papa')) {
          gramsPerPersonPerMeal = 40;
        } else if (n.includes('lenteja') || n.includes('arroz') || (n.includes('pasta') && !n.includes('tomate')) || n.includes('harina') || n.includes('leche') || n.includes('azucar') || n.includes('cafe') || n.includes('mantequilla')) {
          gramsPerPersonPerMeal = 60;
        } else if (n.includes('salsa') || n.includes('vinagre') || n.includes('aceite') || n.includes('tomate')) {
          gramsPerPersonPerMeal = 10;
        } else if (n.includes('refresco') || n.includes('agua') || n.includes('bebida') || n.includes('konga')) {
          gramsPerPersonPerMeal = 200;
        } else {
          gramsPerPersonPerMeal = 50;
        }
      }

      // Consumo diario total = gramos/persona/comida × personas × comidas/día
      // Pero no todos los ítems se usan en TODAS las comidas. Ajustamos:
      let mealsUsedPerDay = 1;
      if (n.includes('arroz') || n.includes('harina') || (n.includes('pasta') && !n.includes('tomate'))) mealsUsedPerDay = 2;
      else if (n.includes('cafe') || n.includes('azucar') || n.includes('leche')) mealsUsedPerDay = 2;
      else if (n.includes('sal') || n.includes('aceite')) mealsUsedPerDay = 2;
      else if (n.includes('pollo') || n.includes('carne') || n.includes('queso') || n.includes('jamon') || n.includes('mortadela')) mealsUsedPerDay = 1;
      else if (item.category === 'Hortalizas y Verduras') mealsUsedPerDay = 1.5;
      else if (n.includes('salsa') || n.includes('vinagre') || n.includes('tomate')) mealsUsedPerDay = 1;
      else if (n.includes('refresco') || n.includes('konga') || n.includes('bebida')) mealsUsedPerDay = 2;
      else if (n.includes('agua')) mealsUsedPerDay = 3;
      else mealsUsedPerDay = 1.5;

      // Si el plan de 30 días del recetario real cubre este ítem, usar su demanda
      // exacta en vez de la heurística.
      const planDaily = kitchenPlan30?.demandByInvItem?.[item.name] || 0;
      const dailyConsumptionGrams = planDaily > 0 ? planDaily : gramsPerPersonPerMeal * ppl * mealsUsedPerDay;
      const days = totalGrams > 0 && dailyConsumptionGrams > 0
        ? Math.floor(totalGrams / dailyConsumptionGrams)
        : (totalGrams > 0 ? 999 : 0);

      return {
        name: item.name,
        category: item.category,
        stock,
        unit: item.unit,
        gpu,
        totalGrams,
        dailyConsumptionGrams: Math.round(dailyConsumptionGrams),
        days,
        source: planDaily > 0 ? 'recetario' : 'estimado',
        critical: days <= 3,
        warning: days > 3 && days <= 7,
      };
    }).filter(i => i.gpu > 0).sort((a, b) => a.days - b.days);

    // Agrupación por categoría
    const byCategory = {};
    items.forEach(i => {
      if (!byCategory[i.category]) byCategory[i.category] = [];
      byCategory[i.category].push(i);
    });

    const categoryDays = Object.entries(byCategory).map(([cat, catItems]) => {
      const minDays = Math.min(...catItems.map(i => i.days));
      return { category: cat, minDays, items: catItems };
    }).sort((a, b) => a.minDays - b.minDays);

    // Bottleneck global
    const bottleneck = items.length > 0 ? items[0] : null;
    const overallDays = bottleneck ? bottleneck.days : 0;

    return { items, categoryDays, bottleneck, overallDays, people: ppl, mealsPerDay: MEALS_PER_DAY };
  }, [inventory, demographics, recipes, kitchenPlan30]);

  // ---- Asistencia Psicológica ----
  const addPsyRequest = useCallback((req) => {
    setPsyRequests((prev) => [{ ...req, id: `psy${Date.now()}`, date: new Date().toISOString().slice(0, 10), status: 'Pendiente' }, ...prev]);
  }, [setPsyRequests]);
  const updatePsyRequest = useCallback((id, patch) => {
    setPsyRequests((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, [setPsyRequests]);
  const deletePsyRequest = useCallback((id) => {
    setPsyRequests((prev) => prev.filter((r) => r.id !== id));
  }, [setPsyRequests]);

  const sendEmail = useCallback(async (to, subject, html) => {
    try {
      const response = await fetch('/api/arocha/send-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: pb.authStore.token || '',
        },
        body: JSON.stringify({ to, subject, html }),
      });
      return await response.json();
    } catch (e) {
      console.error('Error sending email:', e);
      return { ok: false, error: e.message };
    }
  }, []);

  const addComplaint = useCallback((comp) => {
    setComplaints((prev) => [
      {
        ...comp,
        id: `c${Date.now()}`,
        createdAt: new Date().toISOString(),
        status: 'Pendiente',
        resolutionNotes: ''
      },
      ...prev
    ]);

    // Enviar notificación por correo de forma asíncrona (Resend)
    sendEmail(
      OWNER_EMAIL,
      `⚠️ Nueva incidencia/sugerencia: [${comp.category}]`,
      `<p>Se ha registrado una nueva incidencia en el Buzón de Atención del refugio:</p>
       <ul>
         <li><b>Categoría:</b> ${comp.category}</li>
         <li><b>Urgencia:</b> ${comp.urgency}</li>
         <li><b>Autor:</b> ${comp.authorName}</li>
       </ul>
       <p><b>Descripción:</b></p>
       <p style="padding: 10px; background: #f4f7f6; border-left: 4px solid var(--accent);">${comp.description}</p>
       <p><a href="https://arocha.vercel.app">Inicia sesión en la plataforma</a> para revisar e iniciar la gestión.</p>`
    ).catch(e => console.error("Error al enviar notificación de queja:", e));
  }, [setComplaints, sendEmail]);

  const updateComplaintStatus = useCallback((id, status, notes = '') => {
    let resolvedItem = null;
    setComplaints((prev) => {
      return prev.map((c) => {
        if (c.id === id) {
          resolvedItem = {
            ...c,
            status,
            resolutionNotes: status === 'Resuelta' ? notes : c.resolutionNotes
          };
          return resolvedItem;
        }
        return c;
      });
    });

    if (status === 'Resuelta' && resolvedItem) {
      // Enviar notificación de resolución
      sendEmail(
        OWNER_EMAIL,
        `✅ Incidencia resuelta: [${resolvedItem.category}]`,
        `<p>La incidencia en el Buzón de Atención ha sido marcada como resuelta:</p>
         <ul>
           <li><b>Autor:</b> ${resolvedItem.authorName}</li>
           <li><b>Categoría:</b> ${resolvedItem.category}</li>
         </ul>
         <p><b>Reporte original:</b></p>
         <p style="padding: 10px; background: #f4f7f6; border-left: 4px solid #ef3346;">${resolvedItem.description}</p>
         <p><b>Notas de resolución:</b></p>
         <p style="padding: 10px; background: #e6f7f0; border-left: 4px solid #15926b;">${notes}</p>`
      ).catch(e => console.error("Error al enviar notificación de resolución:", e));
    }
  }, [setComplaints, sendEmail]);

  const deleteComplaint = useCallback((id) => {
    setComplaints((prev) => prev.filter((c) => c.id !== id));
  }, [setComplaints]);

  // ---- Vencimientos ----
  const expiringItems = useMemo(() => {
    const today = new Date();
    const limit = new Date(today.getTime() + 15 * 24 * 3600 * 1000);
    return inventory
      .filter((i) => i.expiryDate)
      .map((i) => ({ ...i, expiry: new Date(`${i.expiryDate}T12:00:00`) }))
      .filter((i) => !Number.isNaN(i.expiry.getTime()) && i.expiry <= limit)
      .sort((a, b) => a.expiry - b.expiry)
      .map((i) => ({ ...i, expired: i.expiry < today, daysLeft: Math.ceil((i.expiry - today) / (24 * 3600 * 1000)) }));
  }, [inventory]);

  // ---- Habitabilidad ----
  const updateHabitability = useCallback((patch) => {
    setHabitability((prev) => ({ ...prev, ...patch }));
  }, [setHabitability]);
  const updateBathroom = useCallback((id, patch) => {
    setHabitability((prev) => ({
      ...prev,
      bathrooms: (prev.bathrooms || []).map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  }, [setHabitability]);

  const addRecipe = useCallback((newRecipe) => {
    setRecipes((prev) => [...prev, { ...newRecipe, id: `rec-${Date.now()}` }]);
  }, [setRecipes]);

  const addBathroom = useCallback((name) => {
    setHabitability((prev) => ({
      ...prev,
      bathrooms: [...(prev.bathrooms || []), { id: `bath-${Date.now()}`, name, status: 'Operativo', note: '' }],
    }));
  }, [setHabitability]);

  const deleteBathroom = useCallback((id) => {
    setHabitability((prev) => ({
      ...prev,
      bathrooms: (prev.bathrooms || []).filter((b) => b.id !== id),
    }));
  }, [setHabitability]);
  const gasDaysLeft = useMemo(() => {
    const ppl = Math.max(1, demographics.presentCount);
    return Math.floor((Number(habitability.gasFull) || 0) * (Number(habitability.gasDaysPerTank) || 5) * 30 / ppl);
  }, [habitability, demographics.presentCount]);
  // Notifica una sola vez cuando el gas CRUZA por debajo de 3 dias (sin spam)
  const gasWarnedRef = useRef(false);
  useEffect(() => {
    if (gasDaysLeft <= 3 && !gasWarnedRef.current) {
      gasWarnedRef.current = true;
      triggerLocalNotification(
        '⚠️ Alerta de gas',
        `Quedan menos de 3 días de gas de cocina en el refugio (${gasDaysLeft} día(s) restantes).`,
      );
    } else if (gasDaysLeft > 3) {
      gasWarnedRef.current = false;
    }
  }, [gasDaysLeft, triggerLocalNotification]);

  // ---- Bitacora de novedades ----
  const addLogEntry = useCallback((text, severity = 'Info') => {
    setLogbook((prev) => [{
      id: `lg${Date.now()}`, orgId: ORG.id, text: text.trim(), severity,
      userEmail: user?.displayName || user?.email || 'desconocido', timestamp: nowLabel(),
    }, ...prev].slice(0, 400));
  }, [setLogbook, user]);

  // ---- Guardias ----
  const assignShift = useCallback((day, type, personId) => {
    setShifts((prev) => {
      const found = prev.find((s) => s.day === day && s.type === type);
      if (found) {
        if (found.peopleIds.includes(personId)) return prev;
        return prev.map((s) => (s.id === found.id ? { ...s, peopleIds: [...s.peopleIds, personId] } : s));
      }
      return [...prev, { id: `sh${Date.now()}`, orgId: ORG.id, day, type, peopleIds: [personId], notes: '' }];
    });
  }, [setShifts]);
  const removeFromShift = useCallback((day, type, personId) => {
    setShifts((prev) => prev
      .map((s) => (s.day === day && s.type === type ? { ...s, peopleIds: s.peopleIds.filter((p) => p !== personId) } : s))
      .filter((s) => s.peopleIds.length > 0));
  }, [setShifts]);

  // ---- Prestamos de activos ----
  const loanAsset = useCallback((assetId, personId) => {
    setAssets((prev) => prev.map((a) => (
      a.id === assetId ? { ...a, status: 'Prestado', borrowedBy: personId, borrowedAt: nowLabel() } : a
    )));
  }, [setAssets]);
  const returnAsset = useCallback((assetId) => {
    setAssets((prev) => prev.map((a) => (
      a.id === assetId ? { ...a, status: 'Disponible', borrowedBy: null, borrowedAt: null } : a
    )));
  }, [setAssets]);
  const addAsset = useCallback((name) => {
    setAssets((prev) => [{ id: `as${Date.now()}`, orgId: ORG.id, name, status: 'Disponible', borrowedBy: null, borrowedAt: null }, ...prev]);
  }, [setAssets]);

  // ---- Pases de salida de menores ----
  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setClockTick((v) => v + 1), 60000);
    return () => clearInterval(t);
  }, []);
  const addExitPass = useCallback(({ childId, authorizedAdult, destination, expectedReturnTime }) => {
    setExitPasses((prev) => [{
      id: `xp${Date.now()}`, orgId: ORG.id, childId, authorizedAdult, destination,
      outTime: nowLabel(), outDate: todayKey(), expectedReturnTime, returnedAt: null, status: 'Fuera',
      by: user?.displayName || user?.email || '',
    }, ...prev]);
  }, [setExitPasses, user]);
  const confirmReturn = useCallback((passId) => {
    setExitPasses((prev) => prev.map((p) => (p.id === passId ? { ...p, status: 'Retornado', returnedAt: nowLabel() } : p)));
  }, [setExitPasses]);
  const overduePasses = useMemo(() => {
    void clockTick;
    const now = new Date();
    return exitPasses.filter((p) => {
      if (p.status !== 'Fuera' || !p.expectedReturnTime) return false;
      const exp = new Date(`${p.outDate || todayKey()}T${p.expectedReturnTime}`);
      return !Number.isNaN(exp.getTime()) && now > exp;
    });
  }, [exitPasses, clockTick]);

  const lastOverdueCount = useRef(0);
  useEffect(() => {
    const count = overduePasses.length;
    if (count > lastOverdueCount.current) {
      const recent = overduePasses[overduePasses.length - 1];
      const child = people.find((p) => p.id === recent.childId);
      if (child) {
        triggerLocalNotification(
          '⚠️ Alerta de Seguridad',
          `El menor ${child.name} no ha regresado a tiempo (llegada esperada: ${recent.expectedReturnTime}).`
        );
      }
    }
    lastOverdueCount.current = count;
  }, [overduePasses, people, triggerLocalNotification]);

  // ---- Notificaciones Fase 1 (catalogo de PROPUESTA_NOTIFICACIONES_PUSH) ----
  // P0 inmediatas: se disparan al detectar la transicion con la app abierta.
  // La primera pasada solo inicializa (evita una tormenta de avisos al abrir).
  const notifSeen = useRef({ crisis: 0, medsOut: 0, emergencyId: null, init: false });
  useEffect(() => {
    const s = notifSeen.current;
    const crisis = psyRequests.filter((r) => r.status === 'Pendiente' && r.urgency === 'Crisis Aguda').length;
    const medsOut = demographics.medicalAlerts.filter((p) => {
      const st = medicineStatusFor(p);
      return st && (!st.found || st.stock <= 0);
    }).length;
    const lastEmergency = logbook.find((e) => e.severity === 'Emergencia') || null;
    if (s.init) {
      if (crisis > s.crisis) {
        triggerLocalNotification('🧠 Crisis aguda registrada', `Hay ${crisis} solicitud(es) de contención inmediata pendiente(s) en Apoyo Emocional.`);
      }
      if (medsOut > s.medsOut) {
        triggerLocalNotification('🚱 Medicina crítica agotada', `${medsOut} persona(s) medicada(s) sin stock en almacén. Genera el requerimiento ya.`);
      }
      if (lastEmergency && lastEmergency.id !== s.emergencyId) {
        triggerLocalNotification('📟 Emergencia en bitácora', (lastEmergency.text || 'Revisa la bitácora del refugio.').slice(0, 140));
      }
    }
    s.crisis = crisis; s.medsOut = medsOut; s.emergencyId = lastEmergency ? lastEmergency.id : null; s.init = true;
  }, [psyRequests, logbook, demographics.medicalAlerts, medicineStatusFor, triggerLocalNotification]);

  // Recordatorias programadas (solo APK nativo): tomas de medicina 10:00/16:00,
  // despacho de frescos criticos martes/viernes 6:30 (ciclo de perecibilidad) y
  // repaso de guardias 19:00. Ids 9001-9005 reservados; se reprograman al abrir.
  const notifHasMeds = demographics.medicalAlerts.length > 0;
  const notifHasShifts = shifts.length > 0;
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    (async () => {
      try {
        const RESERVED = [9001, 9002, 9003, 9004, 9005];
        const pending = await LocalNotifications.getPending();
        const toCancel = (pending.notifications || []).filter((n) => RESERVED.includes(Number(n.id)));
        if (toCancel.length) await LocalNotifications.cancel({ notifications: toCancel });
        const notifications = [];
        if (notifHasMeds) {
          notifications.push(
            { id: 9001, title: '💊 Tomas de medicina (mañana)', body: 'Registra las tomas de la mañana de las personas medicadas (anti doble dosis).', schedule: { on: { hour: 10, minute: 0 }, repeats: true } },
            { id: 9002, title: '💊 Tomas de medicina (tarde)', body: 'Registra las tomas de la tarde antes del cierre del día.', schedule: { on: { hour: 16, minute: 0 }, repeats: true } },
          );
        }
        notifications.push(
          // Capacitor: weekday 1=domingo ... 7=sabado → martes=3, viernes=6
          { id: 9003, title: '🥬 Despacho de frescos', body: 'Hoy toca reposición de frescos críticos (hojas, yuca). Revisa el Plan de Despachos.', schedule: { on: { weekday: 3, hour: 6, minute: 30 }, repeats: true } },
          { id: 9004, title: '🥬 Despacho de frescos', body: 'Hoy toca reposición de frescos críticos (hojas, yuca). Revisa el Plan de Despachos.', schedule: { on: { weekday: 6, hour: 6, minute: 30 }, repeats: true } },
        );
        if (notifHasShifts) {
          notifications.push({ id: 9005, title: '📋 Guardias de mañana', body: 'Revisa las guardias asignadas para mañana y avisa a los responsables.', schedule: { on: { hour: 19, minute: 0 }, repeats: true } });
        }
        if (notifications.length) await LocalNotifications.schedule({ notifications });
      } catch (err) {
        console.warn('No se pudieron programar las recordatorias locales:', err);
      }
    })();
  }, [notifHasMeds, notifHasShifts]);

  // ---- Asistencia recreativa (seguridad infantil) ----
  const markAttendance = useCallback((activityId, personId, phase) => {
    setActivities((prev) => prev.map((a) => {
      if (a.id !== activityId) return a;
      const att = { ...(a.attendance || {}) };
      const cur = att[personId] || { in: null, out: null };
      att[personId] = phase === 'in' ? { ...cur, in: timeLabel() } : { ...cur, out: timeLabel() };
      return { ...a, attendance: att };
    }));
  }, [setActivities]);
  const pendingExitAlerts = useMemo(() => {
    const alerts = [];
    activities.forEach((a) => {
      Object.entries(a.attendance || {}).forEach(([pid, rec]) => {
        if (rec.in && !rec.out) {
          const person = people.find((p) => p.id === pid);
          if (person) alerts.push({ activity: a.title, person: person.name, in: rec.in });
        }
      });
    });
    return alerts;
  }, [activities, people]);

  // ---- Actividades ----
  const addActivity = useCallback((a) => {
    setActivities((prev) => [{ ...a, id: `a${Date.now()}`, orgId: ORG.id, attendance: {} }, ...prev]);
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

  // ---- Kits de entrega familiar ----
  // ---- Kits de entrega familiar / Entregas ----
  const registerKit = useCallback(({ personId, description, items }) => {
    if (Array.isArray(items) && items.length > 0) {
      setInventory((prevInv) => {
        return prevInv.map((invItem) => {
          const matched = items.find((itm) => itm.itemId === invItem.id);
          if (matched) {
            return {
              ...invItem,
              stock: Math.max(0, Number(invItem.stock) - Number(matched.qty))
            };
          }
          return invItem;
        });
      });

      setMovements((prevMovements) => {
        const newMoves = items.map((itm) => {
          const matchedItem = inventory.find((i) => i.id === itm.itemId) || { name: itm.name };
          return {
            id: `m${Date.now()}-${itm.itemId}`,
            orgId: ORG.id,
            itemId: itm.itemId,
            itemName: matchedItem.name,
            type: 'Salida',
            qty: Number(itm.qty) || 0,
            concept: `Entrega a damnificado`,
            by: user?.displayName || user?.email || 'coordinador',
            date: nowLabel(),
          };
        });
        return [...newMoves, ...prevMovements];
      });
    }

    setKits((prev) => [{
      id: `k${Date.now()}`,
      orgId: ORG.id,
      personId,
      description: description || (items || []).map((i) => `${i.name} x${i.qty}`).join(', '),
      items: items || [],
      date: nowLabel(),
      by: user?.displayName || user?.email || '',
    }, ...prev]);
  }, [setKits, setInventory, setMovements, inventory, user]);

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
      '🧑‍🤝‍🧑 *CENSO:*',
      `- Total: ${D.total} (${D.presentCount} presentes hoy, ${D.kids} niños, ${D.medicalAlerts.length} alertas médicas).`,
      '',
      '💰 *BILLETERA:*',
      `- Saldo: $${fmt(wallet.usd)} USD / Bs. ${fmt(wallet.bs)}`,
      rates?.rate ? `- Tasa BCV: Bs. ${fmt(rates.rate)} (${rates.date})` : null,
      `- Déficit para metas: ${treasury.donationGap > 0 ? `$${fmt(treasury.donationGap)} pendiente` : 'cubierto ✅'}`,
      '',
      '🏠 *HABITABILIDAD:*',
      `- Tanque de agua: ${habitability.waterTankPct}% · Gas: ${habitability.gasFull} bombona(s) llena(s) (~${gasDaysLeft} días)`,
      `- Baños dañados: ${(habitability.bathrooms || []).filter((b) => b.status !== 'Operativo').map((b) => b.name).join(', ') || 'ninguno ✅'}`,
      '',
      '🚨 *STOCK CRÍTICO:*',
      ...(low.length ? low.slice(0, 10).map((i) => `- ${i.name}: ${i.stock}/${i.goal} ${i.unit}`) : ['- Sin alertas ✅']),
      '',
      '💊 *MEDICINAS FALTANTES:*',
      ...(missingMeds.length ? missingMeds.map(({ p }) => `- ${p.medication} (${p.name})`) : ['- Cobertura completa ✅']),
      '',
      '🍽️ *MENÚ SEMANAL:*',
      `- Comidas planificadas: ${Object.keys(planner).length} / ${DAYS.length * MEALS.length}${plannerLocked ? ' (menú aprobado 🔒)' : ''}.`,
    ].filter((l) => l !== null);
    return lines.join('\n');
  }, [demographics, inventoryWithPrices, wallet, treasury, planner, plannerLocked, rates, medicineStatusFor, habitability, gasDaysLeft]);

  // ---- Stats ----
  const stats = useMemo(() => {
    const totalPsy = (psyRequests || []).length;
    const psyPending = (psyRequests || []).filter(r => r.status === 'Pendiente' || r.status === 'En proceso').length;
    const psyCompleted = (psyRequests || []).filter(r => r.status === 'Atendido').length;
    const psyResolutionRate = totalPsy > 0 ? (psyCompleted / totalPsy) * 100 : 100;
    
    // Casos con urgencia = "Crisis Aguda" y no completados (es decir, crisis activas hoy)
    const psyActiveCrisis = (psyRequests || []).filter(r => r.urgency === 'Crisis Aguda' && r.status !== 'Atendido').length;
    
    // Casos con urgencia = "Crisis Aguda" en total / total general (Incidencia Aguda)
    const totalAcute = (psyRequests || []).filter(r => r.urgency === 'Crisis Aguda').length;
    const psyAcutePct = totalPsy > 0 ? (totalAcute / totalPsy) * 100 : 0;

    return {
      walletUsd: wallet.usd,
      walletBs: wallet.bs,
      people: demographics.total,
      present: demographics.presentCount,
      medicalAlerts: demographics.medicalAlerts.length,
      criticalPending: requirements.filter((r) => r.urgency === 'Crítico' && r.status !== 'Adquirido').length,
      stockItems: inventoryWithPrices.reduce((s, i) => s + Number(i.stock || 0), 0),
      lowStock: inventoryWithPrices.filter((i) => Number(i.stock) < Number(i.goal) * 0.25).length,
      plannedMeals: Object.keys(planner).length,
      totalSlots: DAYS.length * MEALS.length,
      activities: activities.length,
      donationGap: treasury.donationGap,
      expiring: expiringItems.length,
      overduePasses: overduePasses.length,
      gasDaysLeft,
      psyPending,
      psyResolutionRate,
      psyActiveCrisis,
      psyAcutePct
    };
  }, [wallet, demographics, requirements, inventoryWithPrices, planner, activities, treasury, expiringItems, overduePasses, gasDaysLeft, psyRequests]);

  const value = {
    org: ORG,
    user, role, can, canWallet, canDelete, canEditInventory, canMoveInventory, canManageRoles, plannerEditable,
    connected, online, syncState, syncMessage, clearSyncMessage,
    authLoading: false,
    loginPassword: doLoginPassword, register: doRegister, loginGoogle: doLoginGoogle, loginDemo, logout,
    rolesList, refreshRoles, assignRole, revokeRole,
    view, navigate,
    rates, setManualExchangeRate,
    transactions, wallet, treasury, addTransaction, deleteTransaction,
    inventory: inventoryWithPrices, addInventoryItem, updateInventoryItem, deleteInventoryItem,
    movements, applyMovement,
    requirements, addRequirement, updateRequirement, deleteRequirement, findDuplicateRequirement,
    planner, setMeal, verifyWeeklySupply, createRequirementsFromReport, plannerLocked, togglePlannerLock,
    recipes, addRecipe,
    people, demographics, addPerson, addPeopleBulk, updatePerson, deletePerson,
    medicineStatusFor, requireMedicine, medDoseToday, registerMedDose, medsLog,
    hygieneDemand, addHygieneDeficitToRequirements, supplyDuration, recetario, ingredientCatalog, kitchenPlan30,
    sectionsConfig, canSeeSection,
    importEconomicMenu,
    expiringItems, buildWhatsAppReport,
    habitability, updateHabitability, updateBathroom, addBathroom, deleteBathroom, gasDaysLeft,
    logbook, addLogEntry,
    shifts, assignShift, removeFromShift,
    assets, loanAsset, returnAsset, addAsset,
    exitPasses, addExitPass, confirmReturn, overduePasses,
    activities, addActivity, updateActivity, deleteActivity, consumeActivityMaterials, markAttendance, pendingExitAlerts,
    kits, registerKit,
    psyRequests, addPsyRequest, updatePsyRequest, deletePsyRequest,
    complaints, addComplaint, updateComplaintStatus, deleteComplaint, sendEmail,
    stats,
  };

  return <ArochaContext.Provider value={value}>{children}</ArochaContext.Provider>;
}

export function useArocha() {
  const ctx = useContext(ArochaContext);
  if (!ctx) throw new Error('useArocha must be used within ArochaProvider');
  return ctx;
}
