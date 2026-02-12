/**
 * useSubscription Hook
 * إدارة حالة الاشتراك والتحقق من الصلاحيات
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getSubscription,
  updateSubscriptionStatus,
  markExpiredSubscriptions,
} from '../utils/subscriptions/firebaseSubscriptions';
import {
  isSubscriptionValid,
  getSubscriptionStatus,
  isExpiringsoon,
} from '../utils/subscriptions/subscriptionManager';
import { SUBSCRIPTION_CHECK_INTERVALS } from '../utils/subscriptions/constants';

export function useSubscription(db, appId, userId) {
  const [subscription, setSubscription] = useState(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const checkTimerRef = useRef(null);

  // جلب الاشتراك الحالي
  const fetchSubscription = useCallback(async () => {
    try {
      setIsLoading(true);
      const sub = await getSubscription(db, appId, userId);
      setSubscription(sub);

      if (sub) {
        const status = getSubscriptionStatus(sub);
        setSubscriptionStatus(status);

        // تحديث حالة الاشتراك إذا كان منتهياً
        if (!status.isActive && sub.status !== 'expired') {
          try {
            await updateSubscriptionStatus(db, appId, userId, 'expired');
          } catch (updateErr) {
            // تجاهل أخطاء التحديث - قد تكون متعلقة بالفهرس
            console.warn('Warning updating subscription status:', updateErr.message);
          }
        }
      }

      setError(null);
    } catch (err) {
      // تجاهل أخطاء الفهرس بأمان
      if (err.code === 'failed-precondition' || err.message?.includes('index')) {
        console.warn('⚠️ Database index not ready, retrying later');
        setError(null);
      } else {
        console.error('Error fetching subscription:', err);
        setError(err.message);
      }
    } finally {
      setIsLoading(false);
    }
  }, [db, appId, userId]);

  // التحقق الدوري من صلاحية الاشتراك
  useEffect(() => {
    // الفحص الأولي
    fetchSubscription();

    // الفحص الدوري
    checkTimerRef.current = setInterval(() => {
      fetchSubscription();
    }, SUBSCRIPTION_CHECK_INTERVALS.PERIODIC_CHECK);

    return () => {
      if (checkTimerRef.current) {
        clearInterval(checkTimerRef.current);
      }
    };
  }, [fetchSubscription]);

  // تحديث الاشتراكات المنتهية تلقائياً
  useEffect(() => {
    const updateExpired = async () => {
      try {
        await markExpiredSubscriptions(db, appId);
      } catch (err) {
        // تجاهل أخطاء الفهرس بأمان
        if (err.code === 'failed-precondition' || err.message?.includes('index')) {
          // لا تسجل الخطأ - فهذا متوقع إذا لم يكن الفهرس موجوداً
        } else {
          console.error('Error marking expired subscriptions:', err);
        }
      }
    };

    updateExpired();
    const timer = setInterval(updateExpired, SUBSCRIPTION_CHECK_INTERVALS.PERIODIC_CHECK * 2);

    return () => clearInterval(timer);
  }, [db, appId]);

  return {
    subscription,
    subscriptionStatus,
    isLoading,
    error,
    isActive: subscriptionStatus?.isActive || false,
    refreshSubscription: fetchSubscription,
    isExpiringSoon: subscription ? isExpiringsoon(subscription) : false,
  };
}
