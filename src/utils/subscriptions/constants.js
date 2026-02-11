/**
 * نظام الاشتراكات - الثوابت
 * تعريفات الباقات والأسعار والحالات
 */

export const SUBSCRIPTION_PLANS = {
  MONTHLY: {
    id: 'monthly',
    name: 'الخطة الشهرية',
    nameEn: 'Monthly',
    months: 1,
    price: 29900, // بالقروش (299 جنيه)
    priceDisplay: '299 جنيه',
    features: [
      'إدارة كاملة للطلاب',
      'تسجيل الحضور',
      'إدارة المدفوعات',
      'الجداول الزمنية',
      'التقارير الأساسية',
    ],
    badge: null,
    popular: false,
  },
  SEMI_ANNUAL: {
    id: 'semi_annual',
    name: 'الخطة نصف سنوية',
    nameEn: '6 Months',
    months: 6,
    price: 149500, // بالقروش (1495 جنيه) - توفير 25%
    priceDisplay: '1,495 جنيه',
    features: [
      'كل مميزات الخطة الشهرية',
      'توفير 25%',
      'دعم أولوي',
      'التقارير المتقدمة',
      'النسخ الاحتياطية التلقائية',
    ],
    badge: 'توفير 25%',
    popular: true,
  },
  ANNUAL: {
    id: 'annual',
    name: 'الخطة السنوية',
    nameEn: 'Yearly',
    months: 12,
    price: 269900, // بالقروش (2699 جنيه) - توفير 25%
    priceDisplay: '2,699 جنيه',
    features: [
      'كل مميزات الخطة الشهرية',
      'توفير 50%',
      'دعم VIP 24/7',
      'تقارير متقدمة غير محدودة',
      'النسخ الاحتياطية اليومية',
      'الوصول إلى الميزات الجديدة مبكراً',
    ],
    badge: 'توفير 50%',
    popular: false,
  },
};

export const SUBSCRIPTION_STATUSES = {
  ACTIVE: 'active',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled',
  PENDING: 'pending',
  PAYMENT_FAILED: 'payment_failed',
};

export const PAYMENT_STATUSES = {
  PENDING: 'pending',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
};

// فترات الكشف عن انتهاء الاشتراك (ميلي ثانية)
export const SUBSCRIPTION_CHECK_INTERVALS = {
  INITIAL_CHECK: 5000, // 5 ثواني عند البداية
  PERIODIC_CHECK: 60000, // كل دقيقة
  RENEWAL_REMINDER: 7 * 24 * 60 * 60 * 1000, // 7 أيام قبل الانتهاء
};

// رسائل الاشتراك
export const SUBSCRIPTION_MESSAGES = {
  ACTIVE: {
    title: '✅ اشتراك نشط',
    description: 'نظامك نشط وجاهز للاستخدام',
    type: 'success',
  },
  EXPIRED: {
    title: '❌ انتهى الاشتراك',
    description: 'تم تحويل النظام إلى وضع العرض فقط. يرجى تجديد الاشتراك.',
    type: 'error',
  },
  EXPIRING_SOON: {
    title: '⏰ سينتهي الاشتراك قريباً',
    description: 'اشتراكك سينتهي بعد 7 أيام. جدد الآن لتجنب انقطاع الخدمة.',
    type: 'warning',
  },
  PENDING: {
    title: '⏳ جاري معالجة الدفع',
    description: 'يرجى الانتظار بينما يتم معالجة طلبك...',
    type: 'info',
  },
  PAYMENT_FAILED: {
    title: '❌ فشل الدفع',
    description: 'لم يتمكن من معالجة دفعتك. يرجى إعادة المحاولة.',
    type: 'error',
  },
};
