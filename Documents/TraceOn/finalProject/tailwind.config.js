/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./App.{js,jsx,ts,tsx}",
    "./pages/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./navigation/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        // Semantic tokens (gluestack-ui-v5 style)
        background: "#F7F3EA", // cream
        foreground: "#0E4A38", // primary dark
        card: "#FFFFFF",
        "card-foreground": "#0E4A38",
        popover: "#FFFFFF",
        "popover-foreground": "#0E4A38",
        primary: "#14614A",
        "primary-foreground": "#FFFFFF",
        secondary: "#E7F0EA",
        "secondary-foreground": "#0E4A38",
        muted: "#EFEDE2",
        "muted-foreground": "#8A938C",
        destructive: "#B42318",
        "destructive-foreground": "#FFFFFF",
        border: "#D8D4CB",
        input: "#D8D4CB",
        ring: "#14614A",
        accent: "#F59E0B",
        "accent-foreground": "#0E4A38",
      },
    },
  },
  plugins: [],
};