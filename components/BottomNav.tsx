"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { 
  Home, 
  FileText, 
  Bot, 
  CalendarCheck2, 
  Settings,
  Cpu
} from "lucide-react";
import AnFace from "@/components/AnFace";
import AnFigure from "@/components/landing/AnFigure";
import SiriVoiceModal from "@/components/SiriVoiceModal";
import { useRobotId } from "@/lib/robot-context";
import { useRobotStatus } from "@/lib/use-robot-status";

const CONNECTION_DOT = {
  connected: "bg-emerald-500",
  disconnected: "bg-red-500",
  never: "bg-slate-300"
} as const;

export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { connection } = useRobotStatus(useRobotId());

  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const pressTimerRef = useRef<any>(null);
  const isLongPressRef = useRef<boolean>(false);

  const handlePointerDown = (e: React.PointerEvent | React.TouchEvent | React.MouseEvent) => {
    isLongPressRef.current = false;
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);

    // Kích hoạt chế độ Siri Voice Assistant sau 380ms giữ nút
    pressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      setShowVoiceModal(true);
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate([40, 50, 40]);
      }
    }, 380);
  };

  const handlePointerUp = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }

    // Nếu chỉ là chạm nhanh (<380ms), mở trang chat bình thường
    if (!isLongPressRef.current) {
      router.push("/chat");
    }
  };

  const handlePointerLeave = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const navItems = [
    {
      label: "Nhà",
      href: "/",
      icon: Home,
    },
    {
      label: "Robot",
      href: "/robot",
      icon: Cpu,
      showConnection: true,
    },
    {
      label: "Sổ y bạ",
      href: "/medical-record",
      icon: FileText,
    },
    {
      label: "Hỏi An",
      href: "/chat",
      icon: Bot,
      isSpecial: true,
    },
    {
      label: "Lịch",
      href: "/schedules",
      icon: CalendarCheck2,
    },
    {
      label: "Cài đặt",
      href: "/settings",
      icon: Settings,
    },
  ];

  return (
    <>
      <nav className="an-nav" aria-label="Menu chính">
        <div className="an-side">
          <AnFace n={connection === "connected" ? 0 : 7} />
          Robot An
        </div>
        <ul>
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <li key={item.href}>
                {item.isSpecial ? (
                  <button
                    type="button"
                    onPointerDown={handlePointerDown}
                    onPointerUp={handlePointerUp}
                    onPointerLeave={handlePointerLeave}
                    onKeyDown={(e) => e.key === "Enter" && router.push("/chat")}
                    onContextMenu={(e) => e.preventDefault()}
                    className={`an-it ${isActive ? "on" : ""}`}
                    title="Chạm để nhắn tin, giữ để nói chuyện"
                  >
                    <AnFace n={isActive ? 3 : 8} />
                    {item.label}
                  </button>
                ) : (
                  <Link href={item.href} aria-current={isActive ? "page" : undefined} className={`an-it ${isActive ? "on" : ""}`}>
                    <span className="relative">
                      <Icon className="w-[22px] h-[22px]" strokeWidth={2.2} />
                      {item.showConnection && <em className={CONNECTION_DOT[connection]} />}
                    </span>
                    {item.label}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
        {/* Chỉ hiện trên máy tính: An ló đầu ở góc menu, ngủ khi robot mất kết nối */}
        <div className="an-bye">
          {connection === "connected" ? "An đang trực tuyến" : connection === "disconnected" ? "An mất kết nối" : "An chưa kết nối"}
          <AnFigure view="head" face={connection === "connected" ? 4 : 20} />
        </div>
      </nav>

      {/* Modal Trợ Lý Giọng Nói Phong Cách Siri */}
      <SiriVoiceModal
        isOpen={showVoiceModal}
        onClose={() => setShowVoiceModal(false)}
      />
    </>
  );
}
