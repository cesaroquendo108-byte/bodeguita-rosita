import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as fbSignOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, query, where, getDocs, doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';

/**
 * CONFIGURACION DE FIREBASE
 * Define las variables VITE_FIREBASE_* en .env / Vercel, o pega los valores.
 * Mientras la config este vacia, la app funciona en MODO DEMO.
 */
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const firebaseReady = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain);

let auth = null;
let provider = null;
let db = null;

if (firebaseReady) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  provider = new GoogleAuthProvider();
  db = getFirestore(app);
}

export function watchAuth(callback) {
  if (!firebaseReady) return () => {};
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle() {
  if (!firebaseReady) throw new Error('Firebase no esta configurado');
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutGoogle() {
  if (!firebaseReady) return;
  await fbSignOut(auth);
}

/**
 * Lee el rol real del usuario desde la coleccion /admins de Firestore.
 * Busca primero un doc con id = email; si no, un doc con campo email.
 * Doc esperado: { email: "...", role: "owner" | "editor" }.
 * Devuelve "owner" | "editor" | null (null = no es admin -> guest).
 */
export async function fetchAdminRole(email) {
  if (!firebaseReady || !db || !email) return null;
  const e = email.toLowerCase();
  try {
    const byId = await getDoc(doc(db, 'admins', e));
    if (byId.exists()) {
      const role = (byId.data().role || 'editor').toLowerCase();
      return role === 'owner' ? 'owner' : 'editor';
    }
    const q = query(collection(db, 'admins'), where('email', '==', e));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const role = (snap.docs[0].data().role || 'editor').toLowerCase();
      return role === 'owner' ? 'owner' : 'editor';
    }
  } catch (err) {
    console.warn('No se pudo leer /admins:', err);
  }
  return null;
}

export async function getAdminsList() {
  if (!firebaseReady || !db) return [];
  try {
    const snap = await getDocs(collection(db, 'admins'));
    return snap.docs.map(doc => ({ email: doc.id, ...doc.data() }));
  } catch (err) {
    console.warn('No se pudo listar admins:', err);
    return [];
  }
}

export async function setAdminRoleInFirestore(email, role) {
  if (!firebaseReady || !db || !email) return;
  const e = email.toLowerCase().trim();
  try {
    await setDoc(doc(db, 'admins', e), { email: e, role: role });
  } catch (err) {
    console.error('Error guardando rol en Firestore:', err);
    throw err;
  }
}

export async function removeAdminFromFirestore(email) {
  if (!firebaseReady || !db || !email) return;
  const e = email.toLowerCase().trim();
  try {
    await deleteDoc(doc(db, 'admins', e));
  } catch (err) {
    console.error('Error eliminando rol en Firestore:', err);
    throw err;
  }
}
