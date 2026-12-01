/** @type {import('tailwindcss').Config} */
const c = (v) => `rgb(var(--${v}) / <alpha-value>)`;
module.exports = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: c('canvas'),
        surface: c('surface'),
        line: c('line'),
        fg: c('fg'),
        muted: c('muted'),
        danger: { DEFAULT: '#DC2626', hover: '#B91C1C' },
      },
    },
  },
  plugins: [],
};
