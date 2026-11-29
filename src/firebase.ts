import { getApps, initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, browserSessionPersistence, browserPopupRedirectResolver } from 'firebase/auth';
import {isIndependentSession,INDEPENDENT_APP_NAME} from './sessionMode';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

/**
 * Firebase Web SDK configuration is a public client identifier, NOT an admin credential.
 * Authorization is exclusively enforced with Firebase Auth and deployed security rules.
 * Do not place any service account keys in this repository or VITE_* variables.
 */
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBVj_hH6ULUggOG_wZ05_ahcrLomME4v-U',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'seguros-d1a86.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'seguros-d1a86',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'seguros-d1a86.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '373683427082',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:373683427082:web:226964cb45b2aafcfeccf3',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-XZYW8JEBZD',
};

// A separate app name isolates credentials from default local persistence.
// Auth, Firestore and Storage retain the same project and authenticated identity.
export const independentSession=typeof window!=='undefined'&&isIndependentSession(window.location.search);
const appName=independentSession?INDEPENDENT_APP_NAME:'[DEFAULT]';
const existingApp=getApps().find(app=>app.name===appName);
export const firebaseApp=existingApp||(independentSession?initializeApp(firebaseConfig,appName):initializeApp(firebaseConfig));
export const auth=independentSession&&!existingApp
 ? initializeAuth(firebaseApp,{persistence:browserSessionPersistence,popupRedirectResolver:browserPopupRedirectResolver})
 : getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
export const storage = getStorage(firebaseApp);
export const companyId = 'main' as const;

/** Initial business owners. Firebase rules must independently enforce this allowlist. */
export const initialAdminEmails = ['norvingarcia220@gmail.com', 'amyblandon171@gmail.com'] as const;
export function isInitialAdmin(email: string | null | undefined): boolean {
  return !!email && initialAdminEmails.some(adminEmail => adminEmail === email.trim().toLowerCase());
}

/** Evaluación de propietarios desde el token firmado de Firebase Auth.
 * Coincide con request.auth.token.email y email_verified de las reglas Firestore.
 * Nunca concede privilegios a direcciones no verificadas ni a aliases parecidos.
 */
export function isVerifiedInitialAdminToken(claims: Record<string, unknown>): boolean {
  return claims.email_verified === true &&
    typeof claims.email === 'string' && isInitialAdmin(claims.email);
}
