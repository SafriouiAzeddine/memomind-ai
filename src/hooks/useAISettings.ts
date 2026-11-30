import { useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../features/auth/authContext';
import { db, getAISettings, setAISettings } from '../services/database/db';
import { DEFAULT_AI_SETTINGS, type AISettings } from '../types/ai';

export function useAISettings() {
  const { user } = useAuth();
  const uid = user?.uid ?? 'anonymous';
  const settings = useLiveQuery(() => getAISettings(uid, db), [uid], DEFAULT_AI_SETTINGS);

  const updateSettings = useCallback(
    (patch: Partial<AISettings>) => setAISettings(uid, patch, db),
    [uid],
  );

  return { settings, updateSettings };
}
