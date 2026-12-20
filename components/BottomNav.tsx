"use client";

import React, { useEffect, useRef, useState } from "react";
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
import SiriVoiceModal from "@/components/SiriVoiceModal";
import { useRobotId } from "@/lib/robot-context";
import { unlockAnVoice } from "@/lib/an-voice";
import { useRobotStatus } from "@/lib/use-robot-status";
import { isIosHomeApp } from "@/lib/status-bar";

const CONNECTION_DOT = {
  connected: "bg-emerald-500",
  disconnected: "bg-red-500",
  never: "bg-slate-300"
} as const;

// Mép trên của thanh lõm xuống quanh quả bóng. r: bo góc thanh, w: nửa bề rộng chỗ lõm, d: độ sâu.
function barPath(W: number, H: number, x: number, depth: number): string {
  const r = 26;
  const w = 38;
  const d = 37 * depth;
  const left = Math.max(x - w, 0);
  const right = Math.min(x + w, W);
  const rl = Math.min(r, Math.max(left, 0.01));
  const rr = Math.min(r, Math.max(W - right, 0.01));
  return `M0 ${rl}Q0 0 ${rl} 0H${left}C${x - 21} 0 ${x - 27} ${d} ${x} ${d}S${x + 21} 0 ${right} 0H${W - rr}Q${W} 0 ${W} ${rr}V${H - r}Q${W} ${H} ${W - r} ${H}H${r}Q0 ${H} 0 ${H - r}Z`;
}

// Lò xo kéo bóng và chỗ lõm chạy cùng nhau tới mục đang mở; đi nhanh thì bóng dẹt theo hướng chạy.
function useBall(bar: React.RefObject<HTMLElement>, active: number, count: number) {
  const pos = useRef({ x: NaN, v: 0 });
  useEffect(() => {
    const nav = bar.current;
    if (!nav) return;
    const path = nav.querySelector("path")!;
    const ball = nav.querySelector<HTMLElement>(".ball")!;
    const still = window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    let frame = 0;
    let before = 0;

    const centre = () => {
      const li = nav.querySelectorAll("li")[active];
      return li ? li.offsetLeft + li.offsetWidth / 2 : NaN;
    };
    const paint = () => {
      const { x, v } = pos.current;
      const shown = active >= 0;
      path.setAttribute("d", barPath(nav.clientWidth, nav.clientHeight, Number.isNaN(x) ? nav.clientWidth / 2 : x, shown ? 1 : 0));
      const squash = Math.min(0.28, Math.abs(v) / 5200);
      ball.style.transform = `translate(${Number.isNaN(x) ? 0 : x - 25}px, ${shown ? squash * 26 : 60}px) scale(${1 + squash}, ${1 - squash})`;
    };
    const run = (time: number) => {
      const to = centre();
      const p = pos.current;
      const dt = Math.min(0.032, before ? (time - before) / 1000 : 0.016);
      before = time;
      for (let i = 0; i < 4; i++) {
        p.v += ((to - p.x) * 300 - p.v * 26) * (dt / 4);
        p.x += p.v * (dt / 4);
      }
      const done = Math.abs(to - p.x) < 0.2 && Math.abs(p.v) < 4;
      if (done) pos.current = { x: to, v: 0 };
      paint();
      if (!done) frame = requestAnimationFrame(run);
    };
    const settle = () => {
      cancelAnimationFrame(frame);
      pos.current = { x: centre(), v: 0 };
      paint();
    };

    if (active < 0) paint();
    else if (Number.isNaN(pos.current.x) || still) settle();
    else frame = requestAnimationFrame(run);

    let width = nav.clientWidth;
    const observer = new ResizeObserver(() => {
      if (nav.clientWidth === width) return;
      width = nav.clientWidth;
      settle();
    });
    observer.observe(nav);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [bar, active, count]);
}

export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { connection } = useRobotStatus(useRobotId());
  const swap = isIosHomeApp();
  const openChat = () => (swap ? router.replace("/chat") : router.push("/chat"));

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
    unlockAnVoice(); // thả nút là thao tác bấm: cho phép An trả lời bằng tiếng sau đó
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }

    // Nếu chỉ là chạm nhanh (<380ms), mở trang chat bình thường
    if (!isLongPressRef.current) openChat();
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

  // Bấm lại mục đang mở thì cuộn về đầu trang, như app điện thoại
  const toTop = (e: React.MouseEvent) => {
    e.preventDefault();
    document.querySelectorAll(".an-app main :is(.an-home, .an-page, .overflow-y-auto)").forEach((el) => el.scrollTo({ top: 0, behavior: "smooth" }));
  };

  // Bấm là bóng chạy ngay, không đợi trang mới tải xong
  const [target, setTarget] = useState(pathname);
  useEffect(() => setTarget(pathname), [pathname]);
  const active = navItems.findIndex((item) => item.href === target);
  const bar = useRef<HTMLElement>(null);
  useBall(bar, active, navItems.length);

  return (
    <>
      <nav ref={bar} className={`an-nav ${active < 0 ? "none" : ""}`} aria-label="Menu chính">
        <svg aria-hidden="true"><path /></svg>
        <i className="ball" aria-hidden="true" />
        <ul>
          {navItems.map((item, i) => {
            const isActive = i === active;
            const Icon = item.icon;
            return (
              <li key={item.href}>
                {item.isSpecial ? (
                  <button
                    type="button"
                    onPointerDown={handlePointerDown}
                    onPointerUp={() => {
                      if (!isLongPressRef.current) setTarget("/chat");
                      handlePointerUp();
                    }}
                    onPointerLeave={handlePointerLeave}
                    onKeyDown={(e) => e.key === "Enter" && openChat()}
                    onContextMenu={(e) => e.preventDefault()}
                    aria-current={isActive ? "page" : undefined}
                    className={`an-it ${isActive ? "on" : ""}`}
                    title="Chạm để nhắn tin, giữ để nói chuyện"
                  >
                    <span className="ic"><AnFace n={isActive ? 3 : 8} /></span>
                    <span>{item.label}</span>
                  </button>
                ) : (
                  <Link href={item.href} replace={swap} onClick={(e) => (item.href === pathname ? toTop(e) : setTarget(item.href))} aria-current={isActive ? "page" : undefined} className={`an-it ${isActive ? "on" : ""}`}>
                    <span className="ic">
                      <Icon className="w-[22px] h-[22px]" strokeWidth={2.2} />
                      {item.showConnection && <em className={CONNECTION_DOT[connection]} />}
                    </span>
                    <span>{item.label}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Modal Trợ Lý Giọng Nói Phong Cách Siri */}
      <SiriVoiceModal
        isOpen={showVoiceModal}
        onClose={() => setShowVoiceModal(false)}
      />
    </>
  );
}
