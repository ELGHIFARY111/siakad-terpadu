/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F8FAFC',
        surface: '#FFFFFF',
        elevated: '#F1F5F9',
        ink: '#0F172A',
        muted: '#475569',
        subtle: '#475569',
        hairline: '#E2E8F0',
        utm: {
          DEFAULT: '#0F3D6E',
          hover: '#0A2B4F',
          soft: '#EBF2FA',
        },
        semantic: {
          success: '#065F46',
          'success-bg': '#ECFDF5',
          warning: '#92400E',
          'warning-bg': '#FFFBEB',
          danger: '#9F1239',
          'danger-bg': '#FFF1F2',
          info: '#1E40AF',
          'info-bg': '#EFF6FF',
        },
      },
      fontFamily: {
        display: ['Lexend', 'sans-serif'],
        heading: ['Lexend', 'sans-serif'],
        label: ['Lexend', 'sans-serif'],
        sans: ['"Source Sans 3"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        sm: '4px',
        md: '6px',
        lg: '8px',
      },
      boxShadow: {
        subtle: '0 1px 2px rgba(15, 23, 42, 0.04)',
      },
      transitionTimingFunction: {
        snappy: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};
