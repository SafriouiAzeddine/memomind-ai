
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  getToken,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';

/**
 * Single Firebase initialization point.
 */
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseApp: FirebaseApp = initializeApp(firebaseConfig);

/**
 * Initialize App Check exactly once.
 */
function initAppCheck(): AppCheck | null {
  const isDevelopment = import.meta.env.DEV;

  // Debug provider is only for local development.
  if (isDevelopment) {
    (
      self as unknown as {
        FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
      }
    ).FIREBASE_APPCHECK_DEBUG_TOKEN =
      import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
  }

  const siteKey = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;

  if (!siteKey && !isDevelopment) {
    console.error(
      'App Check initialization failed: VITE_RECAPTCHA_ENTERPRISE_SITE_KEY is missing.'
    );
    return null;
  }

  return initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider(
      siteKey || 'debug-placeholder'
    ),
    isTokenAutoRefreshEnabled: true,
  });
}

// Initialize once.
export const appCheck = initAppCheck();

// Force the first token request only in development,
// so that the debug token can be registered in Firebase Console.
// Request a first token at startup (dev AND production) so any App Check
// failure shows up immediately in the console and in the Network tab.
if (appCheck) {
  getToken(appCheck).catch((error) => {
    console.warn('App Check token request failed:', error);
  });
}
