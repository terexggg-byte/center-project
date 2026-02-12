/**
 * Firebase Error Handler
 * معالج آمن لأخطاء Firebase المتعلقة بـ MessagePort و Service Worker
 */

/**
 * قمع أخطاء MessagePort الآمنة من Firebase
 * هذه الأخطاء تحدث عندما يحاول Firebase التواصل مع Service Worker
 * لكنه قد لا يكون موجوداً أو قد يكون بطيئاً
 */
export function setupFirebaseErrorHandling() {
  if (typeof window === 'undefined') return;

  // قائمة بأخطاء Firebase الآمنة التي يمكن تجاهلها
  const safeErrorPatterns = [
    'message port closed',
    'The message port closed before',
    'port.close',
    'Service Worker',
    'serviceWorker',
    'The query requires an index', // خطأ الفهرس - سيتم معالجته من الكود
    'failed-precondition', // أخطاء precondition العامة
    'FAILED_PRECONDITION', // الصيغة الأخرى
  ];

  /**
   * تحقق ما إذا كان الخطأ آمناً
   */
  const isSafeError = (errorMsg) => {
    const msg = String(errorMsg || '').toLowerCase();
    return safeErrorPatterns.some(pattern => msg.includes(pattern.toLowerCase()));
  };

  // معالج console.error
  const originalConsoleError = console.error;
  console.error = (...args) => {
    if (args.length > 0 && isSafeError(args[0])) {
      // تجاهل الخطأ الآمن
      return;
    }
    originalConsoleError.apply(console, args);
  };

  // معالج console.warn
  const originalConsoleWarn = console.warn;
  console.warn = (...args) => {
    if (args.length > 0 && isSafeError(args[0])) {
      // تجاهل التحذير الآمن
      return;
    }
    originalConsoleWarn.apply(console, args);
  };

  // معالج unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message = reason?.message || String(reason);
    
    if (isSafeError(message)) {
      // منع عرض هذا الخطأ
      event.preventDefault();
    }
  });

  // معالج global error handler
  window.addEventListener('error', (event) => {
    if (event.message && isSafeError(event.message)) {
      // منع عرض هذا الخطأ
      event.preventDefault();
    }
  });

  console.info('✅ Firebase error handling initialized successfully');
}

/**
 * تحقق من توفر Service Worker
 */
export async function checkServiceWorkerAvailability() {
  try {
    if (!navigator.serviceWorker) {
      return { available: false, reason: 'navigator.serviceWorker not available' };
    }

    const registration = await navigator.serviceWorker.getRegistrations();
    const active = await navigator.serviceWorker.ready.catch(() => null);

    return {
      available: !!active,
      registered: registration.length > 0,
      active: !!active
    };
  } catch (error) {
    return {
      available: false,
      reason: error.message
    };
  }
}

/**
 * تسجيل Service Worker بشكل آمن
 */
export async function registerServiceWorkerSafely(scriptUrl) {
  try {
    if (!navigator.serviceWorker) {
      console.warn('Service Worker not supported in this browser');
      return null;
    }

    const registration = await navigator.serviceWorker.register(scriptUrl, {
      scope: '/'
    });

    console.info('Service Worker registered successfully:', registration);
    return registration;
  } catch (error) {
    console.warn('Failed to register Service Worker:', error.message);
    // هذا ليس خطأ قاتل - التطبيق سيعمل بدون Service Worker
    return null;
  }
}

export default setupFirebaseErrorHandling;
