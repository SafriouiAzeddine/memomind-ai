import { auth, onAuthStateChanged } from '../services/firebase/auth';
import { openDatabaseForUser, closeDatabase } from '../services/database/db';
import { createSyncService } from '../services/sync/syncService';
import { createFirestoreRemote } from '../services/sync/firestoreRemote';

let stopSync: (() => void) | null = null;

export function startSession() {
  return onAuthStateChanged(auth, (user) => {
    stopSync?.(); stopSync = null;
    if (!user) { closeDatabase(); return; }
    const db = openDatabaseForUser(user.uid);            // une base IndexedDB par utilisateur
    const sync = createSyncService(db, createFirestoreRemote(user.uid));
    stopSync = sync.startAutoSync();                      // sync au retour du réseau + toutes les 30 s
  });
}