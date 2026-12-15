import type { Metadata, Viewport } from "next";
import "./globals.css";
import MobileHeader from "@/components/MobileHeader";
import BottomNav from "@/components/BottomNav";
import ReminderAlarm from "@/components/ReminderAlarm";
import AuthGate from "@/components/AuthGate";
import { HeaderActionProvider } from "@/lib/header-action-context";

export const metadata: Metadata = {
  title: "Robot An: bạn để bàn của ông bà",
  description: "Robot để bàn trò chuyện với ông bà, nhắc uống thuốc đúng giờ và nhắn cho bạn khi ông bà cần giúp.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Robot An",
  },
  icons: {
    icon: "/favicon.png",
    apple: "/apple-touch-icon.png", // iPhone chỉ nhận PNG, đưa SVG thì biểu tượng ra ô xám
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

import AppShell from "@/components/AppShell";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="h-full">
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-touch-fullscreen" content="yes" />
        {/* Đổi theo từng trang ở lib/status-bar.ts. Để ở đây chứ không để trong viewport, vì thẻ trong viewport là của Next quản lý. */}
        <meta name="theme-color" content="#6cb4ff" />
      </head>
      <body className="w-full text-slate-900 antialiased selection:bg-medical-blue selection:text-white">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
