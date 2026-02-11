/**
 * Subscription.jsx
 * صفحة الاشتراك - عرض الباقات والدفع
 * محسّنة من حيث التصميم والمظهر والشكل
 */

import React, { useState, useEffect } from 'react';
import './Subscription.css';
import {
  CreditCard,
  Check,
  Zap,
  ArrowRight,
  Loader2,
  AlertCircle,
  X,
  Sparkles,
  TrendingUp,
  Shield,
  Clock,
  ChevronDown,
  Star,
  Users,
  Gauge,
} from 'lucide-react';
import { SUBSCRIPTION_PLANS, SUBSCRIPTION_STATUSES } from '../utils/subscriptions/constants';
import {
  getPlanDetails,
  isSubscriptionValid,
  getSubscriptionStatus,
  formatPrice,
  calculateSavings,
} from '../utils/subscriptions/subscriptionManager';
import { createPaymentOrder } from '../utils/subscriptions/paymobService';

export default function Subscription({
  subscription,
  appId,
  userId,
  userEmail,
  userPhone,
  onSubscriptionUpdate,
  onClose,
}) {
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [expandedFAQ, setExpandedFAQ] = useState(null);

  const subStatus = subscription ? getSubscriptionStatus(subscription) : null;
  const currentPlan = subscription ? getPlanDetails(subscription.planId) : null;

  /**
   * معالج الاشتراك
   */
  const handleSubscribe = async (planId) => {
    setError(null);
    setSuccess(null);
    setLoading(true);
    setSelectedPlan(planId);

    try {
      const plan = SUBSCRIPTION_PLANS[planId];
      if (!plan) {
        throw new Error('الخطة غير موجودة');
      }

      // إنشاء طلب دفع
      const paymentResult = await createPaymentOrder({
        appId,
        userId,
        planId,
        amount: plan.price,
        customerEmail: userEmail,
        customerPhone: userPhone,
      });

      if (!paymentResult.success) {
        throw new Error(paymentResult.error || 'فشل إنشاء طلب الدفع');
      }

      // تحويل المستخدم إلى صفحة الدفع
      setSuccess(
        'جاري تحويلك إلى صفحة الدفع الآمنة... يرجى عدم إغلاق هذه النافذة.'
      );

      // حفظ بيانات الطلب مؤقتاً في sessionStorage
      sessionStorage.setItem(
        'pendingPayment',
        JSON.stringify({
          appId,
          userId,
          planId,
          orderId: paymentResult.orderId,
          paymentKey: paymentResult.paymentKey,
          timestamp: Date.now(),
        })
      );

      // الانتظار قليلاً قبل التحويل
      setTimeout(() => {
        // فتح الدفع في نافذة جديدة بدلاً من window.location.href
        window.open(paymentResult.paymentUrl, 'PaymobPayment', 'width=800,height=600');
      }, 1000);
    } catch (err) {
      console.error('خطأ في الاشتراك:', err);
      setError(err.message || 'حدث خطأ في الاشتراك. يرجى المحاولة لاحقاً.');
      setLoading(false);
      setSelectedPlan(null);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 dark:from-slate-950 dark:via-gray-900 dark:to-gray-800 p-4 md:p-6 relative overflow-hidden">
      {/* خلفية زخرفية متقدمة */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {/* كرات متدرجة متحركة */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-400 rounded-full mix-blend-multiply filter blur-3xl opacity-10 dark:opacity-5 animate-pulse"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-indigo-400 rounded-full mix-blend-multiply filter blur-3xl opacity-10 dark:opacity-5 animate-pulse" style={{animationDelay: '1s'}}></div>
        
        {/* عناصر زخرفية دوارة */}
        <div className="absolute top-20 right-20 w-32 h-32 border-2 border-blue-200 dark:border-blue-800 rounded-full opacity-20 animate-spin" style={{animationDuration: '20s'}}></div>
        <div className="absolute bottom-20 right-1/4 w-24 h-24 border-2 border-indigo-200 dark:border-indigo-800 rounded-full opacity-15" style={{animation: 'rotatePlane 15s linear infinite'}}></div>
      </div>

      {/* المحتوى */}
      <div className="relative z-10">
        {/* رأس الصفحة محسّن */}
        <div className="mb-12">
          <div className="flex justify-between items-start mb-8">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-3 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg">
                  <Sparkles className="w-6 h-6 text-white" />
                </div>
                <h1 className="text-4xl md:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400">
                  خطط الاشتراك
                </h1>
              </div>
              <p className="text-gray-600 dark:text-gray-300 text-lg ml-4">
                اختر الخطة المناسبة لاحتياجاتك واستمتع بجميع المميزات والمزايا الحصرية
              </p>
            </div>
            {onClose && (
              <button
                onClick={onClose}
                className="p-3 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-all duration-300 hover:scale-110 active:scale-95"
              >
                <X className="w-6 h-6 text-gray-600 dark:text-gray-400" />
              </button>
            )}
          </div>

          {/* حالة الاشتراك الحالية - محسّن */}
          {subscription && subStatus && (
            <div
              className={`p-6 rounded-2xl backdrop-blur-sm border-2 transition-all duration-300 ${
                subStatus.isActive
                  ? 'bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/30 dark:to-emerald-900/20 border-green-400 dark:border-green-600 shadow-lg shadow-green-200/50 dark:shadow-green-900/30'
                  : 'bg-gradient-to-br from-red-50 to-rose-50 dark:from-red-900/30 dark:to-rose-900/20 border-red-400 dark:border-red-600 shadow-lg shadow-red-200/50 dark:shadow-red-900/30'
              }`}
            >
              <div className="flex justify-between items-start">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <div className={`p-2 rounded-lg ${subStatus.isActive ? 'bg-green-200 dark:bg-green-800' : 'bg-red-200 dark:bg-red-800'}`}>
                      {subStatus.isActive ? (
                        <Check className="w-5 h-5 text-green-700 dark:text-green-300" />
                      ) : (
                        <AlertCircle className="w-5 h-5 text-red-700 dark:text-red-300" />
                      )}
                    </div>
                    <h3
                      className={`text-xl font-bold ${
                        subStatus.isActive
                          ? 'text-green-800 dark:text-green-200'
                          : 'text-red-800 dark:text-red-200'
                      }`}
                    >
                      {subStatus.isActive ? 'اشتراك نشط وفعال' : 'انتهى الاشتراك'}
                    </h3>
                  </div>
                  <div className={`ml-12 ${subStatus.isActive ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}`}>
                    <p className="font-semibold">{currentPlan?.name}</p>
                    {subStatus.daysRemaining > 0 && (
                      <p className="text-sm mt-1 flex items-center gap-1">
                        <Clock className="w-4 h-4" />
                        متبقي <span className="font-bold">{subStatus.daysRemaining}</span> يوم
                      </p>
                    )}
                  </div>
                </div>
                <span
                  className={`px-4 py-2 rounded-full text-sm font-bold flex items-center gap-2 ${
                    subStatus.isActive
                      ? 'bg-green-200 dark:bg-green-800 text-green-800 dark:text-green-200'
                      : 'bg-red-200 dark:bg-red-800 text-red-800 dark:text-red-200'
                  }`}
                >
                  <Gauge className="w-4 h-4" />
                  {subStatus.status === SUBSCRIPTION_STATUSES.ACTIVE ? 'نشط' : 'منتهي'}
                </span>
              </div>
            </div>
          )}

          {/* رسائل الخطأ والنجاح - محسّنة */}
          {error && (
            <div className="mt-6 p-5 bg-gradient-to-r from-red-50 to-rose-50 dark:from-red-900/30 dark:to-rose-900/20 border-2 border-red-300 dark:border-red-700 rounded-2xl backdrop-blur-sm shadow-lg shadow-red-200/50 dark:shadow-red-900/30">
              <div className="flex gap-4">
                <div className="p-2 bg-red-200 dark:bg-red-800 rounded-lg flex-shrink-0">
                  <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-300" />
                </div>
                <p className="text-red-800 dark:text-red-200 font-medium">{error}</p>
              </div>
            </div>
          )}

          {success && (
            <div className="mt-6 p-5 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/30 dark:to-emerald-900/20 border-2 border-green-300 dark:border-green-700 rounded-2xl backdrop-blur-sm shadow-lg shadow-green-200/50 dark:shadow-green-900/30">
              <div className="flex gap-4">
                <div className="p-2 bg-green-200 dark:bg-green-800 rounded-lg flex-shrink-0">
                  <Check className="w-5 h-5 text-green-600 dark:text-green-300" />
                </div>
                <p className="text-green-800 dark:text-green-200 font-medium">{success}</p>
              </div>
            </div>
          )}
        </div>

        {/* عرض الخطط - محسّن */}
        <div className="grid md:grid-cols-3 gap-8 max-w-7xl mx-auto mb-16">
          {Object.entries(SUBSCRIPTION_PLANS).map(([key, plan], idx) => (
            <div
              key={key}
              className={`subscription-card relative rounded-2xl overflow-hidden transition-all duration-500 group ${
                plan.popular
                  ? 'ring-3 ring-blue-500 shadow-2xl transform md:scale-105 md:-translate-y-4'
                  : 'border-2 border-gray-200 dark:border-gray-700 shadow-xl'
              } ${
                'bg-white dark:bg-gray-800 hover:shadow-2xl hover:border-blue-300 dark:hover:border-blue-600'
              }`}
              style={{
                animation: plan.popular ? 'float 3s ease-in-out infinite' : 'none'
              }}
            >
              {/* طبقة خلفية متدرجة ديناميكية */}
              <div className={`absolute inset-0 ${plan.popular ? 'bg-gradient-to-br from-blue-500/5 via-indigo-500/3 to-purple-500/5' : 'bg-gradient-to-br from-gray-50/50 to-gray-100/50 dark:from-gray-800/50 dark:to-gray-700/50'} group-hover:from-blue-500/10 dark:group-hover:from-blue-500/5 transition-all duration-500`}></div>

              {/* خط ضوئي متحرك على الحافة */}
              <div className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none">
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-white to-transparent"></div>
              </div>

              {/* شارة البرنامج الشهير */}
              {plan.popular && (
                <div className="absolute top-0 right-0 bg-gradient-to-r from-blue-500 via-blue-600 to-indigo-600 text-white px-6 py-2 rounded-bl-2xl flex items-center gap-2 shadow-lg transform transition-transform duration-300 group-hover:translate-x-1">
                  <Zap className="w-5 h-5" />
                  <span className="text-sm font-bold">الخطة الأفضل</span>
                </div>
              )}

              {/* شارة التوفير */}
              {plan.badge && (
                <div className="absolute top-14 right-0 bg-gradient-to-r from-amber-400 to-orange-500 text-white px-5 py-1.5 text-xs font-bold shadow-lg">
                  {plan.badge}
                </div>
              )}

              {/* محتوى الخطة */}
              <div className="p-8 pt-16 relative z-10">
                {/* أيقونة الخطة */}
                <div className={`w-14 h-14 rounded-xl p-3 mb-4 flex items-center justify-center group-hover:scale-125 transition-all duration-300 ${
                  plan.popular 
                    ? 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-500/50 group-hover:shadow-xl group-hover:shadow-blue-500/75 group-hover:animate-pulse' 
                    : 'bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-600 text-gray-700 dark:text-gray-200 group-hover:from-blue-200 dark:group-hover:from-blue-700 group-hover:to-blue-300 dark:group-hover:to-blue-600'
                }`}>
                  {idx === 0 && <CreditCard className="w-full h-full group-hover:animate-spin" style={{animationDuration: '1s'}} />}
                  {idx === 1 && <TrendingUp className="w-full h-full group-hover:animate-bounce" />}
                  {idx === 2 && <Star className="w-full h-full" style={{animation: 'rotateIcon 1s ease-in-out'}} />}
                </div>

                {/* اسم الخطة */}
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-3">
                  {plan.name}
                </h3>

                {/* السعر */}
                <div className="mb-8">
                  <div className="flex items-baseline gap-1 mb-2">
                    <span className="text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400">
                      {plan.priceDisplay}
                    </span>
                    <span className="text-gray-600 dark:text-gray-400 text-sm">EGP</span>
                  </div>
                  <p className="text-gray-600 dark:text-gray-400 text-sm font-medium">
                    {plan.months === 1 ? 'شهر واحد' : `لمدة ${plan.months} أشهر`}
                  </p>

                  {/* السعر الشهري */}
                  {plan.months > 1 && (
                    <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                      <p className="text-blue-700 dark:text-blue-300 text-xs">
                        <span className="font-bold">{formatPrice(plan.price / plan.months)}</span> فقط كل شهر
                      </p>
                    </div>
                  )}
                </div>

                {/* المميزات */}
                <ul className="space-y-4 mb-10">
                  {plan.features.map((feature, idx) => (
                    <li key={idx} className="flex items-start text-gray-700 dark:text-gray-300 group/item hover:text-gray-900 dark:hover:text-gray-100 transition-colors duration-300">
                      <div className="p-1.5 bg-gradient-to-r from-green-400 to-emerald-500 rounded-full mr-3 mt-0.5 flex-shrink-0 transform transition-all duration-300 group-hover/item:scale-125 group-hover/item:shadow-lg group-hover/item:shadow-green-500/50">
                        <Check className="w-4 h-4 text-white" />
                      </div>
                      <span className="text-sm font-medium group-hover/item:font-semibold">{feature}</span>
                    </li>
                  ))}
                </ul>

                {/* زر الاشتراك */}
                <button
                  onClick={() => handleSubscribe(key)}
                  disabled={loading && selectedPlan === key}
                className={`subscription-button btn-transition w-full py-3.5 rounded-xl font-bold transition-all duration-300 flex items-center justify-center gap-2 transform hover:scale-105 active:scale-95 relative group ${
                  plan.popular
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-lg shadow-blue-500/50 hover:shadow-xl hover:shadow-blue-500/70'
                    : 'bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-900 dark:text-white border-2 border-transparent hover:border-blue-500'
                } ${loading && selectedPlan === key ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {/* خط متحرك خلف النص */}
                <span className="absolute inset-0 rounded-xl bg-gradient-to-r from-transparent via-white to-transparent opacity-0 group-hover:opacity-20 group-hover:animate-pulse"></span>
                
                <span className="relative flex items-center justify-center gap-2">
                  {loading && selectedPlan === key ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      جاري المعالجة...
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-5 h-5 transition-transform group-hover:rotate-12" />
                      ابدأ الآن
                    </>
                  )}
                </span>
              </button>

              {/* علامة الخطة الحالية */}
              {subscription?.planId === key && subscription?.status === SUBSCRIPTION_STATUSES.ACTIVE && (
                <div className="mt-4 p-4 bg-gradient-to-r from-green-100 to-emerald-100 dark:from-green-900/40 dark:to-emerald-900/40 rounded-xl text-center border-2 border-green-300 dark:border-green-700">
                  <p className="text-green-800 dark:text-green-200 text-sm font-bold flex items-center justify-center gap-2">
                    <Check className="w-5 h-5" />
                    هذه خطتك الحالية
                  </p>
                </div>
              )}
              </div>
            </div>
          ))}
        </div>

        {/* قسم المقارنة */}
        <div className="max-w-6xl mx-auto mb-16">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-3">
              مقارنة شاملة للميزات
            </h2>
            <p className="text-gray-600 dark:text-gray-400">
              اختر الخطة التي تناسب احتياجاتك بشكل أفضل
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl shadow-xl border-2 border-gray-200 dark:border-gray-700">
            <table className="w-full">
              <thead>
                <tr className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/30 dark:to-indigo-900/30 border-b-2 border-gray-200 dark:border-gray-700">
                  <th className="px-6 py-4 text-right text-gray-900 dark:text-white font-bold">الميزة</th>
                  {Object.entries(SUBSCRIPTION_PLANS).map(([key, plan]) => (
                    <th key={key} className="px-6 py-4 text-center text-gray-900 dark:text-white font-bold">
                      <div className="text-sm text-gray-600 dark:text-gray-400 font-normal">{plan.name}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {[
                  { feature: 'إدارة الطلاب', plans: [true, true, true] },
                  { feature: 'التقارير الأساسية', plans: [true, true, true] },
                  { feature: 'التقارير المتقدمة', plans: [false, true, true] },
                  { feature: 'جدولة الجلسات', plans: [false, true, true] },
                  { feature: 'إدارة المالية', plans: [false, true, true] },
                  { feature: 'النسخ الاحتياطية التلقائية', plans: [false, false, true] },
                  { feature: 'الدعم الأولوي', plans: [false, false, true] },
                ].map((row, idx) => (
                  <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-colors">
                    <td className="px-6 py-4 text-gray-900 dark:text-white font-medium">{row.feature}</td>
                    {row.plans.map((available, planIdx) => (
                      <td key={planIdx} className="px-6 py-4 text-center">
                        {available ? (
                          <div className="flex justify-center">
                            <div className="p-2 bg-green-100 dark:bg-green-900/30 rounded-lg">
                              <Check className="w-5 h-5 text-green-600 dark:text-green-400" />
                            </div>
                          </div>
                        ) : (
                          <div className="flex justify-center">
                            <div className="p-2 bg-gray-100 dark:bg-gray-700 rounded-lg">
                              <X className="w-5 h-5 text-gray-400 dark:text-gray-500" />
                            </div>
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* قسم الأسئلة الشائعة - محسّن */}
        <div className="max-w-5xl mx-auto mb-16">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 mb-4">
              <div className="p-2 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white">
                الأسئلة الشائعة
              </h2>
            </div>
            <p className="text-gray-600 dark:text-gray-400 text-lg">
              إجابات على أهم الأسئلة التي تشغل بالك
            </p>
          </div>

          <div className="space-y-4">
            {[
              {
                q: 'هل يمكنني تغيير الخطة لاحقاً؟',
                a: 'نعم، يمكنك الترقية أو التنزيل في أي وقت. سيتم احتساب الفرق بشكل نسبي في فاتورتك التالية.',
              },
              {
                q: 'هل هناك فترة تجربة مجانية؟',
                a: 'يمكنك استخدام النسخة المجانية المحدودة من البرنامج. للوصول الكامل إلى جميع المميزات، اشترك في إحدى الخطط المدفوعة.',
              },
              {
                q: 'ماذا يحدث عند انتهاء الاشتراك؟',
                a: 'يتحول النظام إلى وضع العرض فقط - يمكنك عرض بيانات الطلاب لكن لا يمكنك إضافة أو تعديل. جميع بيانات تبقى محفوظة وآمنة وجاهزة للاستخدام عند التجديد.',
              },
              {
                q: 'هل الدفع آمن؟',
                a: 'نعم تماماً! نستخدم بوابة Paymob الموثوقة والآمنة للدفع بالجنيه المصري. جميع المعاملات مشفرة وآمنة 100%.',
              },
              {
                q: 'كيف يمكنني الدعم والمساعدة؟',
                a: 'يمكنك التواصل معنا عبر البريد الإلكتروني أو عبر الدعم المدمج في التطبيق. يتمتع المشتركون بالخطط المدفوعة بأولوية عالية في الرد.',
              },
            ].map((faq, idx) => (
              <div
                key={idx}
                className="faq-item rounded-xl overflow-hidden border-2 border-gray-200 dark:border-gray-700 hover:border-blue-300 dark:hover:border-blue-600 transition-all duration-300 shadow-md hover:shadow-lg"
              >
                <button
                  onClick={() => setExpandedFAQ(expandedFAQ === idx ? null : idx)}
                  className="w-full p-6 bg-gradient-to-r from-white to-gray-50 dark:from-gray-800 dark:to-gray-800 hover:from-blue-50 dark:hover:from-gray-750 transition-all duration-300 text-right flex items-center justify-between gap-4 group"
                >
                  <div className="flex items-start gap-4 flex-1">
                    <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex-shrink-0 mt-0.5 group-hover:bg-blue-200 dark:group-hover:bg-blue-800/50 transition-all duration-300 group-hover:scale-110">
                      <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400 group-hover:animate-spin" style={{animationDuration: '0.6s'}} />
                    </div>
                    <h4 className="font-bold text-gray-900 dark:text-white text-lg text-right group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors duration-300">
                      {faq.q}
                    </h4>
                  </div>
                  <ChevronDown
                    className={`w-6 h-6 text-blue-600 dark:text-blue-400 flex-shrink-0 transition-all duration-300 group-hover:scale-125 ${
                      expandedFAQ === idx ? 'transform rotate-180' : ''
                    }`}
                  />
                </button>

                {expandedFAQ === idx && (
                  <div className="px-6 py-5 border-t-2 border-gray-200 dark:border-gray-700 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/10 dark:to-indigo-900/10" style={{animation: 'slideInUp 0.3s ease-out'}}>
                    <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-right" style={{animation: 'fadeInScale 0.4s ease-out'}}>
                      {faq.a}
                    </p>
                    {/* عنصر زخرفي أسفل النص */}
                    <div className="mt-4 pt-4 border-t border-blue-200 dark:border-blue-800">
                      <div className="flex justify-end gap-2 opacity-30">
                        {[1, 2, 3].map((i) => (
                          <div key={i} className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" style={{animationDelay: `${i * 0.15}s`}}></div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* قسم ضمان الرضا - محسّن */}
        <div className="max-w-5xl mx-auto mb-12">
          <div className="p-8 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20 rounded-2xl border-2 border-amber-200 dark:border-amber-700 shadow-xl relative overflow-hidden">
            {/* خلفية زخرفية */}
            <div className="absolute inset-0 opacity-30">
              <div className="absolute top-0 right-0 w-40 h-40 bg-amber-300 rounded-full mix-blend-multiply filter blur-3xl opacity-20"></div>
            </div>

            <div className="relative z-10 text-center">
              <div className="flex justify-center mb-4">
                <div className="p-3 bg-gradient-to-br from-amber-400 to-orange-500 rounded-full">
                  <Shield className="w-8 h-8 text-white" />
                </div>
              </div>
              <h3 className="text-2xl md:text-3xl font-bold text-amber-900 dark:text-amber-100 mb-3">
                ✨ ضمان الرضا 100%
              </h3>
              <p className="text-amber-800 dark:text-amber-200 text-lg mb-3">
                إذا لم تكن راضياً تماماً عن خدمتنا، يمكنك طلب استرجاع أموالك بالكامل خلال 30 يوم بدون أسئلة
              </p>
              <div className="flex justify-center gap-4 mt-4 flex-wrap">
                <div className="inline-flex items-center gap-2 bg-white dark:bg-gray-800 px-4 py-2 rounded-lg">
                  <Check className="w-5 h-5 text-green-500" />
                  <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">بدون تعقيدات</span>
                </div>
                <div className="inline-flex items-center gap-2 bg-white dark:bg-gray-800 px-4 py-2 rounded-lg">
                  <Check className="w-5 h-5 text-green-500" />
                  <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">بدون أسئلة</span>
                </div>
                <div className="inline-flex items-center gap-2 bg-white dark:bg-gray-800 px-4 py-2 rounded-lg">
                  <Check className="w-5 h-5 text-green-500" />
                  <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">سريع وسهل</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* قسم النسخة المجانية */}
        <div className="max-w-5xl mx-auto mb-12">
          <div className="p-8 bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900/20 dark:to-pink-900/20 rounded-2xl border-2 border-purple-200 dark:border-purple-700 shadow-xl">
            <div className="grid md:grid-cols-2 gap-8 items-center">
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <div className="p-2 bg-gradient-to-br from-purple-500 to-pink-500 rounded-lg">
                    <Users className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="text-2xl font-bold text-purple-900 dark:text-purple-100">
                    نسخة مجانية محدودة
                  </h3>
                </div>
                <p className="text-purple-800 dark:text-purple-200 mb-6 leading-relaxed">
                  جرب النظام مجاناً قبل الاشتراك. احصل على إمكانية إضافة حتى 20 طالب والتقارير الأساسية.
                </p>
                <ul className="space-y-3">
                  {['إضافة حتى 20 طالب', 'التقارير الأساسية', 'إدارة الحضور', 'بلا حد زمني'].map((item) => (
                    <li key={item} className="flex items-center gap-3 text-purple-800 dark:text-purple-200">
                      <Check className="w-5 h-5 text-pink-500 flex-shrink-0" />
                      <span className="font-medium">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="bg-white dark:bg-gray-800 p-8 rounded-xl shadow-lg border-2 border-purple-200 dark:border-purple-700">
                <TrendingUp className="w-12 h-12 text-purple-500 mb-4" />
                <p className="text-gray-700 dark:text-gray-300 text-center font-medium">
                  ابدأ بالنسخة المجانية الآن واكتشف قوة النظام قبل الانتقال إلى خطة مدفوعة
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
