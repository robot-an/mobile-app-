"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Battery, BatteryCharging, ChevronRight, Footprints, MapPin, PhoneCall, Wifi } from "lucide-react";
import {
  AlertLog,
  CareSchedule,
  MedicalRecord,
  RobotStatus,
  collection,
  db,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where
} from "@/lib/firebase";
import { backendFetch } from "@/lib/backend";
import { useRobotId } from "@/lib/robot-context";
import { useRobotStatus } from "@/lib/use-robot-status";
import { gpsHasSignal, hasRealPosition, timeAgo, viaLte } from "@/lib/robot-status";
import { getVietnamNow } from "@/lib/time";
import { alertFace, alertName } from "@/lib/alert-names";
import AnFace from "@/components/AnFace";
import EmergencySirenSound from "@/components/EmergencySirenSound";
import LiveGoogleMap from "@/components/LiveGoogleMap";
import { RoomStage } from "@/components/Room";

interface Dose {
  at: string;
  title: string;
  isMed: boolean;
}

const MOTION_LABEL: Record<string, string> = {
  stationary: "Đứng yên",
  moving: "Đang di chuyển",
  shaking: "Rung lắc mạnh",
  free_fall: "Vừa rơi hoặc ngã"
};

// Chạm vào An: mỗi lần một nét mặt và một câu
const POKES: Array<[number, string]> = [
  [8, "Nhột quá nha!"],
  [12, "Có An đây rồi."],
  [19, "Đừng nhìn An hoài, ngại."],
  [9, "Nhớ gọi cho ông bà nữa nha."],
  [13, "Ơ, chạm An hả?"],
  [18, "Hôm nay bạn giỏi lắm."]
];

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

function untilText(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!mins) return "Tới giờ rồi";
  return `Còn ${[h ? `${h} giờ` : "", m ? `${m} phút` : ""].filter(Boolean).join(" ")}`;
}

// Thước thời gian trong ngày: 5h tới 24h. Hai cữ sát nhau được đẩy ra cho khỏi đè chữ.
const DAY_START = 5 * 60;
const toPercent = (mins: number) => Math.min(100, Math.max(0, ((mins - DAY_START) / (24 * 60 - DAY_START)) * 100));
function spread(doses: Dose[]): number[] {
  const gap = Math.min(17, 100 / Math.max(1, doses.length));
  const out: number[] = [];
  doses.forEach((d, i) => out.push(Math.max(toPercent(minutes(d.at)), i ? out[i - 1] + gap : 0)));
  for (let i = out.length - 1, max = 100; i >= 0; i--, max = out[i + 1] - gap) out[i] = Math.min(out[i], max);
  return out;
}

export default function HomePage() {
  const robotId = useRobotId();
  const { status: liveStatus, connection, now } = useRobotStatus(robotId);

  const [record, setRecord] = useState<MedicalRecord | null>(null);
  const [schedules, setSchedules] = useState<CareSchedule[]>([]);
  const [logs, setLogs] = useState<AlertLog[]>([]);
  const [silenced, setSilenced] = useState(false);

  useEffect(() => {
    try {
      return onSnapshot(doc(db, "medical_records", robotId), (snap) => {
        if (snap.exists()) setRecord(snap.data() as MedicalRecord);
      });
    } catch (e) {}
  }, [robotId]);

  useEffect(() => {
    try {
      const q = query(collection(db, "care_schedules"), where("robot_id", "==", robotId), where("is_active", "==", true));
      return onSnapshot(q, (snap) => {
        const list: CareSchedule[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as CareSchedule));
        setSchedules(list);
      });
    } catch (e) {}
  }, [robotId]);

  useEffect(() => {
    try {
      const q = query(collection(db, "logs"), where("robot_id", "==", robotId), orderBy("timestamp", "desc"), limit(3));
      return onSnapshot(q, (snap) => {
        const list: AlertLog[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() } as AlertLog));
        setLogs(list);
      }, () => {});
    } catch (e) {}
  }, [robotId]);

  const status = liveStatus ?? ({ robot_id: robotId, latitude: 21.028511, longitude: 105.854167 } as RobotStatus);
  const rawCritical = Boolean(status.fall_detected || status.sos_alert);
  useEffect(() => {
    if (!rawCritical) setSilenced(false);
  }, [rawCritical]);
  const isCritical = rawCritical && !silenced;

  const handleResetSOS = async () => {
    setSilenced(true);
    try {
      await backendFetch(`/api/reset-sos?robot_id=${robotId}`, { method: "POST" });
    } catch (err) {}
  };

  // Cữ nhắc hôm nay theo giờ Việt Nam. Chưa mở trang Lịch lần nào thì lấy tạm giờ thuốc trong sổ y bạ.
  const { hhmm, weekday } = getVietnamNow(new Date(now));
  const doses = useMemo<Dose[]>(() => {
    const list: Dose[] = schedules.length
      ? schedules
          .filter((s) => !s.days_of_week?.length || s.days_of_week.includes(weekday))
          .map((s) => ({ at: s.time_of_day, title: s.title, isMed: s.schedule_type === "MEDICATION" }))
      : (record?.medications_list || []).filter((med) => !med.stopped_at).flatMap((med) =>
          (med.times || []).map((t) => ({ at: t, title: `${med.name}${med.dosage ? ` ${med.dosage}` : ""}`, isMed: true }))
        );
    return list.sort((a, b) => a.at.localeCompare(b.at));
  }, [schedules, record, weekday]);
  const places = useMemo(() => spread(doses), [doses]);

  const nowMin = minutes(hhmm);
  const nextToday = doses.find((d) => d.at >= hhmm);
  const next = nextToday || doses[0] || null;
  const passed = doses.filter((d) => d.at < hhmm).length;
  const wait = next ? (minutes(next.at) - nowMin + 1440) % 1440 : 0;
  const ring = next ? Math.max(4, 100 - (wait / 720) * 100) : 0;

  const online = connection === "connected";

  // Nét mặt của An đổi theo tình huống thật
  const [poke, setPoke] = useState<number | null>(null);
  const pokeTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(pokeTimer.current), []);
  // Thẻ cuộn lên tới đầu trang thì đầu trang có nền kính cho dễ đọc
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const app = e.currentTarget.closest<HTMLElement>(".an-app");
    if (app) app.dataset.scrolled = String(e.currentTarget.scrollTop > 330);
  };

  const handlePoke = () => {
    setPoke((p) => ((p ?? Math.floor(Math.random() * POKES.length)) + 1) % POKES.length);
    clearTimeout(pokeTimer.current);
    pokeTimer.current = setTimeout(() => setPoke(null), 2600);
  };

  let face = 0;
  let say = next ? (nextToday ? `${next.isMed ? "Cữ thuốc" : "Cữ nhắc"} ${next.at}, An canh rồi.` : "Hôm nay xong hết cữ rồi.") : "Thêm giờ uống thuốc để An nhắc nha.";
  if (next && nextToday && wait <= 15) face = next.isMed ? 5 : 11;
  if (connection === "never") [face, say] = [20, "An chưa kết nối lần nào."];
  if (connection === "disconnected") [face, say] = [7, `Mất kết nối, lần cuối ${timeAgo(status.last_active, now)}.`];
  if (poke !== null) [face, say] = POKES[poke];
  if (isCritical) [face, say] = [6, "Gọi ông bà ngay giúp An!"];

  return (
    <div className="an-home select-none" onScroll={handleScroll}>
      <EmergencySirenSound isActive={isCritical} />
      <RoomStage face={face} say={say} />

      {/* Chỗ trống để thấy An trong phòng: chạm vào là An phản ứng */}
      <button type="button" className="an-poke" onClick={handlePoke} aria-label="Chạm vào An" />

      <div className="an-col">
        {isCritical ? (
          <section role="alert" className="an-sosbox">
            <h2>{status.fall_detected ? "Có thể ông bà vừa ngã" : "Ông bà bấm nút SOS"}</h2>
            <p>Gọi cho ông bà trước. Không ai nghe máy thì gọi 115.</p>
            <div>
              <a href="tel:115"><PhoneCall className="w-4 h-4" /> Gọi 115</a>
              <button type="button" onClick={handleResetSOS}>Đã ổn, tắt còi</button>
            </div>
          </section>
        ) : (
          <ul className="an-chips">
            {online && status.battery != null && (
              status.charging
                ? <li><BatteryCharging className="w-4 h-4" /> Đang sạc {status.battery}%</li>
                : <li><Battery className="w-4 h-4" /> Pin {status.battery}%</li>
            )}
            <li><Wifi className="w-4 h-4" /> {online ? (viaLte(status) ? "Đang dùng 4G" : "WiFi ổn") : "Mất kết nối"}</li>
            {online && <li><Footprints className="w-4 h-4" /> {MOTION_LABEL[status.motion_state || "stationary"] ?? MOTION_LABEL.stationary}</li>}
            {online && <li><MapPin className="w-4 h-4" /> {gpsHasSignal(status, now) ? "Có GPS" : "Chưa có GPS"}</li>}
          </ul>
        )}

        <Link href="/schedules" className="an-dose">
          {next ? (
            <>
              <span className="ring" style={{ "--p": `${ring}%` } as React.CSSProperties}><AnFace n={next.isMed ? 5 : 11} /></span>
              <span className="txt">
                <small>{nextToday ? untilText(wait) : "Cữ đầu tiên ngày mai"}</small>
                <time>{next.at}</time>
                <b>{next.title}</b>
              </span>
            </>
          ) : (
            <span className="txt"><b className="big">Chưa có lịch nhắc</b><small>Thêm giờ uống thuốc để An nhắc ông bà.</small></span>
          )}
        </Link>

        <section className="an-glass an-day" aria-label="Các cữ hôm nay">
          <h3>Hôm nay <span>{doses.length ? `đã qua ${passed} trong ${doses.length} cữ` : "chưa có cữ nào"}</span></h3>
          <ol>
            {!places.some((p) => Math.abs(p - toPercent(nowMin)) < 6) && <li className="now" style={{ left: `${toPercent(nowMin)}%` }} />}
            {doses.map((d, i) => (
              <li key={`${d.at}-${d.title}-${i}`} className={d.at < hhmm ? "past" : d === next ? "next" : ""} title={d.title} style={{ left: `${places[i]}%` }}>
                <time>{d.at}</time>
              </li>
            ))}
          </ol>
        </section>

        <Link href="/medical-record" className="an-glass an-who">
          <AnFace n={10} className="w-16" />
          <span>
            <b>{record?.full_name || "Chưa có tên"}</b>
            <small>{[record?.age ? `${record.age} tuổi` : "", record?.blood_type ? `nhóm máu ${record.blood_type}` : ""].filter(Boolean).join(", ") || "Mở sổ y bạ để điền"}</small>
          </span>
          <ChevronRight className="w-5 h-5" />
          {(record?.allergies || !!record?.chronic_conditions?.length) && (
            <dl>
              {record?.allergies && <div><dt>Dị ứng</dt><dd>{record.allergies}</dd></div>}
              {!!record?.chronic_conditions?.length && <div><dt>Bệnh nền</dt><dd>{record.chronic_conditions.join(", ")}</dd></div>}
            </dl>
          )}
        </Link>
      </div>

      <div className="an-col">
        <div className="an-mapbox">
          <LiveGoogleMap
            latitude={status.latitude}
            longitude={status.longitude}
            hasPosition={hasRealPosition(status)}
            hasSignal={gpsHasSignal(status, now)}
            isOnline={online}
            fallDetected={isCritical}
            height="h-full"
          />
        </div>

        <section className="an-glass an-logs">
          <h3>Mới đây <Link href="/alerts">Xem hết</Link></h3>
          {logs.length ? (
            <ul>
              {logs.map((log, i) => (
                <li key={log.id || i}>
                  <AnFace n={alertFace(log.event_type, log.severity)} className="w-12" />
                  <span><b>{alertName(log.event_type)}</b><small>{timeAgo(log.timestamp, now)}</small></span>
                </li>
              ))}
            </ul>
          ) : (
            <p>Chưa có gì phải lo. An sẽ ghi lại ở đây mỗi lần báo.</p>
          )}
        </section>
      </div>
    </div>
  );
}
