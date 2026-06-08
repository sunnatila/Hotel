import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#D4A574",
          50: "#FBF5EE",
          100: "#F4E5D0",
          400: "#E0BF92",
          500: "#D4A574",
          600: "#B8864F",
          700: "#8A6238",
        },
        secondary: {
          DEFAULT: "#1F3864",
          50:  "#E8ECF4",
          100: "#c8d0e4",
          400: "#3F60A0",
          500: "#1F3864",
          700: "#162648",
          900: "#0A1530",
        },
        accent: {
          DEFAULT: "#F5EDE0",
          100: "#FAF6EE",
          400: "#E8D8B5",
        },
        success: {
          DEFAULT: "#7BA882",
          500: "#7BA882",
          700: "#4D7752",
        },
        cream: { DEFAULT: "#F5EDE0" },
        /* Dark glass surface tokens */
        glass: {
          card: "rgba(255,255,255,0.06)",
          bar:  "rgba(7,8,15,0.70)",
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', "serif"],
        body: ["Inter", "sans-serif"],
      },
      boxShadow: {
        soft: "0 4px 20px -2px rgba(0,0,0,0.40)",
        warm: "0 8px 32px -4px rgba(212, 165, 116, 0.30)",
        glass: "0 8px 32px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.08)",
      },
    },
  },
  plugins: [],
} satisfies Config;
