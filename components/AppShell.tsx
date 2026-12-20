"use client";

import DialogHost from "@/components/Dialog";
import React from "react";
import { usePathname } from "next/navigation";
import MobileHeader from "@/components/MobileHeader";
import BottomNav from "@/components/BottomNav";
import ReminderAlarm from "@/components/ReminderAlarm";
import MedicationScheduleSync from "@/components/MedicationScheduleSync";
import { GuardianProvider } from "@/components/GuardianPin";
import PushNotificationManager from "@/components/PushNotificationManager";
import AuthGate from "@/components/AuthGate";
import Room, { useNight } from "@/components/Room";
import { SlidePane } from "@/components/SegTabs";
import { HeaderActionProvider } from "@/lib/header-action-context";
import { anFonts } from "@/components/landing/fonts";
import "@/components/landing/an-app.css";

const PUBLIC_ROUTES = ["/landing", "/download", "/ios", "/android"];

// Đúng thứ tự trên thanh menu: đi sang phải thì trang mới vào từ bên phải
const NAV_ORDER = ["/", "/robot", "/medical-record", "/chat", "/schedules", "/settings", "/alerts"];

function PageSlide({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  return <SlidePane index={NAV_ORDER.indexOf(pathname)} className="full">{children}</SlidePane>;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const night = useNight();

  // Các trang công khai toàn màn hình (landing, trang tải app)
  if (PUBLIC_ROUTES.includes(pathname)) {
    return (
      <div className="fixed inset-0 overflow-x-hidden overflow-y-auto text-slate-900 flex flex-col items-center">
        {children}
      </div>
    );
  }

  // Luôn là giao diện điện thoại: trên máy tính nó nằm gọn giữa màn hình, phía sau là phòng khách mờ
  const isHome = pathname === "/";
  return (
    <div className={`an-outer ${night ? "night" : ""}`}>
      <div className={`an-app ${anFonts} ${night ? "night" : ""} ${isHome ? "at-home" : ""}`}>
        <AuthGate>
          {isHome && <Room night={night} />}
          <GuardianProvider>
            <HeaderActionProvider>
              <MobileHeader />
              <main className="flex-1 overflow-hidden relative flex flex-col">
                <PageSlide pathname={pathname}>{children}</PageSlide>
              </main>
            </HeaderActionProvider>
          </GuardianProvider>

          <BottomNav />

          {/* Báo thức nhắc thuốc - chạy nền toàn app */}
          <ReminderAlarm />
          <MedicationScheduleSync />

          {/* Đăng ký nhận thông báo đẩy FCM (SOS & té ngã) trên Android/iOS native */}
          <PushNotificationManager />

          <DialogHost />
        </AuthGate>
      </div>
    </div>
  );
}
