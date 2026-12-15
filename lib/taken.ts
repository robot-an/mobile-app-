"use client";

import { useCallback, useEffect, useState } from "react";
import { CareSchedule, collection, db, limit, onSnapshot, orderBy, query, where } from "@/lib/firebase";
import { backendFetch } from "@/lib/backend";

const CHANGED = "an-taken-changed";
const dayKey = (at: Date = new Date()) =>
  Number.isNaN(at.getTime()) ? "" : at.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const storageKey = (robotId: string) => `an_taken_${robotId}`;

type Marks = Record<string, boolean>;

function readMarks(robotId: string): Marks {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(robotId)) || "null");
    return saved?.day === dayKey() ? saved.marks : {};
  } catch {
    return {};
  }
}

export const TAKEN_NOT_SENT = "Đã đánh dấu trên máy này, nhưng chưa báo được cho robot nên An có thể còn nhắc lại.";

/**
 * Các cữ đã xong hôm nay: bấm trên máy này, hoặc đã xác nhận ở nơi khác (chạm hay nói "uống rồi" với robot, bấm trên
 * điện thoại khác). Qua ngày mới thì tính lại từ đầu.
 */
export function useTaken(robotId: string) {
  const [marks, setMarks] = useState<Marks>({});
  const [confirmed, setConfirmed] = useState<{ id: string; day: string }[]>([]);

  useEffect(() => {
    const load = () => setMarks(readMarks(robotId));
    load();
    window.addEventListener(CHANGED, load);
    const timer = setInterval(load, 60_000);
    return () => {
      window.removeEventListener(CHANGED, load);
      clearInterval(timer);
    };
  }, [robotId]);

  useEffect(() => {
    setConfirmed([]);
    const q = query(collection(db, "logs"), where("robot_id", "==", robotId), orderBy("timestamp", "desc"), limit(30));
    return onSnapshot(q, (snap) => {
      setConfirmed(snap.docs.flatMap((d) => {
        const log = d.data();
        const id = log.event_type === "MEDICATION_TAKEN" && log.metadata?.schedule_id;
        return id ? [{ id: String(id), day: dayKey(new Date(log.timestamp)) }] : [];
      }));
    }, () => {});
  }, [robotId]);

  const isTaken = useCallback(
    (id: string) => marks[id] ?? confirmed.some((c) => c.id === id && c.day === dayKey()),
    [marks, confirmed]
  );

  /** Trả về false khi máy chủ chưa nhận được xác nhận uống thuốc (robot có thể còn nhắc lại). */
  const mark = useCallback(async (sched: Pick<CareSchedule, "id" | "schedule_type">, done: boolean) => {
    try {
      localStorage.setItem(storageKey(robotId), JSON.stringify({ day: dayKey(), marks: { ...readMarks(robotId), [sched.id]: done } }));
    } catch {}
    window.dispatchEvent(new Event(CHANGED));
    if (!done || sched.schedule_type !== "MEDICATION") return true;
    try {
      const res = await backendFetch("/api/reminders/taken", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ robot_id: robotId, schedule_id: sched.id })
      });
      return res.ok;
    } catch {
      return false;
    }
  }, [robotId]);

  return { isTaken, mark };
}
