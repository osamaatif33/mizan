export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Cairo', 'system-ui', 'sans-serif'] },
      colors: {
        ink: { 900: '#0b1220', 800: '#111b2e', 700: '#1b2740' },
        sand: { 50: '#faf8f4', 100: '#f3efe7', 200: '#e6dfd2' },
        gold: { 400: '#c9a227', 500: '#b18f1e' },
      },
    },
  },
  plugins: [],
};
