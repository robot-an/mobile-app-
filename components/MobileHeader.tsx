"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Loader2, PhoneCall } from "lucide-react";
import { auth, onAuthStateChanged, User as FirebaseUser } from "@/lib/firebase";
import UserAvatar from "@/components/UserAvatar";
import AnFace from "@/components/AnFace";
import { useHeaderActionContext } from "@/lib/header-action-context";
import { useRobotId } from "@/lib/robot-context";
import { useRobotStatus } from "@/lib/use-robot-status";

// Mỗi trang một màu, giống các thẻ trên landing; số face là nét mặt của An ở trang đó
const PAGES: Record<string, { title: string; subtitle: string; tone: string; face: number }> = {
  "/": { title: "Nhà mình", subtitle: "", tone: "", face: 0 },
  "/robot": { title: "Robot", subtitle: "Kết nối và pin", tone: "", face: 12 },
  "/medical-record": { title: "Sổ y bạ", subtitle: "Hồ sơ sức khỏe của người thân", tone: "ink", face: 18 },
  "/chat": { title: "Trò chuyện", subtitle: "", tone: "white", face: 3 },
  "/schedules": { title: "Lịch nhắc", subtitle: "An đọc to khi tới giờ", tone: "orange", face: 5 },
  "/alerts": { title: "Cảnh báo", subtitle: "Những lần An đã báo", tone: "sun", face: 13 },
  "/settings": { title: "Cài đặt", subtitle: "Tính cách, giọng nói, WiFi", tone: "", face: 10 },
};

export default function MobileHeader() {
  const pathname = usePathname();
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
  const currentMode = robotStatus?.mode ?? "companion";

  const page = PAGES[pathname] ?? PAGES["/"];
  const modeText = currentMode === "companion" ? "đồng hành" : "học nói";
  const subtitle =
    pathname === "/"
      ? isOnline ? `An đang trực tuyến, chế độ ${modeText}` : "An chưa kết nối"
      : pathname === "/chat" ? `Chế độ ${modeText}` : page.subtitle;

  return (
    <header className={`an-top ${page.tone}`}>
      <AnFace n={isCritical ? 6 : pathname === "/" && !isOnline ? 7 : page.face} className="w-[52px]" />
      <div className="min-w-0 flex-1">
        <h1>{page.title}</h1>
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

      <Link href="/settings" aria-label="Tài khoản" title="Tài khoản" className="hidden sm:block">
        <UserAvatar user={user} size="sm" className="!w-11 !h-11 !rounded-[14px] !border-0" />
      </Link>
    </header>
  );
}
