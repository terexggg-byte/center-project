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

    const { appId, uid, role, centerId } = req.body;

    // Get auth token from headers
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

    if (!uid || !role) {
      return res.status(400).json({ success: false, message: 'بيانات ناقصة' });
    }

    const allowedRoles = ['superAdmin', 'centerAdmin', 'staff', 'student'];
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({ success: false, message: 'دور غير صالح' });
    }

    const claims = { role };
    if (centerId) claims.centerId = String(centerId);

    await admin.auth().setCustomUserClaims(uid, claims);

    return res.status(200).json({ success: true, message: 'تم تحديث الصلاحية' });
  } catch (error) {
    console.error('setUserRole error:', error);
    return res.status(500).json({ success: false, message: error.message || 'خطأ في الخادم' });
  }
}
