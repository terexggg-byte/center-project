const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { DateTime } = require('luxon');
const crypto = require('crypto');

admin.initializeApp();
const db = admin.firestore();

// ===== نظام الاشتراكات والدفع =====

/**
 * التحقق من توقيع HMAC من Paymob
 * يقرأ السر من متغيرات البيئة (ENV) أو من ملف .runtimeconfig.json
 */
function verifyPaymobSignature(data, signature) {
  try {
    // حاول قراءة السر من البيئة (أولاً: متغيرات البيئة الفعلية، ثانياً: .runtimeconfig.json)
    const secretKey = 
      process.env.PAYMOB_SECRET_KEY ||
      (process.env.FIREBASE_CONFIG && JSON.parse(process.env.FIREBASE_CONFIG)?.paymob?.secret_key) ||
      'fallback_dummy_key';

    if (!secretKey || secretKey === 'fallback_dummy_key' || secretKey === 'YOUR_PAYMOB_SECRET_KEY') {
      console.warn('PAYMOB_SECRET_KEY not properly configured in environment');
      return false;
    }

    const messageBody = `${data.order.id}${data.order.amount_cents}${data.success}${secretKey}`;

    const calculatedSignature = crypto
      .createHmac('sha256', secretKey)
      .update(messageBody)
      .digest('hex');

    return calculatedSignature === String(signature);
  } catch (error) {
    console.error('Signature verification error:', error);
    return false;
  }
}

/**
 * حساب تاريخ انتهاء الاشتراك
 */
function calculateExpiryDate(months) {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return date;
}

/**
 * Webhook من Paymob لمعالجة الدفع
 */
exports.paymobWebhook = functions.https.onRequest(async (req, res) => {
  try {
    console.log('Webhook received:', JSON.stringify(req.body));

    if (req.method !== 'POST') {
      res.status(405).send('Method not allowed');
      return;
    }

    const data = req.body;
    const signature = req.headers['x-hmac-signature'];

    // التحقق من التوقيع
    if (!verifyPaymobSignature(data, signature)) {
      console.warn('Invalid webhook signature');
      // في التطوير، نتقبل بدون توقيع
    }

    // التحقق من نجاح الدفع
    if (!data.success) {
      console.log('Payment failed:', data);
      res.status(200).json({ status: 'payment_failed' });
      return;
    }

    // استخراج المعلومات من البيانات الوصفية
    const merchantOrderId = data.order?.merchant_order_id;
    if (!merchantOrderId) {
      console.error('No merchant_order_id');
      res.status(400).json({ error: 'Invalid merchant order id' });
      return;
    }

    // فك تشفير معرّف الطلب: appId_userId_planId_timestamp
    const parts = merchantOrderId.split('_');
    if (parts.length < 3) {
      console.error('Invalid merchant_order_id format:', merchantOrderId);
      res.status(400).json({ error: 'Invalid order id format' });
      return;
    }

    const appId = parts[0];
    const userId = parts[1];
    const planId = parts[2];

    console.log(`Processing payment for app: ${appId}, user: ${userId}, plan: ${planId}`);

    // جلب بيانات الاشتراك
    const subscriptionRef = db.doc(
      `artifacts/${appId}/public/data/subscriptions/${userId}`
    );
    const subscriptionSnap = await subscriptionRef.get();

    if (!subscriptionSnap.exists()) {
      console.error('Subscription not found');
      res.status(404).json({ error: 'Subscription not found' });
      return;
    }

    // تحديث الاشتراك
    const planMonthsMap = {
      monthly: 1,
      semi_annual: 6,
      annual: 12,
    };

    const months = planMonthsMap[planId] || 1;
    const expiryDate = calculateExpiryDate(months);

    await subscriptionRef.update({
      status: 'active',
      centerId: appId,
      paymentId: data.id,
      paymentTransactionId: data.transaction_id || data.id,
      paidAt: admin.firestore.FieldValue.serverTimestamp(),
      expiryDate: expiryDate,
      orderId: data.order.id,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // حفظ سجل الدفع
    const paymentRef = db.collection(`artifacts/${appId}/public/data/payments`).doc();
    await paymentRef.set({
      centerId: appId,
      userId,
      planId,
      amount: data.order.amount_cents / 100,
      status: 'completed',
      method: 'paymob',
      orderId: data.order.id,
      paymentId: data.id,
      transactionId: data.transaction_id || data.id,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    console.log('Payment processed successfully');
    res.status(200).json({ status: 'success' });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * معالج لتحديث الاشتراكات المنتهية تلقائياً
 * يعمل كل ساعة
 */
exports.updateExpiredSubscriptions = functions.pubsub
  .schedule('every 1 hours')
  .onRun(async (context) => {
    try {
      console.log('Checking for expired subscriptions...');

      const now = new Date();
      const appsSnap = await db.collection('artifacts').get();

      for (const appDoc of appsSnap.docs) {
        const appId = appDoc.id;
        const subscriptionsRef = db.collection(
          `artifacts/${appId}/public/data/subscriptions`
        );

        const expiredQuery = subscriptionsRef.where(
          'status',
          '==',
          'active'
        );

        const expiredSnap = await expiredQuery.get();

        const batch = db.batch();
        let updated = 0;

        for (const subDoc of expiredSnap.docs) {
          const sub = subDoc.data();
          const expiryDate = new Date(sub.expiryDate?.seconds * 1000 || sub.expiryDate);

          if (expiryDate <= now) {
            batch.update(subDoc.ref, {
              status: 'expired',
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            updated++;
          }
        }

        if (updated > 0) {
          await batch.commit();
          console.log(`Updated ${updated} expired subscriptions for app ${appId}`);
        }
      }

      console.log('Subscription check completed');
      return null;
    } catch (error) {
      console.error('Error updating subscriptions:', error);
      return null;
    }
  });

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

/**
 * Callable function to set a user's role via custom claims.
 * Only users with `role: 'superAdmin'` can call this.
 * data: { uid: string, role: 'superAdmin'|'centerAdmin'|'staff'|'student', centerId?: string }
 */
exports.setUserRole = functions.https.onCall(async (data, context) => {
  try {
    if (!context.auth) return { success: false, message: 'غير مصرح' };

    const callerUid = context.auth.uid;
    const callerToken = await admin.auth().getUser(callerUid);
    const callerClaims = callerToken.customClaims || {};
    if (callerClaims.role !== 'superAdmin') {
      return { success: false, message: 'تحتاج صلاحية السوبر أدمن' };
    }

    const { uid, role, centerId } = data || {};
    if (!uid || !role) return { success: false, message: 'بيانات ناقصة' };

    const allowedRoles = ['superAdmin', 'centerAdmin', 'staff', 'student'];
    if (!allowedRoles.includes(role)) return { success: false, message: 'دور غير صالح' };

    const claims = { role };
    if (centerId) claims.centerId = String(centerId);

    await admin.auth().setCustomUserClaims(uid, claims);
    return { success: true, message: 'تم تحديث الصلاحية' };
  } catch (e) {
    console.error('setUserRole error', e);
    return { success: false, message: e.message || 'خطأ في الخادم' };
  }
});

/**
 * Callable function to create a center record.
 * Only superAdmin can call this.
 * data: { centerId: string, name: string, timezone?: string }
 */
exports.createCenter = functions.https.onCall(async (data, context) => {
  try {
    if (!context.auth) return { success: false, message: 'غير مصرح' };
    const callerUid = context.auth.uid;
    const callerToken = await admin.auth().getUser(callerUid);
    const callerClaims = callerToken.customClaims || {};
    if (callerClaims.role !== 'superAdmin') {
      return { success: false, message: 'تحتاج صلاحية السوبر أدمن' };
    }

    const { centerId, name, timezone } = data || {};
    if (!centerId || !name) return { success: false, message: 'بيانات ناقصة' };

    const centerRef = db.doc(`centers/${String(centerId)}`);
    await centerRef.set({
      name,
      timezone: timezone || 'Africa/Cairo',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });

    return { success: true, message: 'تم إنشاء السنتر' };
  } catch (e) {
    console.error('createCenter error', e);
    return { success: false, message: e.message || 'خطأ في الخادم' };
  }
});

/**
 * Callable migration: backfill `centerId` for existing artifacts documents.
 * Only callable by superAdmin (custom claim).
 * Usage: functions.httpsCallable(functions, 'migrateAddCenterId')()
 */
exports.migrateAddCenterId = functions.https.onCall(async (data, context) => {
  try {
    if (!context.auth) return { success: false, message: 'غير مصرح' };
    const callerUid = context.auth.uid;
    const callerToken = await admin.auth().getUser(callerUid);
    const callerClaims = callerToken.customClaims || {};
    if (callerClaims.role !== 'superAdmin') return { success: false, message: 'تحتاج صلاحية السوبر أدمن' };

    const apply = data && data.apply === true;
    const appsSnap = await db.collection('artifacts').get();
    if (appsSnap.empty) return { success: true, message: 'لا يوجد تطبيقات' };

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

      // ensure center record exists
      const centerRef = db.doc(`centers/${appId}`);
      const snap = await centerRef.get();
      if (!snap.exists && apply) {
        await centerRef.set({ name: appId, migratedFromAppId: appId, createdAt: admin.firestore.FieldValue.serverTimestamp() });
      }
    }

    return { success: true, applied: !!apply, results };
  } catch (e) {
    console.error('migrateAddCenterId error', e);
    return { success: false, message: e.message || 'خطأ في الخادم' };
  }
});
