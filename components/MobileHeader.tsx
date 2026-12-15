"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Loader2, PhoneCall } from "lucide-react";
import { auth, onAuthStateChanged, User as FirebaseUser } from "@/lib/firebase";
import AnFace from "@/components/AnFace";
import { useHeaderActionContext } from "@/lib/header-action-context";
import { useRobotId } from "@/lib/robot-context";
import { useRobotStatus } from "@/lib/use-robot-status";
import { useRobotMode } from "@/lib/use-robot-mode";
import { getVietnamNow } from "@/lib/time";
import { useNight } from "@/components/Room";
import { useStatusBar } from "@/lib/status-bar";

// Mỗi trang một màu, giống các thẻ trên landing; số face là nét mặt của An ở trang đó
const PAGES: Record<string, { title: string; subtitle: string; tone: string; face: number }> = {
  "/": { title: "Nhà mình", subtitle: "", tone: "home", face: 0 },
  "/robot": { title: "Robot", subtitle: "Pin, kết nối, vị trí", tone: "", face: 12 },
  "/medical-record": { title: "Sổ y bạ", subtitle: "Hồ sơ sức khỏe", tone: "ink", face: 18 },
  "/chat": { title: "Trò chuyện", subtitle: "", tone: "white", face: 3 },
  "/schedules": { title: "Lịch nhắc", subtitle: "An đọc to khi tới giờ", tone: "orange", face: 5 },
  "/alerts": { title: "Cảnh báo", subtitle: "Những lần An đã báo", tone: "sun", face: 13 },
  "/settings": { title: "Cài đặt", subtitle: "Tính cách, giọng nói", tone: "", face: 10 },
};

// Màu thật của từng tone (khớp .an-top trong an-app.css), để dải sau đồng hồ iPhone liền với đầu trang
const TONE_COLOR: Record<string, string> = { "": "#6cb4ff", ink: "#0a2342", white: "#ffffff", orange: "#f2672b", sun: "#ffc83a" };
const homeColor = (night: boolean) => (night ? "#17233e" : "#dfeaf4");

export default function MobileHeader() {
  const pathname = usePathname();
  const night = useNight();
  const tone = (PAGES[pathname] ?? PAGES["/"]).tone;
  useStatusBar(tone === "home" ? homeColor(night) : TONE_COLOR[tone]);
  const { action: headerAction } = useHeaderActionContext();
  const robotId = useRobotId();

  const [user, setUser] = useState<FirebaseUser | null>(null);
  const { status: robotStatus, connection } = useRobotStatus(robotId);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsubAuth();
  }, []);

  const isOnline = connection === "connected";
  const isCritical = robotStatus?.fall_detected || robotStatus?.sos_alert;
  const currentMode = useRobotMode(robotId);

  const page = PAGES[pathname] ?? PAGES["/"];
  const hour = parseInt(getVietnamNow().hhmm, 10);
  const firstName = user?.displayName?.trim().split(/\s+/).pop();
  const greeting = `${hour < 11 ? "Buổi sáng" : hour < 14 ? "Buổi trưa" : hour < 18 ? "Buổi chiều" : "Buổi tối"}`;
  const title = pathname === "/" && firstName ? `Chào ${firstName}` : page.title;
  const modeText = currentMode === "companion" ? "đồng hành" : "học nói";
  const subtitle =
    pathname === "/"
      ? `${greeting}, ${isOnline ? "An đang trực tuyến" : "An chưa kết nối"}`
      : pathname === "/chat" ? `Chế độ ${modeText}` : page.subtitle;

  return (
    <header className={`an-top ${page.tone}`}>
      {pathname !== "/" && !headerAction && <AnFace n={isCritical ? 6 : page.face} className="w-[52px]" />}
      <div className="an-title min-w-0 flex-1">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>

      {/* Nút riêng của trang (VD: Lưu Sổ y bạ) do trang tự đăng ký qua useHeaderAction */}
      {headerAction && (
        <button type="button" onClick={headerAction.onClick} disabled={headerAction.loading} aria-label={headerAction.label} title={headerAction.label} className="an-act save disabled:opacity-60">
          {headerAction.loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <headerAction.icon className="w-5 h-5" />}
        </button>
      )}

      <Link href="/alerts" aria-label="Nhật ký cảnh báo" title="Nhật ký cảnh báo" className={`an-act ${pathname === "/alerts" ? "on" : ""}`}>
        <Bell className="w-5 h-5" />
        {isCritical && <span className="absolute top-2 right-2 w-3 h-3 rounded-full bg-red-600 ring-2 ring-white" />}
      </Link>

      <a href="tel:115" aria-label="Gọi cấp cứu 115" title="Gọi cấp cứu 115" className="an-sos">
        <PhoneCall className="w-4 h-4" />
        115
      </a>
    </header>
  );
}
