import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        mythria: {
          ivory: "rgb(var(--mythria-ivory) / <alpha-value>)",
          sand: "rgb(var(--mythria-sand) / <alpha-value>)",
          stone: "rgb(var(--mythria-stone) / <alpha-value>)",
          obsidian: "rgb(var(--mythria-obsidian) / <alpha-value>)",
          charcoal: "rgb(var(--mythria-charcoal) / <alpha-value>)",
          muted: "rgb(var(--mythria-muted) / <alpha-value>)",
          gold: "rgb(var(--mythria-gold) / <alpha-value>)",
          "gold-light": "rgb(var(--mythria-gold-light) / <alpha-value>)",
          terracotta: "rgb(var(--mythria-terracotta) / <alpha-value>)",
          sage: "rgb(var(--mythria-sage) / <alpha-value>)",
        },
      },
      fontFamily: {
        serif: ["var(--font-cormorant)", "Georgia", "serif"],
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        luxury: "0 14px 40px -12px rgba(20, 20, 19, 0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
