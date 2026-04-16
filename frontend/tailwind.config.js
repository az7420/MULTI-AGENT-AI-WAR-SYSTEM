/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          900: "#070b14",
          800: "#0c1224",
          700: "#111c36",
          600: "#1a2a4a",
          accent: "#00d4ff",
          gold:   "#f59e0b",
          red:    "#ef4444",
          green:  "#22c55e",
        },
      },
      fontFamily: {
        sans: ["'Inter'", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "'Fira Code'", "monospace"],
      },
      animation: {
        "pulse-slow":  "pulse 3s ease-in-out infinite",
        "glow":        "glow 2s ease-in-out infinite alternate",
        "float":       "float 3s ease-in-out infinite",
        "slide-in":    "slideIn 0.25s ease-out",
      },
      keyframes: {
        glow: {
          from: { boxShadow: "0 0 4px #00d4ff44" },
          to:   { boxShadow: "0 0 18px #00d4ff88, 0 0 36px #00d4ff22" },
        },
        float: {
          "0%,100%": { transform: "translateY(0)" },
          "50%":     { transform: "translateY(-3px)" },
        },
        slideIn: {
          from: { opacity:0, transform:"translateY(6px)" },
          to:   { opacity:1, transform:"translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};
