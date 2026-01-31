/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx,html}'
  ],
  darkMode: 'class',
  theme: {
    screens: {
      'xs': '320px',    // Extra small phones (iPhone SE)
      'sm': '375px',    // Small phones (iPhone 12)
      'md': '640px',    // Tablets in portrait
      'lg': '768px',    // Tablets
      'xl': '1024px',   // Desktop
      '2xl': '1280px',  // Large desktop
    },
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
        arabic: ['Cairo', 'Inter', 'system-ui', 'sans-serif']
      },
      fontSize: {
        'xs': ['12px', { lineHeight: '1.4', letterSpacing: '-0.01em' }],
        'sm': ['14px', { lineHeight: '1.5', letterSpacing: '-0.005em' }],
        'base': ['16px', { lineHeight: '1.5', letterSpacing: '0em' }],
        'lg': ['18px', { lineHeight: '1.6', letterSpacing: '0em' }],
        'xl': ['20px', { lineHeight: '1.6', letterSpacing: '0em' }],
        '2xl': ['24px', { lineHeight: '1.7', letterSpacing: '0em' }],
        '3xl': ['30px', { lineHeight: '1.8', letterSpacing: '-0.01em' }],
        '4xl': ['36px', { lineHeight: '1.8', letterSpacing: '-0.02em' }],
      },
      spacing: {
        'safe-top': 'var(--safe-area-inset-top)',
        'safe-right': 'var(--safe-area-inset-right)',
        'safe-bottom': 'var(--safe-area-inset-bottom)',
        'safe-left': 'var(--safe-area-inset-left)',
      },
      minHeight: {
        'touch': '44px', // Minimum touch target size (Apple HIG)
      },
      minWidth: {
        'touch': '44px',
      },
      colors: {
        primary: {
          DEFAULT: '#0ea5e9',
          50: '#f0f9ff',
          100: '#e6f6ff',
          200: '#bfefff',
          600: '#0284c7',
        },
        accent: {
          DEFAULT: '#6366f1',
          600: '#4f46e5'
        },
        surface: {
          light: '#ffffff',
          muted: '#f8fafc',
          dark: '#0b1220'
        }
      },
      borderRadius: {
        'xl': '1rem',
        '2xl': '1.5rem',
        '3xl': '2rem'
      },
      boxShadow: {
        'soft': '0 6px 20px rgba(2,6,23,0.08)',
        'elevated': '0 20px 40px rgba(2,6,23,0.12)',
        'touch': '0 4px 12px rgba(0,0,0,0.1)',
      },
      transitionDuration: {
        '200': '200ms',
        '300': '300ms',
      },
    },
  },
  plugins: [
    function({ addUtilities }) {
      addUtilities({
        '.touch-none': {
          '-webkit-touch-callout': 'none',
          '-webkit-user-select': 'none',
          'user-select': 'none',
        },
        '.touch-text': {
          '-webkit-user-select': 'text',
          'user-select': 'text',
        },
        '.active-scale': {
          '@apply active:scale-95 transition-transform duration-100': {},
        },
        '.no-tap-highlight': {
          '-webkit-tap-highlight-color': 'transparent',
        },
        '.text-responsive': {
          '@apply text-xs sm:text-sm md:text-base': {},
        },
        '.p-responsive': {
          '@apply p-2 sm:p-3 md:p-4': {},
        },
        '.px-responsive': {
          '@apply px-2 sm:px-3 md:px-4': {},
        },
        '.py-responsive': {
          '@apply py-2 sm:py-3 md:py-4': {},
        },
        '.gap-responsive': {
          '@apply gap-2 sm:gap-3 md:gap-4': {},
        },
      })
    }
  ],
}
