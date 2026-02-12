/**
 * Small helper to set a user's custom claim to superAdmin.
 * Usage: from `functions/` folder run:
 *   node tools/set_superadmin_claim.js <USER_UID>
 */
const admin = require('firebase-admin');
const uid = process.argv[2];

if (!uid) {
  console.error('Usage: node tools/set_superadmin_claim.js <USER_UID>');
  process.exit(1);
}

if (!admin.apps.length) {
  admin.initializeApp();
}

async function run() {
  try {
    await admin.auth().setCustomUserClaims(uid, { role: 'superAdmin' });
    console.log('Custom claim set: role=superAdmin for', uid);
    process.exit(0);
  } catch (e) {
    console.error('Error setting claim', e.message || e);
    process.exit(1);
  }
}

run();
