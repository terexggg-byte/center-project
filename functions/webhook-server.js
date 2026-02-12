/**
 * خادم Express محلي لاختبار Paymob Webhook
 * 
 * التشغيل:
 * node webhook-server.js
 * 
 * ثم أرسل webhook:
 * curl -X POST http://localhost:3000/paymobWebhook \
 *   -H "Content-Type: application/json" \
 *   -H "x-hmac-signature: YOUR_SIGNATURE" \
 *   -d '{...}'
 */

const express = require('express');
const admin = require('firebase-admin');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
app.use(express.json());

// تهيئة Firestore (تأكد من وجود serviceAccountKey.json)
try {
  const serviceAccount = require('./serviceAccountKey.json');
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
  console.log('✅ Firebase initialized');
} catch (e) {
  console.warn('⚠️  Firebase config not found. Using anonymous mode.');
  // في الإنتاج، تأكد من إعداد Firebase بشكل صحيح
}

const db = admin.firestore();

/**
 * التحقق من توقيع HMAC
 */
function verifyPaymobSignature(data, signature) {
  try {
    const secretKey = process.env.PAYMOB_SECRET_KEY;
    if (!secretKey) {
      console.warn('PAYMOB_SECRET_KEY not configured');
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
 * معالج Webhook
 */
app.post('/paymobWebhook', async (req, res) => {
  try {
    console.log('📨 Webhook received:', JSON.stringify(req.body, null, 2));

    const data = req.body;
    const signature = req.headers['x-hmac-signature'];

    // التحقق من التوقيع
    if (!verifyPaymobSignature(data, signature)) {
      console.warn('❌ Invalid webhook signature');
      return res.status(401).json({ error: 'Invalid signature' });
    }

    console.log('✅ Signature verified');

    // التحقق من نجاح الدفع
    if (!data.success) {
      console.log('❌ Payment failed:', data);
      return res.status(200).json({ status: 'payment_failed' });
    }

    // استخراج المعلومات
    const merchantOrderId = data.order?.merchant_order_id;
    if (!merchantOrderId) {
      console.error('No merchant_order_id');
      return res.status(400).json({ error: 'Invalid merchant order id' });
    }

    const parts = merchantOrderId.split('_');
    if (parts.length < 3) {
      console.error('Invalid format:', merchantOrderId);
      return res.status(400).json({ error: 'Invalid order id format' });
    }

    const [appId, userId, planId] = parts;
    console.log(`💳 Processing: app=${appId}, user=${userId}, plan=${planId}`);

    // جلب بيانات الاشتراك
    const subscriptionRef = db.doc(
      `artifacts/${appId}/public/data/subscriptions/${userId}`
    );
    const subscriptionSnap = await subscriptionRef.get();

    if (!subscriptionSnap.exists()) {
      console.error('Subscription not found');
      return res.status(404).json({ error: 'Subscription not found' });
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

    console.log('✅ Payment processed successfully');
    return res.status(200).json({ status: 'success' });
  } catch (error) {
    console.error('❌ Webhook error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🚀 Webhook server running on http://localhost:${PORT}`);
  console.log(`📨 Send webhooks to: http://localhost:${PORT}/paymobWebhook\n`);
});
