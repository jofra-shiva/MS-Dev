import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, Auth, GoogleAuthProvider, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getMessaging, isSupported } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

// Prevent duplicate app initialization in Next.js dev mode, and avoid crashing
// public routes when local Firebase environment variables are not configured.
const app: FirebaseApp | null = isFirebaseConfigured
  ? getApps().length === 0
    ? initializeApp(firebaseConfig)
    : getApps()[0]
  : null;

export const auth: Auth = (app ? getAuth(app) : null) as unknown as Auth;
export const db: Firestore = (app ? getFirestore(app) : null) as unknown as Firestore;
export const googleProvider = new GoogleAuthProvider();

// Ensure Firebase Auth persists sessions across page refreshes and browser restarts.
if (typeof window !== 'undefined' && auth) {
  setPersistence(auth, browserLocalPersistence).catch(() => {
    // Browser storage may be restricted (e.g., private mode)
  });
}

// Storage is only available on Firebase Blaze (paid) plan.
// On the free Spark plan, storage is null — file upload features are disabled.
export const getStorageInstance = async () => {
  if (!app || !process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET) return null;
  try {
    const { getStorage } = await import('firebase/storage');
    return getStorage(app);
  } catch {
    return null;
  }
};

googleProvider.setCustomParameters({ prompt: 'select_account' });

// FCM — only in browser, only on Blaze plan
export const getMessagingInstance = async () => {
  if (app && typeof window !== 'undefined' && (await isSupported())) {
    try {
      return getMessaging(app);
    } catch {
      return null;
    }
  }
  return null;
};

export default app;

