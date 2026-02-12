import * as admin from 'firebase-admin';
import { DateTime } from 'luxon';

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

    const { appId, studentId } = req.body;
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

    if (!appId || !studentId) {
      return res.status(400).json({ success: false, message: 'بيانات ناقصة' });
    }

    const studentRef = db.doc(`artifacts/${appId}/public/data/students/${studentId}`);
    const studentSnap = await studentRef.get();

    if (!studentSnap.exists()) {
      return res.status(404).json({ success: false, message: 'طالب غير موجود' });
    }

    const student = studentSnap.data();
    const timezone = student.timezone || 'Africa/Cairo';
    const now = DateTime.now().setZone(timezone);
    const dayIndex = now.weekday % 7;
    const currentMinutes = now.hour * 60 + now.minute;
    const dateStr = now.toISODate();

    // Load schedules
    const schedulesCol = db.collection(`artifacts/${appId}/public/data/schedules`);
    const schedulesSnap = await schedulesCol.get();
    const schedules = [];
    schedulesSnap.forEach(d => schedules.push({ id: d.id, ...d.data() }));

    const matching = schedules.filter(s =>
      String(s.grade) === String(student.grade) &&
      String(s.group) === String(student.group) &&
      Number(s.day) === Number(dayIndex)
    );

    let allowed = false;
    for (const s of matching) {
      const [sh, sm] = (s.start || '00:00').split(':').map(Number);
      const [eh, em] = (s.end || '23:59').split(':').map(Number);
      const startMin = (sh || 0) * 60 + (sm || 0);
      const endMin = (eh || 23) * 60 + (em || 59);

      if (currentMinutes >= startMin && currentMinutes <= endMin) {
        allowed = true;
        break;
      }
    }

    if (!allowed) {
      return res.status(400).json({ success: false, message: 'خارج فترة الحصة' });
    }

    // Prevent duplicate
    const attendanceLog = Array.isArray(student.attendanceLog) ? student.attendanceLog : [];
    if (attendanceLog.includes(dateStr)) {
      return res.status(400).json({ success: false, message: 'مسجل بالفعل اليوم' });
    }

    await studentRef.update({
      attendanceLog: admin.firestore.FieldValue.arrayUnion(dateStr)
    });

    return res.status(200).json({ success: true, message: 'تم تسجيل الحضور' });
  } catch (error) {
    console.error('markAttendance error:', error);
    return res.status(500).json({ success: false, message: error.message || 'خطأ في الخادم' });
  }
}
