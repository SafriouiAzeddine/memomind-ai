// Firebase + App Check init. If you see a blank page before .env.local is filled, comment this line out.
import './services/firebase/app';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './app/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
