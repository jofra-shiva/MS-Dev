import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  linkWithPopup,
  linkWithRedirect,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  onIdTokenChanged,
  User,
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from './config';

const assertFirebaseConfigured = () => {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error(
      'Firebase is not configured. Add NEXT_PUBLIC_FIREBASE_* values to web/.env.local and restart the dev server.'
    );
  }
};

// ─────────────────────────────────────────────
// Create or update user document in Firestore
// ─────────────────────────────────────────────
export const upsertUserDocument = async (user: User) => {
  const userRef = doc(db, 'users', user.uid);
  const userSnap = await getDoc(userRef);

  if (!userSnap.exists()) {
    await setDoc(userRef, {
      uid: user.uid,
      email: user.email,
      emailVerified: Boolean(user.emailVerified),
      displayName: user.displayName || user.email?.split('@')[0],
      photoURL: user.photoURL || '',
      projectIds: [],
      organisationIds: [],
      fcmTokens: [],
      preferences: { theme: 'dark', notifications: true },
      createdAt: serverTimestamp(),
      lastActive: serverTimestamp(),
    });
  } else {
    await setDoc(
      userRef,
      {
        email: user.email,
        emailVerified: Boolean(user.emailVerified),
        displayName: user.displayName || userSnap.data()?.displayName || user.email?.split('@')[0],
        photoURL: user.photoURL || userSnap.data()?.photoURL || '',
        lastActive: serverTimestamp(),
      },
      { merge: true }
    );
  }
};

function isSameOriginAuthDomain(): boolean {
  if (typeof window === 'undefined') return false;
  const authDomain = (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '').toLowerCase();
  return Boolean(authDomain && authDomain === window.location.host.toLowerCase());
}

// ─────────────────────────────────────────────
// Google Sign-In
// Uses same-origin redirect fallback only when authDomain matches this host
// (avoiding Chrome/Safari cross-origin third-party storage login loops).
// ─────────────────────────────────────────────
export const signInWithGoogle = async (): Promise<User | null> => {
  assertFirebaseConfigured();
  try {
    const result = await signInWithPopup(auth, googleProvider);
    await upsertUserDocument(result.user);
    return result.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : '';
    const isPopupBlocked =
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      msg.includes('auth/popup-blocked');

    if (isPopupBlocked && isSameOriginAuthDomain()) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
};

export const completeGoogleRedirect = async (): Promise<User | null> => {
  if (!isFirebaseConfigured || !auth || !db) return null;
  const result = await getRedirectResult(auth);
  if (result?.user) {
    await upsertUserDocument(result.user);
    return result.user;
  }
  return null;
};

// ─────────────────────────────────────────────
// Email / Password Auth
// ─────────────────────────────────────────────
export const signInWithEmail = async (email: string, password: string) => {
  assertFirebaseConfigured();
  const result = await signInWithEmailAndPassword(auth, email, password);
  await upsertUserDocument(result.user);
  return result.user;
};

export const registerWithEmail = async (
  email: string,
  password: string,
  displayName: string
) => {
  assertFirebaseConfigured();
  const result = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(result.user, { displayName });
  await upsertUserDocument(result.user);
  return result.user;
};

export const sendVerificationFallback = async (user: User, continueUrl?: string) => {
  assertFirebaseConfigured();
  if (continueUrl) {
    await sendEmailVerification(user, { url: continueUrl, handleCodeInApp: false });
  } else {
    await sendEmailVerification(user);
  }
};

export const sendPasswordReset = async (email: string) => {
  assertFirebaseConfigured();
  await sendPasswordResetEmail(auth, email.trim());
};

export const reloadAndRefreshUser = async (user: User): Promise<boolean> => {
  await user.reload();
  const freshToken = await user.getIdToken(true);
  if (typeof window !== 'undefined' && freshToken) {
    try {
      document.cookie = `firebaseToken=${freshToken}; path=/; max-age=3600; SameSite=Lax`;
      document.cookie = `msdev_auth=1; path=/; max-age=2592000; SameSite=Lax`;
    } catch {
      // Cookies unavailable
    }
  }
  return Boolean(user.emailVerified);
};

export const setUserAccountType = async (
  uid: string,
  accountType: 'individual' | 'organisation',
  pendingOrgName?: string
) => {
  assertFirebaseConfigured();
  const payload: Record<string, unknown> = {
    accountType,
    lastActive: serverTimestamp(),
  };
  if (pendingOrgName && pendingOrgName.trim()) {
    payload.pendingOrgName = pendingOrgName.trim();
  }
  await setDoc(doc(db, 'users', uid), payload, { merge: true });
};

/**
 * Links or reads the user's Google provider profile photo and persists it
 * to both Firebase Auth (`photoURL`) and Firestore (`users/{uid}.photoURL`).
 */
export const syncGoogleProfilePhoto = async (user: User): Promise<string | null> => {
  assertFirebaseConfigured();
  let googlePhoto = user.providerData.find((p) => p.providerId === 'google.com')?.photoURL || null;

  if (!googlePhoto) {
    try {
      const linked = await linkWithPopup(user, googleProvider);
      googlePhoto =
        linked.user.providerData.find((p) => p.providerId === 'google.com')?.photoURL ||
        linked.user.photoURL ||
        null;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment') &&
        isSameOriginAuthDomain()
      ) {
        await linkWithRedirect(user, googleProvider);
        return null;
      }
      throw err;
    }
  }

  if (googlePhoto) {
    await updateProfile(user, { photoURL: googlePhoto });
    await setDoc(
      doc(db, 'users', user.uid),
      { photoURL: googlePhoto, lastActive: serverTimestamp() },
      { merge: true }
    );
    await user.reload();
  }

  return googlePhoto;
};

export const ACTIVE_ORG_STORAGE_KEY = 'msdev_active_org_id';

export const clearClientSessionArtifacts = () => {
  if (typeof window === 'undefined') return;
  try {
    document.cookie = 'firebaseToken=; path=/; max-age=0; SameSite=Lax';
    document.cookie = 'msdev_auth=; path=/; max-age=0; SameSite=Lax';
    document.cookie = '__session=; path=/; max-age=0; SameSite=Lax';
  } catch {
    // Cookies unavailable
  }
  try {
    localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
  } catch {
    // localStorage unavailable
  }
};

// ─────────────────────────────────────────────
// Sign Out (explicit user action only)
// ─────────────────────────────────────────────
export const signOutUser = async () => {
  clearClientSessionArtifacts();
  if (auth) {
    await signOut(auth);
  }
};

// ─────────────────────────────────────────────
// Auth state observers
// ─────────────────────────────────────────────
export const onAuthChange = (callback: (user: User | null) => void) => {
  if (!isFirebaseConfigured || !auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
};

export const onIdTokenChange = (callback: (user: User | null) => void) => {
  if (!isFirebaseConfigured || !auth) {
    callback(null);
    return () => {};
  }
  return onIdTokenChanged(auth, callback);
};
