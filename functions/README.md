# Cloud Functions for Physics Center

This folder contains a callable Cloud Function `markAttendance` that validates schedules and records attendance server-side.

Setup & deploy:

1. Install dependencies (run inside `functions`):

```bash
cd functions
npm install
```

2. Deploy functions and Firestore rules:

```bash
# from project root
firebase deploy --only functions,firestore:rules
```

Notes:
- The callable function expects `{ appId, studentId }` and requires the client to be authenticated (anonymous auth is acceptable).
- Schedules are stored under `artifacts/{appId}/public/data/schedules` with fields: `grade`, `group`, `day` (0=Sunday..6=Saturday), `start` (HH:mm), `end` (HH:mm), `timezone` (optional).
- The client UI uses a callable function to mark attendance; direct client-side writes to `attendanceLog` are blocked by `firestore.rules` to prevent bypassing validation.