/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  safelist: [
    { pattern: /^(bg|text|border)-(bg|bg-secondary|text-primary|text-secondary|primary|danger|success|warning|border)$/ },
    "min-h-screen",
    "flex",
    "flex-col",
    "items-center",
    "justify-center",
    "p-4",
    "p-6",
    "rounded-md",
    "px-4",
    "py-3",
    "text-sm",
    "text-base",
    "text-lg",
    "text-xl",
    "font-medium",
    "font-semibold",
    "gap-3",
    "gap-4",
    "mb-2",
    "mb-4",
    "mb-6",
    "max-w-xs",
    "w-full",
  ],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        "bg-secondary": "var(--bg-secondary)",
        "text-primary": "var(--text-primary)",
        "text-secondary": "var(--text-secondary)",
        primary: "var(--primary)",
        danger: "var(--danger)",
        success: "var(--success)",
        warning: "var(--warning)",
        border: "var(--border)",
      },
      // Texto vermelho usa um tom mais claro no tema escuro (contraste); fundos e bordas mantêm --primary.
      textColor: {
        primary: "var(--primary-text)",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      fontSize: {
        xs: "var(--text-xs)",
        sm: "var(--text-sm)",
        base: "var(--text-base)",
        lg: "var(--text-lg)",
        xl: "var(--text-xl)",
      },
      spacing: {
        1: "var(--space-1)",
        2: "var(--space-2)",
        3: "var(--space-3)",
        4: "var(--space-4)",
        5: "var(--space-5)",
        6: "var(--space-6)",
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.5s ease-out forwards",
      },
    },
  },
  plugins: [],
};
