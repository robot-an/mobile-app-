"use client";

import React, { useState, useEffect } from "react";
import { AlertLog, db, collection, query, where, orderBy, limit, onSnapshot } from "@/lib/firebase";
import { backendFetch } from "@/lib/backend";
import { useRobotId } from "@/lib/robot-context";
import AnFace from "@/components/AnFace";
import SegTabs, { SegItem, SlidePane } from "@/components/SegTabs";
import { alertFace, alertName } from "@/lib/alert-names";

export default function MobileAlertsPage() {
  const robotId = useRobotId();
  const [logs, setLogs] = useState<AlertLog[]>([]);
  const [filter, setFilter] = useState<"ALL" | "CRITICAL" | "INFO">("ALL");

  useEffect(() => {
    try {
      const q = query(
        collection(db, "logs"),
        where("robot_id", "==", robotId),
        orderBy("timestamp", "desc"),
        limit(30)
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const fetchedLogs: AlertLog[] = [];
        snapshot.forEach((doc) => {
          fetchedLogs.push({ id: doc.id, ...doc.data() } as AlertLog);
        });
        setLogs(fetchedLogs);
      });

      return () => unsubscribe();
    } catch (err) {}
  }, [robotId]);

  // Polling fallback
  useEffect(() => {
    const fetchLogs = async () => {
      try {
        const res = await backendFetch(`/api/logs?robot_id=${robotId}`);
        const data = await res.json();
        if (data.success && data.data) {
          setLogs(data.data);
        }
      } catch (e) {}
    };

    fetchLogs();
    const interval = setInterval(fetchLogs, 4000);
    return () => clearInterval(interval);
  }, [robotId]);

  const filteredLogs = logs.filter(log => {
    if (filter === "CRITICAL") return log.severity === "CRITICAL";
    if (filter === "INFO") return log.severity === "INFO" || log.severity === "WARNING";
    return true;
  });

  // Gom theo ngày để đọc như một cuốn nhật ký
  const dayOf = (iso?: string) => {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return "Không rõ ngày";
    const key = (x: Date) => x.toLocaleDateString("vi-VN");
    if (key(d) === key(new Date())) return "Hôm nay";
    if (key(d) === key(new Date(Date.now() - 86_400_000))) return "Hôm qua";
    return d.toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "numeric" });
  };
  const days = filteredLogs.reduce<Array<{ day: string; logs: AlertLog[] }>>((acc, log) => {
    const day = dayOf(log.timestamp);
    const last = acc[acc.length - 1];
    if (last?.day === day) last.logs.push(log);
    else acc.push({ day, logs: [log] });
    return acc;
  }, []);
  const FILTERS: SegItem<"ALL" | "CRITICAL" | "INFO">[] = [
    { id: "ALL", label: `Tất cả (${logs.length})` },
    { id: "CRITICAL", label: "Nguy hiểm" },
    { id: "INFO", label: "Thông tin" }
  ];
  const critical = logs.filter((l) => l.severity === "CRITICAL").length;

  return (
    <div className="an-page an-split select-none">
      <aside className="an-aside">
        <div className={`an-card an-sum ${critical ? "warn" : ""}`}>
          <AnFace n={critical ? 15 : 10} />
          <div>
            <b>{critical || "Yên ổn"}</b>
            <span>{critical ? `lần nguy hiểm trong ${logs.length} lần báo gần nhất` : "Chưa có lần nguy hiểm nào gần đây"}</span>
          </div>
        </div>
        <SegTabs label="Lọc cảnh báo" items={FILTERS} value={filter} onChange={setFilter} />
      </aside>

      <SlidePane index={FILTERS.findIndex((f) => f.id === filter)} className="an-main">
        {days.length === 0 ? (
          <div className="an-card text-center !py-12">
            <AnFace n={10} className="w-32 mx-auto" />
            <p className="font-head font-bold text-lg mt-4">Chưa có gì phải lo</p>
            <p className="text-xs text-slate-600 mt-1">Mỗi lần An báo, dòng mới sẽ hiện ở đây.</p>
          </div>
        ) : (
          days.map(({ day, logs: list }) => (
            <section key={day} className="an-card an-list">
              <h2 className="first-letter:uppercase">{day}</h2>
              <ul>
                {list.map((log, i) => (
                  <li key={log.id || `${day}-${i}`} className={log.severity === "CRITICAL" ? "bad" : log.severity === "WARNING" ? "mid" : ""}>
                    <time>{log.timestamp && !Number.isNaN(Date.parse(log.timestamp)) ? new Date(log.timestamp).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "Vừa xong"}</time>
                    <AnFace n={alertFace(log.event_type, log.severity)} className="w-14" />
                    <div className="grow">
                      <b>{alertName(log.event_type)}</b>
                      <p>{log.message}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </SlidePane>
    </div>
  );
}
