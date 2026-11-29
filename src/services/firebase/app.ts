import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, getToken, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check';

/**
 * Single Firebase initialization point. Do not call initializeApp anywhere else.
 * All values come from Vite env vars (see .env.example). They are public client
 * config, not secrets. Real protection comes from App Check + Security Rules.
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
 * App Check must be initialized BEFORE the first Firebase AI Logic call.
 * Firebase enforces App Check for AI Logic on all projects (since 2026-11-02),
 * so cloud inference fails without it.
 * Dev: debug provider (register the printed token in the console, never commit it).
 */
function initAppCheck(): AppCheck | null {
  if (import.meta.env.DEV) {
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
  }
  const siteKey = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
  if (!siteKey && !import.meta.env.DEV) {
    console.warn('App Check: VITE_RECAPTCHA_ENTERPRISE_SITE_KEY is missing; AI Logic requests will be rejected.');
    return null;
  }
  return initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider(siteKey ?? 'debug-placeholder'),
    isTokenAutoRefreshEnabled: true,
  });
}

export const appCheck = initAppCheck();

// Dev only: force a first token request so the debug token is printed in the console.
if (import.meta.env.DEV && appCheck) {
  getToken(appCheck).catch(() => {
    /* expected until the token is registered in the Firebase console */
  });
}

initAppCheck();
