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
 */
export async function getExpiredSubscriptions(db, appId) {
  try {
    const now = new Date();
    const subscriptionsRef = collection(
      db,
      `artifacts/${appId}/public/data/subscriptions`
    );

    const q = query(
      subscriptionsRef,
      where('status', '==', SUBSCRIPTION_STATUSES.ACTIVE),
      where('expiryDate', '<', now)
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
    console.error('خطأ في الحصول على الاشتراكات المنتهية:', error);
    throw error;
  }
}

/**
 * تحديث حالة الاشتراكات المنتهية تلقائياً
 */
export async function markExpiredSubscriptions(db, appId) {
  try {
    const expiredSubs = await getExpiredSubscriptions(db, appId);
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

    if (expiredSubs.length > 0) {
      await batch.commit();
    }

    return { success: true, markedCount: expiredSubs.length };
  } catch (error) {
    console.error('خطأ في تحديث الاشتراكات المنتهية:', error);
    throw error;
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
