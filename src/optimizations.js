/**
 * Performance Optimizations for Better Mobile Experience
 * Handles:
 * - Lazy loading of components
 * - Debouncing of scroll events
 * - Image optimization
 * - Connection speed detection
 */

// ========================================
// 1. CONNECTION SPEED DETECTION
// ========================================
export const getNetworkSpeed = () => {
  if (navigator.connection && navigator.connection.effectiveType) {
    return navigator.connection.effectiveType; // '4g', '3g', '2g', 'slow-2g'
  }
  return '4g'; // Default to 4g
};

export const isSlow3G = () => {
  const speed = getNetworkSpeed();
  return speed === '3g' || speed === '2g' || speed === 'slow-2g';
};

// ========================================
// 2. DEBOUNCE UTILITY
// ========================================
export const debounce = (func, wait) => {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
};

// ========================================
// 3. THROTTLE UTILITY
// ========================================
export const throttle = (func, limit) => {
  let inThrottle;
  return function(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
};

// ========================================
// 4. INTERSECTION OBSERVER FOR LAZY LOADING
// ========================================
export const observeElements = (selector, callback) => {
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          callback(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, {
      rootMargin: '50px'
    });

    document.querySelectorAll(selector).forEach(el => observer.observe(el));
    return observer;
  }
};

// ========================================
// 5. MOBILE-SPECIFIC OPTIMIZATIONS
// ========================================
export const isMobileDevice = () => {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
};

export const isIOSDevice = () => {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
};

export const isAndroidDevice = () => {
  return /Android/.test(navigator.userAgent);
};

// ========================================
// 6. VIEWPORT SIZE DETECTION
// ========================================
export const getViewportSize = () => {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    isPortrait: window.innerHeight > window.innerWidth,
    isLandscape: window.innerHeight < window.innerWidth,
    isSmallMobile: window.innerWidth < 375,
    isMobile: window.innerWidth < 768,
    isTablet: window.innerWidth >= 768 && window.innerWidth < 1024,
    isDesktop: window.innerWidth >= 1024,
  };
};

// ========================================
// 7. DISABLE ZOOM ON FORM INPUT (iOS)
// ========================================
export const preventIOSZoom = () => {
  const inputs = document.querySelectorAll('input, textarea, select');
  inputs.forEach(input => {
    input.style.fontSize = '16px';
  });
};

// ========================================
// 8. SAFE AREA HANDLING
// ========================================
export const updateSafeArea = () => {
  const root = document.documentElement;
  root.style.setProperty('--safe-area-inset-top', `env(safe-area-inset-top, 0px)`);
  root.style.setProperty('--safe-area-inset-right', `env(safe-area-inset-right, 0px)`);
  root.style.setProperty('--safe-area-inset-bottom', `env(safe-area-inset-bottom, 0px)`);
  root.style.setProperty('--safe-area-inset-left', `env(safe-area-inset-left, 0px)`);
};

// ========================================
// 9. DEVICE ORIENTATION HANDLING
// ========================================
export const onOrientationChange = (callback) => {
  window.addEventListener('orientationchange', callback);
  window.addEventListener('resize', callback);
  
  return () => {
    window.removeEventListener('orientationchange', callback);
    window.removeEventListener('resize', callback);
  };
};

// ========================================
// 10. PERFORMANCE MONITORING
// ========================================
export const trackPerformance = () => {
  if (window.performance && window.performance.timing) {
    const timing = performance.timing;
    const metrics = {
      pageLoadTime: timing.loadEventEnd - timing.navigationStart,
      domReadyTime: timing.domContentLoadedEventEnd - timing.navigationStart,
      resourcesLoadTime: timing.loadEventEnd - timing.responseEnd,
      serverResponseTime: timing.responseEnd - timing.requestStart,
    };
    
    console.log('Performance Metrics:', metrics);
    return metrics;
  }
};

// ========================================
// 11. PREVENT LAYOUT SHIFT
// ========================================
export const preventLayoutShift = () => {
  // Reserve space for scrollbar
  const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
  document.documentElement.style.scrollbarGutter = 'stable';
  
  if (scrollbarWidth > 0) {
    document.body.style.overflow = 'overlay';
  }
};

// ========================================
// 12. REDUCE MOTION SUPPORT
// ========================================
export const prefersReducedMotion = () => {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

export const disableAnimationsIfNeeded = () => {
  if (prefersReducedMotion()) {
    document.documentElement.style.setProperty('--animation-duration', '0.01ms');
  }
};

// ========================================
// 13. STORAGE OPTIMIZATION
// ========================================
export const getAvailableStorage = () => {
  if (navigator.storage && navigator.storage.estimate) {
    return navigator.storage.estimate().then(estimate => {
      const percentUsed = (estimate.usage / estimate.quota) * 100;
      return {
        usage: estimate.usage,
        quota: estimate.quota,
        percentUsed
      };
    });
  }
  return Promise.resolve(null);
};

// ========================================
// 14. BATTERY STATUS
// ========================================
export const getBatteryStatus = async () => {
  if ('getBattery' in navigator) {
    return await navigator.getBattery();
  }
  return null;
};

// ========================================
// 15. INITIALIZE OPTIMIZATIONS
// ========================================
export const initializeOptimizations = () => {
  // Prevent iOS zoom on form inputs
  preventIOSZoom();
  
  // Update safe area variables
  updateSafeArea();
  
  // Prevent layout shift
  preventLayoutShift();
  
  // Disable animations if user prefers reduced motion
  disableAnimationsIfNeeded();
  
  // Track performance
  if (process.env.NODE_ENV === 'development') {
    trackPerformance();
  }
  
  // Listen for orientation changes
  onOrientationChange(() => {
    updateSafeArea();
  });
};

export default {
  getNetworkSpeed,
  isSlow3G,
  debounce,
  throttle,
  observeElements,
  isMobileDevice,
  isIOSDevice,
  isAndroidDevice,
  getViewportSize,
  preventIOSZoom,
  updateSafeArea,
  onOrientationChange,
  trackPerformance,
  preventLayoutShift,
  prefersReducedMotion,
  disableAnimationsIfNeeded,
  getAvailableStorage,
  getBatteryStatus,
  initializeOptimizations,
};
