import * as admin from 'firebase-admin';

if (!admin.apps.length) {
  admin.initializeApp({
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  });
}

const db = admin.firestore();

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ success: false, message: 'Method not allowed' });
    }

    const { apply } = req.body;
    const token = req.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ success: false, message: 'غير مصرح' });
    }

    let decodedToken;
    try {
      decodedToken = await admin.auth().verifyIdToken(token);
    } catch (error) {
      return res.status(401).json({ success: false, message: 'Token غير صحيح' });
    }

    const callerUid = decodedToken.uid;
    const callerToken = await admin.auth().getUser(callerUid);
    const callerClaims = callerToken.customClaims || {};

    if (callerClaims.role !== 'superAdmin') {
      return res.status(403).json({ success: false, message: 'تحتاج صلاحية السوبر أدمن' });
    }

    const appsSnap = await db.collection('artifacts').get();
    if (appsSnap.empty) {
      return res.status(200).json({ success: true, message: 'لا يوجد تطبيقات', results: {} });
    }

    const dataCollections = ['students', 'schedules', 'subscriptions', 'payments', 'settings', 'users', 'expenses'];
    const results = {};

    for (const appDoc of appsSnap.docs) {
      const appId = appDoc.id;
      results[appId] = {};

      for (const col of dataCollections) {
        const basePath = `artifacts/${appId}/public/data/${col}`;
        const colRef = db.collection(basePath);
        const snap = await colRef.get();
        let updated = 0;
        const batchLimit = 400;
        let batch = db.batch();
        let ops = 0;

        for (const docSnap of snap.docs) {
          const data = docSnap.data();
          if (data && data.centerId && String(data.centerId) === String(appId)) continue;
          
          const ref = docSnap.ref;
          ops++;
          batch.update(ref, { centerId: String(appId) });
          
          if (ops >= batchLimit) {
            if (apply) await batch.commit();
            updated += ops;
            batch = db.batch();
            ops = 0;
          }
        }

        if (ops > 0) {
          if (apply) await batch.commit();
          updated += ops;
        }

        results[appId][col] = updated;
      }

      // Ensure center record exists
      const centerRef = db.doc(`centers/${appId}`);
      const snap = await centerRef.get();
      if (!snap.exists && apply) {
        await centerRef.set({
          name: appId,
          migratedFromAppId: appId,
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
      }
    }

    return res.status(200).json({ success: true, applied: !!apply, results });
  } catch (error) {
    console.error('migrateAddCenterId error:', error);
    return res.status(500).json({ success: false, message: error.message || 'خطأ في الخادم' });
  }
}
