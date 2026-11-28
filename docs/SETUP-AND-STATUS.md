# MemoMind AI — AI core + offline layer (first drop)

## What is in this drop
- `src/services/ai/`: hybridAI (only file importing `firebase/ai`), routerCore (pure routing), aiRouter (wiring), modelAvailability, deviceCapabilityService, aiTasks (prompts + Zod)
- `src/services/database/`: Dexie db (one IndexedDB per user), notesRepo, tasksRepo
- `src/services/sync/`: syncQueue, conflictResolver, syncService (+ firestoreRemote)
- `src/services/firebase/app.ts`: single Firebase init + App Check
- `firestore.rules`, `.env.example`, `tests/` (Vitest)

## Install (in the Vite + React + TS project you scaffold next)
    npm i firebase dexie zod
    npm i -D vitest fake-indexeddb
    npm test
Firebase JS SDK must be >= 12.5.0 (hybrid + `inferenceSource`); the default cloud model `gemini-3.5-flash-lite` needs >= 13.0.0.

## Routing rules (src/services/ai/routerCore.ts)
| Situation | Mode sent to the SDK |
|---|---|
| Local model `available`, online, task eligible | `PREFER_ON_DEVICE` |
| Local `available`, offline | `ONLY_ON_DEVICE` (no cloud attempt) |
| Local unavailable / unsupported / not downloaded, online | `ONLY_IN_CLOUD` (local never attempted) |
| Local unusable and offline | blocked: `AIUnavailableError`, notes unaffected |
| Multi-note AI search | always `ONLY_IN_CLOUD` |
| Privacy First or fallback off | `ONLY_ON_DEVICE` or blocked; never the network |
| Note longer than 12,000 chars, or translation outside en/es/ja | cloud if allowed |
Displayed/recorded source is always `result.response.inferenceSource`, never the requested mode.
After 2 consecutive local->cloud fallbacks the router stops trying local until the user clicks Enable AI again.

## Conflict strategy (src/services/sync/conflictResolver.ts)
Optimistic concurrency per record: every Firestore write is a transaction that checks the server `rev`.
On mismatch: edit beats delete; newer `updatedAt` wins scalar fields; tags are unioned; if contents differ the
older text is kept as "(conflict copy)". No text is silently dropped. Caveat: `updatedAt` is a device clock.

## NOT verified yet (needs your machine)
1. Nothing here has been compiled against the real packages or run under Vitest (sandbox had no network). Only
   the dependency-free logic (device detection, conflict resolver) was compiled and executed.
2. Firebase AI Logic calls, App Check, Firestore sync: untested until you configure a Firebase project.
3. Gemini Nano on real hardware: untested. Check with `await LanguageModel.availability()` in Chrome.
4. Assumption to verify: `initializeDeviceModel()` is called on one model instance, while requests use other
   instances (different schemas/modes). Chrome's download is browser-wide so this should work; confirm.
5. `availability()` is probed with English-only options. French/Arabic notes on-device need real testing.
6. Heuristics to tune: `MAX_LOCAL_INPUT_CHARS`, `LOCAL_OUTPUT_LANGUAGES` (aiTasks.ts).
7. Not built yet: ai_history sync to Firestore, Remote Config wiring (`setCloudModelName` is ready), UI, auth, PWA.
8. App Check is enforced for AI Logic on all projects since 2026-11-02: configure reCAPTCHA Enterprise + a debug
   token before any cloud call can succeed.
