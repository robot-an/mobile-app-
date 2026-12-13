"use client";

import React, { useState, useEffect } from "react";
import { 
  Bell, 
  AlertTriangle, 
  RotateCcw,
  Clock,
  Filter,
  CheckCircle2
} from "lucide-react";
import { AlertLog, db, collection, query, where, orderBy, limit, onSnapshot } from "@/lib/firebase";
import { backendFetch } from "@/lib/backend";
import { useRobotId } from "@/lib/robot-context";
import AnFace from "@/components/AnFace";

export default function MobileAlertsPage() {
  const robotId = useRobotId();
  const [logs, setLogs] = useState<AlertLog[]>([]);
  const [filter, setFilter] = useState<"ALL" | "CRITICAL" | "INFO">("ALL");
  const [resetting, setResetting] = useState(false);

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

  const handleResetSOS = async () => {
    setResetting(true);
    try {
      await backendFetch(`/api/reset-sos?robot_id=${robotId}`, { method: "POST" });
    } catch (err) {} finally {
      setResetting(false);
    }
  };

  const filteredLogs = logs.filter(log => {
    if (filter === "CRITICAL") return log.severity === "CRITICAL";
    if (filter === "INFO") return log.severity === "INFO" || log.severity === "WARNING";
    return true;
  });

  const formatTime = (isoString?: string) => {
    if (!isoString) return "Vừa xong";
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) + 
             " (" + d.toLocaleDateString("vi-VN") + ")";
    } catch {
      return isoString;
    }
  };

  const getEventTypeName = (rawType: string) => {
    switch (rawType) {
      case "FALL_DETECTED":
        return "Phát hiện té ngã";
      case "FALL_UNANSWERED":
        return "Té ngã - không bấm hủy (đã nhắn SMS)";
      case "FALL_ROBOT_SILENT":
        return "Té ngã rồi mất liên lạc với robot (server đã báo Zalo)";
      case "FALL_CANCELLED":
        return "Té ngã - người dùng đã bấm hủy";
      case "SOS_BUTTON":
        return "Bấm nút SOS trên robot";
      case "MEDICATION_TAKEN":
        return "Đã uống thuốc (chạm trên robot)";
      case "VOICE_SOS":
        return "Cầu cứu bằng giọng nói";
      case "SYSTEM_START":
        return "Robot khởi động";
      case "VOICE_EMERGENCY":
        return "Cảnh báo giọng nói";
      case "DATABASE_SEEDED":
        return "Đồng bộ dữ liệu";
      case "MODE_CHANGED":
        return "Đổi chế độ hoạt động";
      default:
        return "Thông báo an toàn";
    }
  };

  return (
    <div className="an-page select-none">

      {/* Bộ Lọc Filter */}
      <div className="an-seg">
        <button
          onClick={() => setFilter("ALL")}
          aria-pressed={filter === "ALL"}
        >
          Tất cả ({logs.length})
        </button>
        <button
          onClick={() => setFilter("CRITICAL")}
          aria-pressed={filter === "CRITICAL"}
        >
          Nguy hiểm
        </button>
        <button
          onClick={() => setFilter("INFO")}
          aria-pressed={filter === "INFO"}
        >
          Thông tin
        </button>
      </div>

      {/* Danh Sách Log Sự Kiện */}
      <div className="space-y-2">
        {filteredLogs.length === 0 ? (
          <div className="an-card text-center space-y-2 !py-10">
            <AnFace n={10} className="w-32 mx-auto" />
            <p className="text-xs font-bold text-slate-800">Mọi thứ đều an toàn</p>
            <p className="text-2xs text-slate-500">Chưa ghi nhận sự cố bất thường nào gần đây.</p>
          </div>
        ) : (
          filteredLogs.map((log) => {
            const isCrit = log.severity === "CRITICAL";
            return (
              <div
                key={log.id || Math.random().toString()}
                className={`p-4 rounded-2xl ${
                  isCrit
                    ? "bg-red-100"
                    : log.severity === "WARNING"
                    ? "bg-amber-100"
                    : "bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {isCrit ? (
                      <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-2xs font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Nguy hiểm
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-blue-100 text-medical-blue text-2xs font-bold">
                        Thông tin
                      </span>
                    )}
                    <span className="text-xs font-bold text-slate-900">
                      {getEventTypeName(log.event_type)}
                    </span>
                  </div>

                  <span className="text-2xs font-medium text-slate-400">
                    {formatTime(log.timestamp)}
                  </span>
                </div>

                <p className="text-xs text-slate-700 font-medium leading-relaxed">
                  {log.message}
                </p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
