/**
 * خدمة Paymob للدفع
 * التعامل مع بوابة الدفع والـ webhooks
 */

// للإنتاج، استخدم متغيرات البيئة
const PAYMOB_API_KEY = import.meta.env.VITE_PAYMOB_API_KEY || 'YOUR_PAYMOB_API_KEY';
const PAYMOB_INTEGRATION_ID = parseInt(import.meta.env.VITE_PAYMOB_INTEGRATION_ID) || 'YOUR_PAYMOB_INTEGRATION_ID';
const PAYMOB_IFRAME_ID = parseInt(import.meta.env.VITE_PAYMOB_IFRAME_ID) || 'YOUR_PAYMOB_IFRAME_ID';

const PAYMOB_BASE_URL = 'https://accept.paymob.com';

/**
 * الحصول على رمز الدخول من Paymob
 */
export async function getPaymobAuthToken() {
  try {
    const response = await fetch(`${PAYMOB_BASE_URL}/api/auth/tokens`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: PAYMOB_API_KEY,
      }),
    });

    if (!response.ok) {
      throw new Error('فشل الحصول على رمز المصادقة');
    }

    const data = await response.json();
    return data.token;
  } catch (error) {
    console.error('خطأ في المصادقة مع Paymob:', error);
    throw error;
  }
}

/**
 * إنشاء طلب دفع
 */
export async function createPaymentOrder({
  appId,
  userId,
  planId,
  amount,
  customerEmail,
  customerPhone,
}) {
  try {
    // Basic validation of client-side config
    if (!PAYMOB_API_KEY || PAYMOB_API_KEY === 'YOUR_PAYMOB_API_KEY') {
      throw new Error('Paymob API key not configured (VITE_PAYMOB_API_KEY)');
    }
    if (!PAYMOB_INTEGRATION_ID || PAYMOB_INTEGRATION_ID === 'YOUR_PAYMOB_INTEGRATION_ID') {
      throw new Error('Paymob integration id not configured (VITE_PAYMOB_INTEGRATION_ID)');
    }
    if (!PAYMOB_IFRAME_ID || PAYMOB_IFRAME_ID === 'YOUR_PAYMOB_IFRAME_ID') {
      throw new Error('Paymob iframe id not configured (VITE_PAYMOB_IFRAME_ID)');
    }

    // Normalize amount: accept either EGP (e.g. 10, 10.5) or cents (e.g. 1000).
    // Heuristic: if amount < 1000, assume it's in EGP and convert to cents.
    let amountCents = Number(amount);
    if (!Number.isFinite(amountCents)) throw new Error('Invalid amount');
    if (amountCents < 1000) {
      amountCents = Math.round(amountCents * 100);
    }
    const token = await getPaymobAuthToken();

    // 1. إنشاء Order
    const orderResponse = await fetch(`${PAYMOB_BASE_URL}/api/ecommerce/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        auth_token: token,
        delivery_needed: false,
        amount_cents: amountCents, // المبلغ بالقروش (عدد صحيح)
        currency: 'EGP',
        merchant_order_id: `${appId}_${userId}_${planId}_${Date.now()}`,
        items: [
          {
            name: `خطة الاشتراك - ${planId}`,
            amount_cents: amountCents,
            quantity: 1,
            description: `نظام إدارة الطلاب - ${planId}`,
          },
        ],
      }),
    });

    if (!orderResponse.ok) {
      throw new Error('فشل إنشاء الطلب');
    }

    const orderData = await orderResponse.json();
    const orderId = orderData.id;

    // 2. إنشاء Payment Key
    const paymentKeyResponse = await fetch(`${PAYMOB_BASE_URL}/api/acceptance/payment_keys`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        auth_token: token,
        order_id: orderId,
        amount_cents: amountCents,
        currency: 'EGP',
        integration_id: PAYMOB_INTEGRATION_ID,
        lock_order_when_paid: true,
        billing_data: {
          apartment: '1',
          building: '1',
          email: customerEmail,
          floor: '1',
          first_name: 'Customer',
          last_name: 'Center',
          phone_number: customerPhone || '+20100000000',
          postal_code: '00000',
          street: 'Main Street',
          city: 'Cairo',
          country: 'EG',
          state: 'Cairo',
        },
        customer_phone: customerPhone || '+20100000000',
        customer_email: customerEmail,
        expiration: 3600,
      }),
    });

    console.log('Payment Key Response Status:', paymentKeyResponse.status);
    const paymentKeyData = await paymentKeyResponse.json();
    console.log('Payment Key Response Data:', paymentKeyData);

    if (!paymentKeyResponse.ok) {
      console.error('Paymob payment key error:', paymentKeyData);
      throw new Error(`فشل إنشاء مفتاح الدفع: ${JSON.stringify(paymentKeyData)}`);
    }

    const paymentKey = paymentKeyData.token;

    // 3. بناء رابط الدفع
    const paymentUrl = `${PAYMOB_BASE_URL}/api/acceptance/iframes/${PAYMOB_IFRAME_ID}?payment_token=${paymentKey}`;

    return {
      success: true,
      orderId,
      paymentKey,
      paymentUrl,
      metadata: {
        appId,
        userId,
        planId,
        amount,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (error) {
    console.error('خطأ في إنشاء طلب الدفع:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * التحقق من توقيع HMAC (للـ webhooks)
 */
// NOTE: Webhook signature verification must run on the server (Cloud Function).
// Do NOT include your `PAYMOB_SECRET_KEY` in client-side code. Implement
// verification using your server environment (e.g. Firebase Function) where
// the secret is stored securely (process.env or functions.config()).

/**
 * معالجة استجابة الدفع الناجحة
 */
export function handlePaymentSuccess(paymentData) {
  return {
    orderId: paymentData.order?.id,
    amount: paymentData.order?.amount_cents,
    transactionId: paymentData.id,
    status: paymentData.success ? 'completed' : 'failed',
    timestamp: new Date().toISOString(),
  };
}

/**
 * معالجة فشل الدفع
 */
export function handlePaymentFailure(error) {
  return {
    status: 'failed',
    error: error.message || 'حدث خطأ في معالجة الدفع',
    timestamp: new Date().toISOString(),
  };
}
