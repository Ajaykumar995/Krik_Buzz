/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        pitch: {
          950: 'rgb(var(--pitch-950) / <alpha-value>)',
          900: 'rgb(var(--pitch-900) / <alpha-value>)',
          850: 'rgb(var(--pitch-850) / <alpha-value>)',
          800: 'rgb(var(--pitch-800) / <alpha-value>)',
          700: 'rgb(var(--pitch-700) / <alpha-value>)',
        },
        turf: {
          400: 'rgb(var(--turf-400) / <alpha-value>)',
          500: 'rgb(var(--turf-500) / <alpha-value>)',
          600: 'rgb(var(--turf-600) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
