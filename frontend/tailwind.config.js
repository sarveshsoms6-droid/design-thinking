/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        agro: {
          50: '#f2f9f4',
          100: '#dff2e5',
          200: '#c0e4cc',
          300: '#91cfa7',
          400: '#5ab37b',
          500: '#339659',
          600: '#247845',
          700: '#1e5f39',
          800: '#1a4c30',
          900: '#163f28',
        },
        earth: {
          50: '#faf7f2',
          100: '#f3ece0',
          200: '#e5d6be',
          300: '#d4ba94',
          400: '#c2996a',
          500: '#b3804c',
          600: '#9c693d',
          700: '#815334',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Tamil', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
