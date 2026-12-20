"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BatteryCharging,
  BatteryMedium,
  ChevronRight,
  Footprints,
  LucideIcon,
  MapPin,
  Sparkles
} from "lucide-react";
import { auth, RobotStatus } from "@/lib/firebase";
import { useRobotId } from "@/lib/robot-context";
import AnFigure from "@/components/landing/AnFigure";
import { useRobotStatus } from "@/lib/use-robot-status";
import { gpsHasSignal, hasRealPosition, RobotConnection, timeAgo, viaLte } from "@/lib/robot-status";

type HeroState = RobotConnection | "loading" | "unpaired";

const HERO: Record<HeroState, { title: string; face: number; tone: string }> = {
  loading: { title: "Đang kiểm tra kết nối", face: 2, tone: "bg-white text-slate-900" },
  connected: { title: "Đã kết nối", face: 4, tone: "bg-emerald-200 text-slate-900" },
  disconnected: { title: "Mất kết nối", face: 7, tone: "bg-red-200 text-slate-900" },
  never: { title: "Chưa kết nối", face: 20, tone: "bg-amber-200 text-slate-900" },
  unpaired: { title: "Chưa liên kết robot", face: 16, tone: "bg-white text-slate-900" }
};

const CHARGING_FACE = 22; // Face::Mood::Charging của firmware

const MOTION_LABEL = {
  stationary: "Đứng yên",
  moving: "Di chuyển",
  shaking: "Rung lắc",
  free_fall: "Rơi tự do"
} as const;

const MODE_LABEL = { companion: "Đồng hành", speech_learning: "Học nói" } as const;

function heroDetail(state: HeroState, lastActive: string | undefined, now: number, lte: boolean): string {
  switch (state) {
    case "loading":
      return "Vui lòng chờ trong giây lát.";
    case "connected":
      return lte
        ? `Robot đang ở ngoài, không có WiFi: kết nối qua 4G, báo vị trí vài phút một lần. Cập nhật ${timeAgo(lastActive, now)}.`
        : `Robot đang trực tuyến, cập nhật ${timeAgo(lastActive, now)}.`;
    case "disconnected":
      return `Robot không còn gửi dữ liệu. Lần cuối: ${timeAgo(lastActive, now)}.`;
    case "never":
      return "Hệ thống chưa nhận được dữ liệu nào từ robot.";
    case "unpaired":
      return "Tài khoản này chưa được gán robot. Hãy nhờ người quản lý robot gán cho bạn.";
  }
}

function gpsText(status: RobotStatus, now: number): string {
  if (gpsHasSignal(status, now)) return "Có tín hiệu";
  return hasRealPosition(status) ? "Mất tín hiệu" : "Chưa có";
}

function Tile({ icon: Icon, label, value, level }: { icon: LucideIcon; label: string; value: string; level?: number | null }) {
  return (
    <div className="an-card flex items-center gap-2.5 min-w-0">
      <div className="w-9 h-9 rounded-xl bg-blue-50 text-medical-blue border border-blue-100 flex items-center justify-center flex-shrink-0">
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <p className="text-2xs font-medium text-slate-500">{label}</p>
        <p className="text-sm font-bold text-slate-900 leading-tight">{value}</p>
      </div>
      {level != null && <i className={`an-level ${level < 20 ? "low" : ""}`} style={{ "--p": `${level}%` } as React.CSSProperties} />}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
      <span className="text-xs text-slate-500 flex-shrink-0">{label}</span>
      <span className="text-xs font-bold text-slate-900 truncate">{value}</span>
    </div>
  );
}

export default function RobotOverviewPage() {
  const robotId = useRobotId();
  const { status, loaded, now, connection } = useRobotStatus(robotId);

  const isUnpaired = robotId === auth.currentUser?.uid;
  const state: HeroState = isUnpaired ? "unpaired" : loaded ? connection : "loading";
  const hero = HERO[state];
  const hasAlert = Boolean(status?.sos_alert || status?.fall_detected);
  const showTips = state === "disconnected" || state === "never";
  const charging = state === "connected" && status?.charging === true; // mất kết nối thì số cũ không còn đúng

  return (
    <div className="an-page an-bot select-none">
      <section role="status" className={`an-botcard ${hero.tone}`}>
        <div className="min-w-0">
          <h2 className="font-head text-xl font-extrabold tracking-tight leading-tight">{hero.title}</h2>
          <p className="text-xs font-medium mt-0.5">{heroDetail(state, status?.last_active, now, viaLte(status))}</p>
        </div>
        <AnFigure face={hasAlert ? 6 : charging ? CHARGING_FACE : hero.face} />
      </section>
      <div className="an-botinfo">

      {hasAlert && (
        <Link
          href="/alerts"
          className="rounded-2xl p-3 bg-red-600 text-white shadow-card flex items-center justify-between gap-2 active:scale-[0.99] transition-transform"
        >
          <span className="flex items-center gap-2 text-xs font-bold min-w-0">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            Đang có cảnh báo khẩn cấp
          </span>
          <ChevronRight className="w-4 h-4 flex-shrink-0" />
        </Link>
      )}

      {showTips && (
        <section className="an-card">
          <h3 className="text-xs font-bold text-slate-900 mb-1.5">Cách kiểm tra</h3>
          <ol className="list-decimal pl-4 space-y-1 text-xs text-slate-600">
            <li>Xem robot đã bật nguồn và màn hình có sáng không.</li>
            <li>Kiểm tra WiFi ở nơi đặt robot vẫn hoạt động.</li>
            <li>Nếu vừa đổi WiFi, nối điện thoại vào mạng RobotAn-Setup của robot để nhập lại.</li>
          </ol>
        </section>
      )}

      {status && !isUnpaired && (
        <>
          <h3 className="text-2xs font-bold text-slate-500 px-1">
            {connection === "connected" ? "Thông số hiện tại" : "Dữ liệu gần nhất"}
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <Tile icon={charging ? BatteryCharging : BatteryMedium} label={charging ? "Pin, đang sạc" : "Pin"} value={status.battery != null ? `${status.battery}%` : "Chưa có"} level={status.battery} />
            <Tile icon={MapPin} label="GPS" value={gpsText(status, now)} />
            <Tile icon={Footprints} label="Chuyển động" value={MOTION_LABEL[status.motion_state ?? "stationary"] ?? "Chưa rõ"} />
            <Tile icon={Sparkles} label="Chế độ" value={MODE_LABEL[status.mode ?? "companion"] ?? "Chưa rõ"} />
          </div>
        </>
      )}

      {!isUnpaired && (
        <section className="an-card divide-y divide-slate-100">
          <InfoRow label="Mã robot" value={robotId} />
          {status?.last_active && <InfoRow label="Đường kết nối" value={viaLte(status) ? "4G (SIM của robot)" : "WiFi"} />}
          <InfoRow label="Hoạt động gần nhất" value={timeAgo(status?.last_active, now)} />
          <InfoRow label="Vị trí GPS gần nhất" value={timeAgo(status?.location_updated_at, now)} />
        </section>
      )}
      </div>
    </div>
  );
}
