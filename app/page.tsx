"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { 
  RobotStatus, 
  MedicalRecord, 
  CareSchedule,
  db, 
  doc, 
  onSnapshot, 
  auth, 
  onAuthStateChanged, 
  User as FirebaseUser,
  collection,
  query,
  where
} from "@/lib/firebase";
import { backendFetch } from "@/lib/backend";
import { useRobotId } from "@/lib/robot-context";
import UserAvatar from "@/components/UserAvatar";
import AnFace from "@/components/AnFace";
import LiveGoogleMap from "@/components/LiveGoogleMap";
import { useRobotStatus } from "@/lib/use-robot-status";
import { gpsHasSignal, hasRealPosition } from "@/lib/robot-status";
import { getVietnamNow } from "@/lib/time";
import EmergencySirenSound from "@/components/EmergencySirenSound";

export default function MobileDashboard() {
  const robotId = useRobotId();

  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [patientRecord, setPatientRecord] = useState<MedicalRecord | null>(null);
  const [schedules, setSchedules] = useState<CareSchedule[]>([]);

  const [status, setStatus] = useState<RobotStatus>({
    robot_id: robotId,
    battery: 0,
    latitude: 21.028511,
    longitude: 105.854167,
    is_online: false,
    fall_detected: false,
    mode: "companion",
    sos_alert: false,
    motion_state: "stationary"
  });

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    try {
      const unsubPatient = onSnapshot(doc(db, "medical_records", robotId), (snap) => {
        if (snap.exists()) {
          setPatientRecord(snap.data() as MedicalRecord);
        }
      });
      return () => unsubPatient();
    } catch (e) {}
  }, [robotId]);

  useEffect(() => {
    try {
      const unsub = onSnapshot(doc(db, "status", robotId), (docSnap) => {
        if (docSnap.exists()) {
          setStatus((prev) => ({ ...prev, ...(docSnap.data() as RobotStatus) }));
        }
      });
      return () => unsub();
    } catch (e) {}
  }, [robotId]);

  // Lắng nghe lịch nhắc hôm nay
  useEffect(() => {
    try {
      const q = query(
        collection(db, "care_schedules"),
        where("robot_id", "==", robotId),
        where("is_active", "==", true)
      );
      const unsub = onSnapshot(q, (snapshot) => {
        const list: CareSchedule[] = [];
        snapshot.forEach((doc) => {
          list.push({ id: doc.id, ...doc.data() } as CareSchedule);
        });
        setSchedules(list);
      });
      return () => unsub();
    } catch (e) {}
  }, [robotId]);

  const handleResetSOS = async () => {
    setStatus((prev) => ({ ...prev, fall_detected: false, sos_alert: false }));
    try {
      await backendFetch(`/api/reset-sos?robot_id=${robotId}`, { method: "POST" });
    } catch (err) {}
  };

  const { connection, now } = useRobotStatus(robotId);
  const isCritical = Boolean(status.fall_detected || status.sos_alert);

  const systolic = patientRecord?.baseline_biometrics?.blood_pressure_systolic;
  const diastolic = patientRecord?.baseline_biometrics?.blood_pressure_diastolic;

  // Tính cữ nhắc kế tiếp theo giờ Việt Nam từ danh sách care_schedules thực tế
  // (hoặc fallback từ danh mục thuốc trong Sổ Y Bạ nếu chưa mở trang Lịch Nhắc để đồng bộ)
  const { hhmm, weekday } = getVietnamNow(new Date(now));
  const candidateSchedules: Array<{ time_of_day: string; title: string; isMed: boolean }> =
    schedules.length > 0
      ? schedules
          .filter((s) => !s.days_of_week?.length || s.days_of_week.includes(weekday))
          .map((s) => ({ time_of_day: s.time_of_day, title: s.title, isMed: s.schedule_type === "MEDICATION" }))
      : (patientRecord?.medications_list || []).flatMap((med) =>
          (med.times || []).map((t) => ({
            time_of_day: t,
            title: `${med.name}${med.dosage ? ` ${med.dosage}` : ""}`,
            isMed: true
          }))
        );
  const sortedCandidates = [...candidateSchedules].sort((a, b) =>
    a.time_of_day.localeCompare(b.time_of_day)
  );
  const nextSchedule =
    sortedCandidates.find((s) => s.time_of_day >= hhmm) || sortedCandidates[0] || null;
  const passedTodayCount = sortedCandidates.filter((s) => s.time_of_day < hhmm).length;

  const MOTION_LABEL = {
    stationary: "Đang đứng yên",
    moving: "Đang di chuyển",
    shaking: "Rung lắc mạnh",
    free_fall: "Vừa rơi hoặc ngã"
  } as const;
  // Giá trị lạ từ dữ liệu (robot / backend bản khác) không được làm vỡ cả trang
  const motionLabel = MOTION_LABEL[status.motion_state || "stationary"] ?? MOTION_LABEL.stationary;

  return (
    <div className="an-home select-none">
      {/* Còi báo động ngã */}
      <EmergencySirenSound isActive={isCritical} />

      <div className="grid gap-3 lg:gap-4 lg:col-start-2">
        {isCritical && (
          <div role="alert" className="an-card !bg-red-600 text-white grid gap-3">
            <div className="flex items-center gap-3">
              <AnFace n={15} className="w-20" />
              <p className="font-head font-bold text-lg leading-tight">{status.fall_detected ? "Có thể ông bà vừa ngã" : "Ông bà bấm nút SOS"}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm font-bold">
              <a href="tel:115" className="min-h-[48px] grid place-items-center bg-white text-red-600 rounded-xl">Gọi 115</a>
              <button onClick={handleResetSOS} className="min-h-[48px] bg-red-700 rounded-xl">Đã ổn, tắt còi</button>
            </div>
          </div>
        )}

        {/* Cữ nhắc kế tiếp */}
        <Link href="/schedules" className="an-next">
          <div className="min-w-0">
            {nextSchedule ? (
              <>
                <p className="text-xs font-bold">Cữ kế tiếp</p>
                <time>{nextSchedule.time_of_day}</time>
                <p className="text-sm font-bold line-clamp-2">{nextSchedule.title}</p>
                <p className="text-xs font-semibold mt-1">Hôm nay đã qua {passedTodayCount} trong {sortedCandidates.length} cữ</p>
              </>
            ) : (
              <>
                <p className="font-head font-bold text-xl leading-tight">Chưa có lịch nhắc</p>
                <p className="text-sm font-semibold mt-1">Thêm giờ uống thuốc để An nhắc ông bà.</p>
              </>
            )}
          </div>
          <AnFace n={!nextSchedule ? 16 : nextSchedule.isMed ? 5 : 11} />
        </Link>
      </div>

      {/* Bản đồ vị trí robot */}
      <div className="map min-h-[240px] flex flex-col">
        <LiveGoogleMap
          latitude={status.latitude}
          longitude={status.longitude}
          hasPosition={hasRealPosition(status)}
          hasSignal={gpsHasSignal(status, now)}
          isOnline={connection === "connected"}
          fallDetected={isCritical}
          height="h-full min-h-[240px]"
        />
      </div>

      {/* Người được chăm. Huyết áp là số nền trong sổ y bạ (robot không đo nhịp tim nên không hiện) */}
      <Link href="/medical-record" className="an-card block lg:col-start-2 lg:self-start">
        <div className="flex items-center gap-3">
          <UserAvatar type="patient" patientType={patientRecord?.target_type || "elderly"} size="md" className="!w-14 !h-14 !text-2xl !border-0" />
          <div className="min-w-0 flex-1">
            <h2 className="an-h !block truncate">{patientRecord?.full_name || "Chưa có tên"}</h2>
            <p className="text-xs text-slate-600 font-semibold">
              {patientRecord?.age ? `${patientRecord.age} tuổi, ` : ""}nhóm máu {patientRecord?.blood_type || "chưa rõ"}
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500 flex-shrink-0" />
        </div>
        <dl className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-slate-200">
          <div>
            <dt className="text-xs text-slate-600 font-semibold">Huyết áp nền</dt>
            <dd className="font-head font-bold text-xl leading-tight mt-1">
              {systolic && diastolic ? `${systolic}/${diastolic}` : <span className="text-sm">Chưa có</span>}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-600 font-semibold">Robot</dt>
            <dd className="text-sm font-bold mt-1">{connection === "connected" ? motionLabel : "Chưa kết nối"}</dd>
          </div>
        </dl>
      </Link>
    </div>
  );
}
