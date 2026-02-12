/**
 * Migration helper: add `centerId` field to documents under `artifacts/{appId}/public/data/*`.
 * Usage (local):
 *   node tools/migrate_add_centerId.js --dry
 *   node tools/migrate_add_centerId.js --apply
 *
 * Notes:
 * - This script uses the environment's Firebase Admin credentials.
 * - Run from within `functions/` folder: `node tools/migrate_add_centerId.js --apply`
 */
const admin = require('firebase-admin');
const path = require('path');

if (!admin.apps.length) {
  try {
    admin.initializeApp();
  } catch (e) {
    console.error('Failed to initialize admin SDK:', e.message || e);
    process.exit(1);
  }
}

const db = admin.firestore();
const argv = process.argv.slice(2);
const applyChanges = argv.includes('--apply');

async function addCenterIdToCollection(basePath, centerId) {
  const colRef = db.collection(basePath);
  const snapshot = await colRef.get();
  if (snapshot.empty) return 0;
  let updated = 0;
  const batchLimit = 400;
  let batch = db.batch();
  let ops = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    if (data && data.centerId && String(data.centerId) === String(centerId)) continue;
    const ref = doc.ref;
    ops++;
    if (applyChanges) batch.update(ref, { centerId: String(centerId) });
    else batch.update(ref, { centerId: String(centerId) }); // dry run will not commit

    if (ops >= batchLimit) {
      if (applyChanges) await batch.commit();
      updated += ops;
      batch = db.batch();
      ops = 0;
    }
  }

  if (ops > 0) {
    if (applyChanges) await batch.commit();
    updated += ops;
  }

  return updated;
}

async function migrate() {
  console.log('Migration start. applyChanges=', applyChanges);
  const appsSnap = await db.collection('artifacts').get();
  if (appsSnap.empty) {
    console.log('No artifacts/app entries found. Nothing to do.');
    return;
  }

  for (const appDoc of appsSnap.docs) {
    const appId = appDoc.id;
    console.log('\nProcessing appId (will be used as centerId):', appId);

    const dataCollections = ['students', 'schedules', 'subscriptions', 'payments', 'settings', 'users'];
    for (const col of dataCollections) {
      const basePath = `artifacts/${appId}/public/data/${col}`;
      console.log('  - Scanning', basePath);
      try {
        const changed = await addCenterIdToCollection(basePath, appId);
        console.log(`    -> Marked ${changed} documents in ${col}`);
      } catch (e) {
        console.error('    -> Error scanning', basePath, e.message || e);
      }
    }

    // Also ensure centers collection exists
    try {
      const centerRef = db.doc(`centers/${appId}`);
      const snap = await centerRef.get();
      if (!snap.exists) {
        console.log('  - Creating centers/' + appId);
        if (applyChanges) {
          await centerRef.set({ name: appId, migratedFromAppId: appId, createdAt: admin.firestore.FieldValue.serverTimestamp() });
        } else {
          console.log('    (dry) would create center record for', appId);
        }
      } else {
        console.log('  - centers/' + appId + ' already exists');
      }
    } catch (e) {
      console.error('  - centers create error', e.message || e);
    }
  }

  console.log('\nMigration finished.');
}

migrate().catch(e => {
  console.error('Migration failed', e.message || e);
  process.exit(1);
});
