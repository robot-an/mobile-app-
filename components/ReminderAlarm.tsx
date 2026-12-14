"use client";

import { useEffect, useRef } from "react";
import { CareSchedule, db, collection, onSnapshot, query, where } from "@/lib/firebase";
import { getVietnamNow } from "@/lib/time";
import { useRobotId } from "@/lib/robot-context";
import { useRobotStatus } from "@/lib/use-robot-status";
import { viaLte } from "@/lib/robot-status";
import { speakAsAn } from "@/lib/an-voice";

// Chuong bao thuc that (khong can file audio) - tong hop bang Web Audio API,
// kieu chuong cua 2 not "ding-dong" de nguoi dung phan biet duoc voi tieng thong bao thuong.
function playBellChime() {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const notes: Array<{ freq: number; start: number; duration: number }> = [
    { freq: 880, start: 0, duration: 0.5 },
    { freq: 659.25, start: 0.28, duration: 0.6 }
  ];

  notes.forEach(({ freq, start, duration }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;

    const startTime = ctx.currentTime + start;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.35, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  });

  setTimeout(() => ctx.close().catch(() => {}), 1500);
}

// Component nay duoc mount 1 lan duy nhat trong layout.tsx (ngang hang MobileHeader/BottomNav)
// nen bao thuc chay xuyen suot toan app, khong phu thuoc dang o trang nao.
//
// Robot dang noi backend qua WiFi thi backend gui loi nhac cho robot va ROBOT doc (moi che do: dong hanh, hoc noi).
// Ban cu luc nao cung reo chuong + doc to tren may dang mo app, nen may tinh / dien thoai canh robot noi chong len
// robot. Nay chi bao bang thong bao; may chi reo + doc khi robot mat ket noi hoac chi con 4G (loi nhac khong toi duoc
// robot - backend chi gui qua WebSocket WiFi).
export default function ReminderAlarm() {
  const robotId = useRobotId();
  const { status, connection } = useRobotStatus(robotId);
  const robotIdRef = useRef(robotId);
  robotIdRef.current = robotId;
  const robotSpeaksRef = useRef(false);
  robotSpeaksRef.current = connection === "connected" && !viaLte(status);
  const schedulesRef = useRef<CareSchedule[]>([]);
  const firedThisMinuteRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      const q = query(collection(db, "care_schedules"), where("robot_id", "==", robotId));
      const unsub = onSnapshot(q, (snapshot) => {
        const loaded: CareSchedule[] = [];
        snapshot.forEach((d) => loaded.push({ id: d.id, ...d.data() } as CareSchedule));
        schedulesRef.current = loaded;
      });
      return () => unsub();
    } catch (e) {}
  }, [robotId]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    const checkAlarms = () => {
      const { hhmm, weekday } = getVietnamNow();
      const toSpeak: string[] = [];

      schedulesRef.current.forEach((sched) => {
        if (!sched.is_active) return;
        if (sched.time_of_day !== hhmm) return;
        if (!sched.days_of_week?.includes(weekday)) return;

        const fireKey = `${sched.id}_${hhmm}`;
        if (firedThisMinuteRef.current.has(fireKey)) return;
        firedThisMinuteRef.current.add(fireKey);
        const robotSpeaks = robotSpeaksRef.current;

        // 1. Thông báo trực quan trên điện thoại (luôn có)
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification(sched.title, {
            body: robotSpeaks ? `Robot An đang nhắc: ${sched.voice_prompt_template}` : sched.voice_prompt_template,
            tag: fireKey,
          });
        }

        // Robot đang online qua WiFi: robot đọc lời nhắc, máy này không phát tiếng chồng lên
        if (robotSpeaks) return;

        // 2. Chuông báo thức thật (âm thanh, khác tiếng thông báo thường)
        playBellChime();

        // 3. Đọc to nội dung nhắc (gộp các lịch cùng giờ ở dưới)
        if (sched.voice_prompt_template?.trim()) toSpeak.push(sched.voice_prompt_template.trim().replace(/([^.!?…])$/, "$1."));
      });

      // Đọc một lượt: gọi riêng từng lịch thì câu sau cắt ngang câu trước, mất lời nhắc thuốc.
      // Giọng robot; không tải được thì dùng ngay giọng của máy (xem lib/an-voice.ts).
      if (toSpeak.length > 0) speakAsAn(toSpeak.join(" "), robotIdRef.current);

      firedThisMinuteRef.current.forEach((key) => {
        if (!key.endsWith(`_${hhmm}`)) firedThisMinuteRef.current.delete(key);
      });
    };

    checkAlarms();
    const interval = setInterval(checkAlarms, 20000);
    return () => clearInterval(interval);
  }, []);

  return null;
}
