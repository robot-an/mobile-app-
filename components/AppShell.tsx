"use client";

import React from "react";
import { usePathname } from "next/navigation";
import MobileHeader from "@/components/MobileHeader";
import BottomNav from "@/components/BottomNav";
import ReminderAlarm from "@/components/ReminderAlarm";
import PushNotificationManager from "@/components/PushNotificationManager";
import AuthGate from "@/components/AuthGate";
import { HeaderActionProvider } from "@/lib/header-action-context";
import { anFonts } from "@/components/landing/fonts";
import "@/components/landing/an-app.css";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // Các route độc lập toàn màn hình (Landing page, trang tải app công khai)
  const isPublicLanding = 
    pathname === "/landing" || 
    pathname === "/download" ||
    pathname === "/ios" ||
    pathname === "/android";

  if (isPublicLanding) {
    return (
      <div className="w-full h-screen max-h-screen bg-white text-slate-900 overflow-hidden flex flex-col items-center">
        {children}
      </div>
    );
  }

  // App sau đăng nhập (AuthGate): điện thoại dùng menu nổi ở đáy, từ 1024px có menu dọc bên trái
  return (
    <div className={`an-app ${anFonts}`}>
      <AuthGate>
        <HeaderActionProvider>
          {/* Header Cố Định Ở Đầu */}
          <MobileHeader />

          {/* Container Nội Dung Chính Không Bị Cuộn Khung Ngoại */}
          <main className="flex-1 overflow-hidden relative flex flex-col">
            {children}
          </main>
        </HeaderActionProvider>

        {/* Thanh Điều Hướng Đáy Cố Định */}
        <BottomNav />

        {/* Báo thức nhắc thuốc - chạy nền toàn app */}
        <ReminderAlarm />

        {/* Đăng ký nhận thông báo đẩy FCM (SOS & té ngã) trên Android/iOS native */}
        <PushNotificationManager />
      </AuthGate>
    </div>
  );
}
