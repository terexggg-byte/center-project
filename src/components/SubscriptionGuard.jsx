/**
 * SubscriptionGuard
 * مكون يمنع أي عمليات كتابة عند انتهاء الاشتراك
 */

import React from 'react';
import { AlertTriangle, Lock } from 'lucide-react';

export function withSubscriptionGuard(Component) {
  return function SubscriptionGuardedComponent({ isSubscriptionActive, ...props }) {
    if (!isSubscriptionActive) {
      return (
        <div className="relative">
          <div className="absolute inset-0 bg-gradient-to-b from-transparent to-gray-900 opacity-75 rounded-lg z-10 pointer-events-none"></div>
          <div
            className="absolute inset-0 flex items-center justify-center z-20"
            style={{ pointerEvents: 'auto' }}
          >
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-2xl p-6 max-w-sm text-center">
              <Lock className="w-12 h-12 mx-auto mb-4 text-red-500" />
              <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
                النظام مقفول
              </h3>
              <p className="text-gray-600 dark:text-gray-400">
                لقد انتهى اشتراكك. يرجى تجديد الاشتراك للمتابعة.
              </p>
            </div>
          </div>
          <div className="opacity-50 pointer-events-none">
            <Component {...props} isSubscriptionActive={true} />
          </div>
        </div>
      );
    }

    return <Component {...props} isSubscriptionActive={isSubscriptionActive} />;
  };
}

/**
 * مكون تنبيه الاشتراك
 */
export function SubscriptionAlert({ status, daysRemaining, onRenew }) {
  if (status === 'active' && daysRemaining > 7) {
    return null; // لا تعرض شيء إذا كان الاشتراك سارياً
  }

  let alertConfig = null;

  if (status === 'expired') {
    alertConfig = {
      type: 'error',
      icon: AlertTriangle,
      title: '❌ انتهى الاشتراك',
      message: 'اشتراكك انتهى. النظام الآن في وضع العرض فقط. لا يمكنك إجراء أي تعديلات.',
      bgColor: 'bg-red-50 dark:bg-red-900/20',
      textColor: 'text-red-800 dark:text-red-200',
      borderColor: 'border-red-200 dark:border-red-800',
    };
  } else if (status === 'active' && daysRemaining <= 7 && daysRemaining > 0) {
    alertConfig = {
      type: 'warning',
      icon: AlertTriangle,
      title: '⏰ الاشتراك سينتهي قريباً',
      message: `اشتراكك سينتهي بعد ${daysRemaining} أيام. جدد الآن لتجنب انقطاع الخدمة.`,
      bgColor: 'bg-yellow-50 dark:bg-yellow-900/20',
      textColor: 'text-yellow-800 dark:text-yellow-200',
      borderColor: 'border-yellow-200 dark:border-yellow-800',
    };
  } else if (status === 'pending') {
    alertConfig = {
      type: 'info',
      icon: AlertTriangle,
      title: '⏳ جاري معالجة الدفع',
      message: 'يرجى الانتظار بينما يتم معالجة اشتراكك...',
      bgColor: 'bg-blue-50 dark:bg-blue-900/20',
      textColor: 'text-blue-800 dark:text-blue-200',
      borderColor: 'border-blue-200 dark:border-blue-800',
    };
  }

  if (!alertConfig) return null;

  const IconComponent = alertConfig.icon;

  return (
    <div
      className={`${alertConfig.bgColor} border-l-4 ${alertConfig.borderColor} p-4 mb-4 rounded`}
    >
      <div className="flex items-start">
        <IconComponent className={`w-5 h-5 mt-0.5 mr-3 flex-shrink-0 ${alertConfig.textColor}`} />
        <div className={alertConfig.textColor}>
          <h3 className="font-bold mb-1">{alertConfig.title}</h3>
          <p className="text-sm mb-3">{alertConfig.message}</p>
          {(status === 'expired' || (status === 'active' && daysRemaining <= 7)) && onRenew && (
            <button
              onClick={onRenew}
              className="inline-block bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded text-sm font-semibold transition"
            >
              تجديد الاشتراك الآن
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * حماية الزر من التعديل عند انتهاء الاشتراك
 */
export function ProtectedButton({
  isSubscriptionActive,
  disabled = false,
  children,
  title = 'الاشتراك انتهى - تجديد الاشتراك لاستخدام هذه الميزة',
  ...props
}) {
  const isDisabled = disabled || !isSubscriptionActive;

  return (
    <button
      {...props}
      disabled={isDisabled}
      title={!isSubscriptionActive ? title : ''}
      className={`${props.className || ''} ${
        isDisabled ? 'opacity-50 cursor-not-allowed' : ''
      }`}
    >
      {children}
    </button>
  );
}

/**
 * حماية الإدخال من التعديل عند انتهاء الاشتراك
 */
export function ProtectedInput({
  isSubscriptionActive,
  readOnly = false,
  ...props
}) {
  return (
    <input
      {...props}
      readOnly={readOnly || !isSubscriptionActive}
      disabled={!isSubscriptionActive || props.disabled}
      className={`${props.className || ''} ${
        !isSubscriptionActive ? 'opacity-50 cursor-not-allowed bg-gray-100 dark:bg-gray-900' : ''
      }`}
    />
  );
}
