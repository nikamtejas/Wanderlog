// Color values live in src/components/ui/theme/tokens.ts and are injected as CSS
// variables by ThemeProvider, so light/dark switch without `dark:` classes.
const color = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  // ThemeProvider follows the system scheme itself; 'class' stops NativeWind's web
  // runtime from throwing when something else toggles the <html> class.
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: color('canvas'),
        surface: { DEFAULT: color('surface'), muted: color('surface-muted') },
        ink: { DEFAULT: color('ink'), muted: color('ink-muted') },
        line: color('line'),
        accent: { DEFAULT: color('accent'), soft: color('accent-soft') },
        'on-accent': color('on-accent'),
        danger: color('danger'),
        success: color('success'),
      },
      borderRadius: {
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
      },
      fontFamily: {
        serif: ['Fraunces_600SemiBold'],
        sans: ['Inter_400Regular'],
        'sans-medium': ['Inter_500Medium'],
        'sans-semibold': ['Inter_600SemiBold'],
      },
    },
  },
  plugins: [],
};
