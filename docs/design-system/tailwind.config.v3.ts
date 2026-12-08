// Tailwind v3 — fusionar en tailwind.config.ts.
// Además: importar relay-tokens.css en app/globals.css después de las directivas @tailwind.
import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class", // con next-themes attribute="class"; si usan data-theme: ["selector", '[data-theme="dark"]']
  content: ["./app/**/*.{ts,tsx,mdx}", "./components/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        crema: "var(--crema)",
        surface: "var(--surface-raised)",
        line: "var(--line)",
        noche: "var(--noche)",
        "ink-muted": "var(--ink-muted)",
        vino: { DEFAULT: "var(--vino)", text: "var(--vino-text)" },
        "on-vino": "var(--on-vino)",
        arcilla: { DEFAULT: "var(--arcilla)", soft: "var(--arcilla-soft)", text: "var(--arcilla-text)" },
        salvia: { DEFAULT: "var(--salvia)", soft: "var(--salvia-soft)", text: "var(--salvia-text)" },
        coral: { DEFAULT: "var(--coral)", soft: "var(--coral-soft)", text: "var(--coral-text)" },
        "on-fill": "var(--on-fill)",
        focus: "var(--focus-ring)",
      },
      fontFamily: {
        display: ["var(--font-belanosima)", "Inter", "system-ui", "sans-serif"],
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
      borderRadius: { sm: "6px", md: "12px", lg: "20px" },
      boxShadow: { card: "var(--elevation-card)" },
    },
  },
  plugins: [],
};
export default config;
