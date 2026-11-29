/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/app/**/*.{js,jsx}",
    "./src/components/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Brand palette from the Sinau guideline (Sunset Spark orange as primary).
        brand: {
          50: "#fff4ef",
          100: "#ffe3d6",
          200: "#ffc7ad",
          300: "#ffa57d",
          400: "#fa8152",
          500: "#f75b2b", // Sunset Spark — primary
          600: "#db4419",
          700: "#b23413",
          800: "#8a2810",
          900: "#5f1b0b",
        },
        spark: "#F4C430", // Chalk Yellow — accent, used for score/progress
        paper: "#F4F0EA", // Paper off-white — app background
        ink: "#1A1918", // Sumie Ink — body text
        ultramarine: "#2558D4", // Ultramarine Blue — reserved accent (e.g. Google button)
      },
      fontFamily: {
        sans: ["'Space Grotesk Variable'", "system-ui", "sans-serif"],
      },
      borderRadius: {
        xl2: "1.25rem",
      },
    },
  },
  plugins: [],
};

