import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as fbSignOut, onAuthStateChanged } from 'firebase/auth';

/**
 * CONFIGURACION DE FIREBASE
 * Pega aqui los valores de tu proyecto (Consola Firebase -> Project settings ->
 * General -> Your apps -> SDK setup and configuration) o define las variables
 * VITE_FIREBASE_* en un archivo .env / en Vercel.
 *
 * Mientras la config este vacia, la app funciona en MODO DEMO (login local
 * sin Google) para no bloquear el uso.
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

if (firebaseReady) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  provider = new GoogleAuthProvider();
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
