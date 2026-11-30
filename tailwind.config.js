/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        primary: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#052e16',
        },
        scorpio: {
          dark: '#0f172a',
          card: '#1e293b',
          border: '#334155',
          accent: '#10b981',
          gold: '#f59e0b',
          danger: '#ef4444',
          info: '#3b82f6',
          purple: '#8b5cf6'
        }
      }
    },
  },
  plugins: [],
}
