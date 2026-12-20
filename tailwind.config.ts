import type { Config } from "tailwindcss";

const config: Config = {
  // Màn cảm ứng không có rê chuột: chạm xong thì màu hover không được dính lại trên nút
  future: { hoverOnlyWhenSupported: true },
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        head: ["var(--an-head)", "system-ui", "sans-serif"],
      },
      fontSize: {
        "2xs": ["0.8125rem", { lineHeight: "1.15rem" }],
        xs: ["0.875rem", { lineHeight: "1.3rem" }],
        sm: ["1rem", { lineHeight: "1.5rem" }],
      },
      colors: {
        // Bảng màu lấy từ vỏ robot An: xanh trời, cam, vàng, navy, xanh lá
        sky: { 400: "#6CB4FF" },
        sun: "#FFC83A",
        slate: {
          50: "#F2F8FE",
          100: "#E3EFFA",
          200: "#CFE1F2",
          300: "#AFC8DF",
          400: "#5F7893",
          500: "#4A627D",
          600: "#3A516B",
          700: "#24405F",
          800: "#153253",
          900: "#0A2342",
          950: "#0A2342",
        },
        blue: {
          50: "#E6F2FF",
          100: "#CFE6FF",
          200: "#A9D2FF",
          300: "#6CB4FF",
          400: "#54A4F5",
          500: "#2F86DD",
          600: "#1D6FC4",
          700: "#154F8D",
          800: "#0F3864",
          900: "#0A2342",
        },
        orange: { 50: "#FFF0E9", 100: "#FFDFCF", 200: "#FFC3A6", 500: "#F2672B", 600: "#D4501A" },
        amber: { 50: "#FFF6DA", 100: "#FFEDB5", 200: "#FFE08A", 300: "#FFD35E", 500: "#FFC83A" },
        emerald: {
          50: "#E8F7EC",
          100: "#CDEED6",
          200: "#A9DDB8",
          300: "#7CCB93",
          500: "#1FA34D",
          600: "#11893C",
          700: "#0E7333",
          800: "#0B5A28",
        },
        red: { 50: "#FFECEE", 100: "#FFD6DB", 200: "#FFB5BE", 500: "#DE2742", 600: "#C8102E", 700: "#A30D25" },
        medical: { blue: "#0A2342", hover: "#153253", light: "#E6F2FF", accent: "#154F8D" },
        navy: { 700: "#153253", 800: "#153253", 900: "#0A2342" },
        emergency: { DEFAULT: "#DE2742", dark: "#C8102E", bg: "#FFECEE", border: "#FFB5BE" },
      },
      borderRadius: {
        xs: "4px",
        sm: "6px",
        md: "8px",
        lg: "12px",
        xl: "16px",
        "2xl": "24px",
        "3xl": "30px",
      },
      boxShadow: {
        card: "none",
        "card-hover": "0 10px 24px -14px #0a234266",
        elevated: "0 24px 50px -20px #0a234288",
      },
      animation: {
        'pulse-fast': 'pulse 1s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        fadeIn: 'fadeIn .2s ease-out',
        slideUp: 'slideUp .34s cubic-bezier(.23, 1, .32, 1)',
      },
      // Hai tên này được dùng ở các tấm trượt từ trước nhưng chưa khai báo, nên tấm cứ hiện phụt ra
      keyframes: {
        fadeIn: { from: { opacity: '0' } },
        slideUp: { from: { transform: 'translateY(100%)' } },
      }
    },
  },
  plugins: [],
};

export default config;
