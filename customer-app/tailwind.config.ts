import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: "#171C22",
          muted: "#4F5863",
          faint: "#6C7681",
          well: "#292C2F",
        },
        focal: {
          DEFAULT: "#EDF751",
          dim: "#E2ED3C",
          face: "#96A814",
          line: "#C6D23E",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          soft: "#F4F5F9",
        },
        border: {
          DEFAULT: "#E8EAEF",
          card: "#E8EAEF",
          divider: "#EEF0F4",
        },
        status: {
          green: "#15A06A",
          greenSoft: "#E6F4EC",
          red: "#D64545",
          redSoft: "#FBE9E9",
          amber: "#8A6100",
          amberSoft: "#FBF1D2",
          blueSoft: "#E8EEF9",
        },
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "Plus Jakarta Sans", "system-ui", "sans-serif"],
      },
      boxShadow: {
        "card-face": "4px 4px 0px rgba(23, 28, 34, 0.13)",
        "card-pressed": "2px 2px 0px rgba(23, 28, 34, 0.13)",
        "focal-face": "4px 4px 0px #96A814",
        "focal-pressed": "2px 2px 0px #96A814",
        "button-face": "3px 3px 0px rgba(23, 28, 34, 0.25)",
        "ai-face": "0px 4px 0px #241E63",
      },
    },
  },
  plugins: [],
};

export default config;
