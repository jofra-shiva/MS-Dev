import * as admin from 'firebase-admin';

let initError: unknown = null;

// Protect against multiple initializations in Next.js development environment
if (!admin.apps.length) {
  try {
    // If the user has provided a base64 encoded service account JSON string
    if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
      const serviceAccount = JSON.parse(
        Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_KEY, 'base64').toString()
      );

      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
      });
    } else {
      console.warn(
        'FIREBASE_SERVICE_ACCOUNT_KEY is missing. Admin SDK operations will fail if they require authentication.'
      );
      admin.initializeApp();
    }
  } catch (error) {
    initError = error;
    console.error('Firebase admin initialization error', error);
  }
}

const isAdminConfigured = Boolean(
  admin.apps.length > 0 &&
    (process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_APPLICATION_CREDENTIALS)
);

const adminDb = admin.apps.length ? admin.firestore() : (null as unknown as admin.firestore.Firestore);
const adminAuth = admin.apps.length ? admin.auth() : (null as unknown as admin.auth.Auth);

export { adminDb, adminAuth, admin, isAdminConfigured, initError };
