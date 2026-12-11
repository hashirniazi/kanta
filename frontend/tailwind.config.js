/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        yard: {
          bg: "#090d12",
          panel: "#111720",
          elevated: "#1b2432",
          border: "#233042",
        },
      },
      fontFamily: {
        sans: ["Inter", "Noto Sans Arabic", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
        arabic: ["Noto Sans Arabic", "Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};
