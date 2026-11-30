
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
const isLocalhost =
  typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);

function initAppCheck(): AppCheck | null {
  if (typeof window === 'undefined') return null;
  const debugGlobal = self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string };

  if (import.meta.env.DEV && isLocalhost) {
    // Debug provider: local development only.
    debugGlobal.FIREBASE_APPCHECK_DEBUG_TOKEN = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
  } else {
    // Never allow debug mode on a real domain, whatever sets it.
    delete debugGlobal.FIREBASE_APPCHECK_DEBUG_TOKEN;
  }

  const siteKey = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
  if (!siteKey && !isLocalhost) {
    console.error('App Check initialization failed: VITE_RECAPTCHA_ENTERPRISE_SITE_KEY is missing.');
    return null;
  }

  return initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider(siteKey || 'debug-placeholder'),
    isTokenAutoRefreshEnabled: true,
  });
}

export const appCheck = initAppCheck();

// Request a first token at startup so any App Check failure is visible immediately.
if (appCheck) {
  getToken(appCheck).catch((error) => {
    console.warn('App Check token request failed:', error);
  });
}