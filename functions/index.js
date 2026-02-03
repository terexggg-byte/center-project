const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { DateTime } = require('luxon');

admin.initializeApp();
const db = admin.firestore();

exports.markAttendance = functions.https.onCall(async (data, context) => {
  try {
    if (!context.auth) {
      return { success: false, message: 'غير مصرح' };
    }
    const { appId, studentId } = data || {};
    if (!appId || !studentId) return { success: false, message: 'بيانات ناقصة' };

    const studentRef = db.doc(`artifacts/${appId}/public/data/students/${studentId}`);
    const studentSnap = await studentRef.get();
    if (!studentSnap.exists) return { success: false, message: 'طالب غير موجود' };
    const student = studentSnap.data();

    // Get current time in center timezone (default to Africa/Cairo)
    const timezone = student.timezone || 'Africa/Cairo';
    const now = DateTime.now().setZone(timezone);
    // Luxon weekday: 1 (Mon) ... 7 (Sun). We store day as 0=Sun..6=Sat, so map: dayIndex = weekday % 7
    const dayIndex = now.weekday % 7; // Sunday -> 0
    const currentMinutes = now.hour * 60 + now.minute;
    const dateStr = now.toISODate(); // YYYY-MM-DD

    // Load schedules matching student's grade & group
    const schedulesCol = db.collection(`artifacts/${appId}/public/data/schedules`);
    const schedulesSnap = await schedulesCol.get();
    const schedules = [];
    schedulesSnap.forEach(d => schedules.push({ id: d.id, ...d.data() }));

    const matching = schedules.filter(s => String(s.grade) === String(student.grade) && String(s.group) === String(student.group) && Number(s.day) === Number(dayIndex));

    let allowed = false;
    for (const s of matching) {
      // expect start/end in HH:mm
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
      return { success: false, message: 'خارج فترة الحصة' };
    }

    // Prevent duplicate for same date
    const attendanceLog = Array.isArray(student.attendanceLog) ? student.attendanceLog : [];
    if (attendanceLog.includes(dateStr)) {
      return { success: false, message: 'مسجل بالفعل اليوم' };
    }

    await studentRef.update({ attendanceLog: admin.firestore.FieldValue.arrayUnion(dateStr) });

    return { success: true, message: 'تم تسجيل الحضور' };
  } catch (e) {
    console.error('markAttendance error', e);
    return { success: false, message: 'خطأ في الخادم' };
  }
});

// Start reset job (callable) -> creates a job document which the background worker will process
exports.startResetAcademicYear = functions.https.onCall(async (data, context) => {
  try {
    const { appId, pin } = data || {};
    if (!appId || !pin) return { success: false, message: 'بيانات ناقصة' };

    // Read settings to validate pin
    const settingsRef = db.doc(`artifacts/${appId}/public/data/settings/config`);
    const settingsSnap = await settingsRef.get();
    const settings = settingsSnap.exists ? settingsSnap.data() : {};
    const adminPin = settings.adminPin || '1234';
    if (pin !== adminPin) return { success: false, message: 'رمز PIN غير صحيح' };

    const timestamp = DateTime.now().toISO();
    const jobRef = db.collection(`artifacts/${appId}/jobs`).doc();
    const jobData = {
      type: 'resetAcademicYear',
      status: 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      createdBy: context.auth ? context.auth.uid : null,
      timestamp
    };
    await jobRef.set(jobData);
    return { success: true, jobId: jobRef.id };
  } catch (e) {
    console.error('startResetAcademicYear error', e);
    return { success: false, message: 'خطأ في الخادم' };
  }
});

// Background worker: when a job is created, process it in batches
exports.processResetJob = functions.firestore.document('artifacts/{appId}/jobs/{jobId}').onCreate(async (snap, ctx) => {
  const { appId, jobId } = ctx.params;
  const job = snap.data();
  if (!job || job.type !== 'resetAcademicYear') return null;

  const jobRef = snap.ref;
  try {
    await jobRef.update({ status: 'running', updatedAt: admin.firestore.FieldValue.serverTimestamp(), progress: { done: 0, total: 0 } });

    const studentsColRef = db.collection(`artifacts/${appId}/public/data/students`);
    const archivesBase = (ts) => db.collection(`artifacts/${appId}/archives`).doc(ts).collection('students');

    // count total
    const allSnap = await studentsColRef.get();
    const total = allSnap.size || 0;
    await jobRef.update({ 'progress.total': total });

    const batchSize = 200; // 2 writes per student => 400 ops
    let last = null;
    let processed = 0;
    const timestamp = job.timestamp || DateTime.now().toISO();

    while (true) {
      let q = studentsColRef.orderBy('__name__').limit(batchSize);
      if (last) q = q.startAfter(last);
      const snapBatch = await q.get();
      if (snapBatch.empty) break;

      const batch = db.batch();
      for (const docSnap of snapBatch.docs) {
        const s = docSnap.data();
        const archiveRef = archivesBase(timestamp).doc(docSnap.id);
        const archiveData = {
          studentId: docSnap.id,
          name: s.name || '',
          grade: s.grade || '',
          group: s.group || '',
          attendanceLog: s.attendanceLog || [],
          quizzes: s.quizzes || [],
          exams: s.exams || [],
          paymentHistory: s.paymentHistory || [],
          archivedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        batch.set(archiveRef, archiveData);
        const studentRef = studentsColRef.doc(docSnap.id);
        batch.update(studentRef, { attendanceLog: [], quizzes: [], exams: [], paymentHistory: [] });
        processed++;
      }

      await batch.commit();
      last = snapBatch.docs[snapBatch.docs.length - 1];
      await jobRef.update({ 'progress.done': processed });
      // small pause
      await new Promise(r => setTimeout(r, 200));
    }

    await jobRef.update({ status: 'done', finishedAt: admin.firestore.FieldValue.serverTimestamp(), 'progress.done': processed });
    return null;
  } catch (e) {
    console.error('processResetJob error', e);
    await jobRef.update({ status: 'failed', error: e.message || String(e) });
    return null;
  }
});
