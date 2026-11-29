import type { Config } from "tailwindcss";

/**
 * Design tokens.
 *
 * Colours are defined as NESTED groups so Tailwind generates the
 * kebab-case utilities used throughout the app:
 *   surface.light      -> bg-surface-light
 *   surface.700        -> bg-surface-700
 *   border.primary     -> border-border-primary
 *   text.primary       -> text-text-primary
 *   navy.900           -> bg-navy-900
 *
 * Standard Tailwind palettes (emerald, red, slate, cyan, orange, blue,
 * violet) are left untouched so utilities like bg-emerald-500/10 work.
 */
const config: Config = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          900: "#0a0a20",
          800: "#11112d",
          700: "#1a1a2e",
          600: "#24243e",
        },
        surface: {
          light: "#1a1a2e",
          lightAlt: "#16213e",
          600: "#24243e",
          700: "#2a2a4a",
          800: "#1e1e38",
        },
        border: {
          primary: "#2a2a4a",
        },
        text: {
          primary: "#f1f5f9",
          secondary: "#cbd5e1",
          muted: "#64748b",
        },
        // Semantic status colours (verified / failed / unverifiable)
        verified: "#10b981",
        failed: "#ef4444",
        unverifiable: "#94a3b8",
        // Mode colours (A=blue, B=orange, C=aqua)
        modeA: "#3b82f6",
        modeB: "#f97316",
        modeC: "#06b6d4",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      borderRadius: {
        card: "0.75rem",
        button: "0.5rem",
        input: "0.5rem",
      },
      animation: {
        "fade-in": "fadeIn 0.3s ease-out forwards",
        "slide-up": "slideUp 0.4s ease-out forwards",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
