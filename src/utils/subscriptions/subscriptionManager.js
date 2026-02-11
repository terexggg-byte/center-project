/**
 * مدير الاشتراكات - منطق أساسي
 * التعامل مع التحقق من الاشتراكات والصلاحيات
 */

import { SUBSCRIPTION_PLANS, SUBSCRIPTION_STATUSES } from './constants';

/**
 * حساب تاريخ انتهاء الاشتراك
 */
export function calculateExpiryDate(startDate, planId) {
  const plan = SUBSCRIPTION_PLANS[planId];
  if (!plan) return null;

  const date = new Date(startDate);
  date.setMonth(date.getMonth() + plan.months);
  return date;
}

/**
 * التحقق من صلاحية الاشتراك
 */
export function isSubscriptionValid(subscription) {
  if (!subscription) return false;
  if (subscription.status !== SUBSCRIPTION_STATUSES.ACTIVE) return false;

  const now = new Date();
  const expiryDate = new Date(subscription.expiryDate);

  return expiryDate > now;
}

/**
 * الحصول على حالة الاشتراك
 */
export function getSubscriptionStatus(subscription) {
  if (!subscription) {
    return {
      status: SUBSCRIPTION_STATUSES.EXPIRED,
      message: 'لا يوجد اشتراك نشط',
      isActive: false,
    };
  }

  const now = new Date();
  const expiryDate = new Date(subscription.expiryDate);
  const daysRemaining = Math.ceil((expiryDate - now) / (1000 * 60 * 60 * 24));

  // تحديد الحالة
  let status = subscription.status;
  if (subscription.status === SUBSCRIPTION_STATUSES.ACTIVE && expiryDate <= now) {
    status = SUBSCRIPTION_STATUSES.EXPIRED;
  }

  return {
    status,
    message: getStatusMessage(status, daysRemaining),
    isActive: status === SUBSCRIPTION_STATUSES.ACTIVE && expiryDate > now,
    daysRemaining: Math.max(0, daysRemaining),
    expiryDate,
    planName: SUBSCRIPTION_PLANS[subscription.planId]?.name || 'غير معروف',
  };
}

/**
 * رسالة حالة الاشتراك
 */
export function getStatusMessage(status, daysRemaining) {
  switch (status) {
    case SUBSCRIPTION_STATUSES.ACTIVE:
      if (daysRemaining <= 0) return 'انتهى الاشتراك';
      if (daysRemaining <= 7) return `${daysRemaining} يوم متبقي`;
      return 'اشتراك نشط';
    case SUBSCRIPTION_STATUSES.EXPIRED:
      return 'انتهى الاشتراك';
    case SUBSCRIPTION_STATUSES.PENDING:
      return 'جاري معالجة الدفع';
    case SUBSCRIPTION_STATUSES.PAYMENT_FAILED:
      return 'فشل الدفع';
    case SUBSCRIPTION_STATUSES.CANCELLED:
      return 'تم إلغاء الاشتراك';
    default:
      return 'حالة غير معروفة';
  }
}

/**
 * التحقق من قرب انتهاء الاشتراك (7 أيام)
 */
export function isExpiringsoon(subscription) {
  if (!subscription || subscription.status !== SUBSCRIPTION_STATUSES.ACTIVE) {
    return false;
  }

  const now = new Date();
  const expiryDate = new Date(subscription.expiryDate);
  const daysRemaining = Math.ceil((expiryDate - now) / (1000 * 60 * 60 * 24));

  return daysRemaining > 0 && daysRemaining <= 7;
}

/**
 * الحصول على تفاصيل الخطة
 */
export function getPlanDetails(planId) {
  return SUBSCRIPTION_PLANS[planId] || null;
}

/**
 * قائمة جميع الخطط
 */
export function getAllPlans() {
  return Object.values(SUBSCRIPTION_PLANS);
}

/**
 * تنسيق السعر للعرض
 */
export function formatPrice(cents) {
  return `${(cents / 100).toLocaleString('ar-EG')} جنيه`;
}

/**
 * حساب الفرق بين السعر الأصلي والخصم
 */
export function calculateSavings(planId) {
  const plan = SUBSCRIPTION_PLANS[planId];
  if (!plan || plan.id === 'monthly') return 0;

  const monthlyPrice = SUBSCRIPTION_PLANS.MONTHLY.price;
  const totalMonthlyEquivalent = monthlyPrice * plan.months;
  const savings = totalMonthlyEquivalent - plan.price;

  return savings;
}
