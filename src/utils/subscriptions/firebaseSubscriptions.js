/**
 * إدارة الاشتراكات في Firebase
 * حفظ واسترجاع بيانات الاشتراك
 */

import {
  collection,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  query,
  where,
  getDocs,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { SUBSCRIPTION_STATUSES } from './constants';

/**
 * حفظ بيانات الاشتراك
 */
export async function createSubscription(db, appId, userId, subscriptionData) {
  try {
    const subscriptionRef = doc(
      db,
      `artifacts/${appId}/public/data/subscriptions/${userId}`
    );

    await setDoc(subscriptionRef, {
      ...subscriptionData,
      centerId: appId,
      status: SUBSCRIPTION_STATUSES.PENDING,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return { success: true };
  } catch (error) {
    console.error('خطأ في حفظ الاشتراك:', error);
    throw error;
  }
}

/**
 * الحصول على بيانات الاشتراك
 */
export async function getSubscription(db, appId, userId) {
  try {
    const subscriptionRef = doc(
      db,
      `artifacts/${appId}/public/data/subscriptions/${userId}`
    );
    const subscriptionSnap = await getDoc(subscriptionRef);

    return subscriptionSnap.exists() ? subscriptionSnap.data() : null;
  } catch (error) {
    console.error('خطأ في الحصول على الاشتراك:', error);
    throw error;
  }
}

/**
 * تحديث حالة الاشتراك
 */
export async function updateSubscriptionStatus(
  db,
  appId,
  userId,
  status,
  additionalData = {}
) {
  try {
    const subscriptionRef = doc(
      db,
      `artifacts/${appId}/public/data/subscriptions/${userId}`
    );

    await updateDoc(subscriptionRef, {
      status,
      centerId: appId,
      ...additionalData,
      updatedAt: serverTimestamp(),
    });

    return { success: true };
  } catch (error) {
    console.error('خطأ في تحديث حالة الاشتراك:', error);
    throw error;
  }
}

/**
 * تفعيل الاشتراك (بعد الدفع الناجح)
 */
export async function activateSubscription(db, appId, userId, paymentData) {
  try {
    const subscriptionRef = doc(
      db,
      `artifacts/${appId}/public/data/subscriptions/${userId}`
    );

    await updateDoc(subscriptionRef, {
      status: SUBSCRIPTION_STATUSES.ACTIVE,
      centerId: appId,
      paymentId: paymentData.transactionId,
      paymentMethod: 'paymob',
      paidAt: new Date(paymentData.timestamp),
      updatedAt: serverTimestamp(),
    });

    return { success: true };
  } catch (error) {
    console.error('خطأ في تفعيل الاشتراك:', error);
    throw error;
  }
}

/**
 * تجديد الاشتراك
 */
export async function renewSubscription(db, appId, userId, newExpiryDate, paymentData) {
  try {
    const subscriptionRef = doc(
      db,
      `artifacts/${appId}/public/data/subscriptions/${userId}`
    );

    await updateDoc(subscriptionRef, {
      status: SUBSCRIPTION_STATUSES.ACTIVE,
      centerId: appId,
      expiryDate: newExpiryDate,
      lastRenewalDate: new Date(),
      paymentId: paymentData.transactionId,
      updatedAt: serverTimestamp(),
    });

    return { success: true };
  } catch (error) {
    console.error('خطأ في تجديد الاشتراك:', error);
    throw error;
  }
}

/**
 * إلغاء الاشتراك
 */
export async function cancelSubscription(db, appId, userId, reason = '') {
  try {
    const subscriptionRef = doc(
      db,
      `artifacts/${appId}/public/data/subscriptions/${userId}`
    );

    await updateDoc(subscriptionRef, {
      status: SUBSCRIPTION_STATUSES.CANCELLED,
      centerId: appId,
      cancellationReason: reason,
      cancelledAt: new Date(),
      updatedAt: serverTimestamp(),
    });

    return { success: true };
  } catch (error) {
    console.error('خطأ في إلغاء الاشتراك:', error);
    throw error;
  }
}

/**
 * الحصول على جميع الاشتراكات المنتهية
 * بطريقة محسّنة بدون الحاجة إلى Composite Index
 */
export async function getExpiredSubscriptions(db, appId) {
  try {
    const now = new Date();
    const subscriptionsRef = collection(
      db,
      `artifacts/${appId}/public/data/subscriptions`
    );

    // نسترجع جميع الاشتراكات النشطة أولاً (بدون حقل التاريخ)
    // هذا لا يتطلب composite index
    const q = query(
      subscriptionsRef,
      where('status', '==', SUBSCRIPTION_STATUSES.ACTIVE)
    );

    const snapshot = await getDocs(q);
    
    // ثم نفلتر على جانب الكود (في الذاكرة)
    const expiredSubs = snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((sub) => {
        if (!sub.expiryDate) return false;
        const expiryDate = new Date(
          sub.expiryDate.seconds ? sub.expiryDate.seconds * 1000 : sub.expiryDate
        );
        return expiryDate < now;
      });

    return expiredSubs;
  } catch (error) {
    console.error('خطأ في الحصول على الاشتراكات المنتهية:', error);
    // لا نرمي الخطأ - نعود بمصفوفة فارغة لتجنب توقف التطبيق
    return [];
  }
}

/**
 * تحديث حالة الاشتراكات المنتهية تلقائياً
 */
export async function markExpiredSubscriptions(db, appId) {
  try {
    const expiredSubs = await getExpiredSubscriptions(db, appId);
    
    if (expiredSubs.length === 0) {
      return { success: true, markedCount: 0 };
    }

    const batch = writeBatch(db);

    expiredSubs.forEach((sub) => {
      const subscriptionRef = doc(
        db,
        `artifacts/${appId}/public/data/subscriptions/${sub.id}`
      );
      batch.update(subscriptionRef, {
        status: SUBSCRIPTION_STATUSES.EXPIRED,
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return { success: true, markedCount: expiredSubs.length };
  } catch (error) {
    console.error('خطأ في تحديث الاشتراكات المنتهية:', error);
    // لا نرمي الخطأ - نعود برد ناجح لتجنب توقف التطبيق
    return { success: false, markedCount: 0 };
  }
}

/**
 * حفظ سجل الدفع
 */
export async function savePaymentRecord(db, appId, userId, paymentData) {
  try {
    const paymentRef = doc(
      db,
      `artifacts/${appId}/public/data/payments/${paymentData.transactionId}`
    );

    await setDoc(paymentRef, {
      centerId: appId,
      userId,
      planId: paymentData.planId,
      amount: paymentData.amount,
      status: paymentData.status,
      method: 'paymob',
      orderId: paymentData.orderId,
      createdAt: serverTimestamp(),
    });

    return { success: true };
  } catch (error) {
    console.error('خطأ في حفظ سجل الدفع:', error);
    throw error;
  }
}
