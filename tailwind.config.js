/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        cinzel: ['Cinzel', 'serif'],
        inter: ['Inter', 'sans-serif'],
      },
      colors: {
        questNavy: '#0B1A2E',
        questPurple: '#1E0B3E',
        questGold: '#FFD700',
        questNeon: '#A855F7'
      }
    },
  },
  plugins: [],
}
