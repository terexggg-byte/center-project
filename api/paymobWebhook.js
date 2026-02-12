import * as admin from 'firebase-admin';
import crypto from 'crypto';

if (!admin.apps.length) {
  admin.initializeApp({
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  });
}

const db = admin.firestore();

function verifyPaymobSignature(data, signature) {
  try {
    const secretKey = process.env.PAYMOB_SECRET_KEY || 'fallback_dummy_key';
    if (!secretKey || secretKey === 'fallback_dummy_key') {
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

function calculateExpiryDate(months) {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return date;
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const data = req.body;
    const signature = req.headers['x-hmac-signature'];

    console.log('Webhook received:', JSON.stringify(data));

    // التحقق من التوقيع
    if (!verifyPaymobSignature(data, signature)) {
      console.warn('Invalid webhook signature');
    }

    // التحقق من نجاح الدفع
    if (!data.success) {
      console.log('Payment failed:', data);
      return res.status(200).json({ status: 'payment_failed' });
    }

    const merchantOrderId = data.order?.merchant_order_id;
    if (!merchantOrderId) {
      console.error('No merchant_order_id');
      return res.status(400).json({ error: 'Invalid merchant order id' });
    }

    const parts = merchantOrderId.split('_');
    if (parts.length < 3) {
      console.error('Invalid merchant_order_id format:', merchantOrderId);
      return res.status(400).json({ error: 'Invalid order id format' });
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

    console.log('Payment processed successfully');
    return res.status(200).json({ status: 'success' });
  } catch (error) {
    console.error('Webhook error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
