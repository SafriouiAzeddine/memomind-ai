import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider
} from "firebase/app-check";

import { firebaseApp } from "./app";

export const appCheck = initializeAppCheck(firebaseApp, {
  provider: new ReCaptchaEnterpriseProvider(
    import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY
  ),
  isTokenAutoRefreshEnabled: true
});