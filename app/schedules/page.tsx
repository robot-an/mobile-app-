"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Clock,
  CalendarCheck2,
  Plus,
  Pill,
  Droplet,
  Activity,
  Sparkles,
  CheckCircle2,
  X,
  Trash2,
  Volume2,
  Calendar,
  Save,
  Check,
  BookText
} from "lucide-react";
import {
  CareSchedule,
  MedicalRecord,
  db,
  doc,
  setDoc,
  collection,
  addDoc,
  deleteDoc,
  updateDoc,
  onSnapshot,
  query,
  where
} from "@/lib/firebase";
import { useRobotId } from "@/lib/robot-context";

export default function SchedulesPage() {
  const robotId = useRobotId();

  const [schedules, setSchedules] = useState<CareSchedule[]>([
    {
      id: "sched_01",
      robot_id: robotId,
      title: "Thuốc huyết áp Amlodipine 5mg",
      schedule_type: "MEDICATION",
      time_of_day: "08:00",
      voice_prompt_template: "Dạ cháu Kiến An chào Bác! Đã 8 giờ sáng rồi, Bác nhớ uống 1 viên Amlodipine sau ăn nhé ạ!",
      is_active: true,
      days_of_week: [1, 2, 3, 4, 5, 6, 7]
    },
    {
      id: "sched_02",
      robot_id: robotId,
      title: "Uống 1 cốc nước ấm & Vận động nhẹ",
      schedule_type: "HYDRATION",
      time_of_day: "15:30",
      voice_prompt_template: "Bác ơi, cháu Kiến An nhắc Bác uống một cốc nước ấm và đi dạo nhẹ nhàng trong nhà nhé ạ!",
      is_active: true,
      days_of_week: [1, 2, 3, 4, 5, 6, 7]
    },
    {
      id: "sched_03",
      robot_id: robotId,
      title: "Thuốc chống đông Aspirin 81mg",
      schedule_type: "MEDICATION",
      time_of_day: "19:00",
      voice_prompt_template: "Bác ơi, đã đến giờ uống 1 viên Aspirin 81mg sau bữa tối rồi ạ!",
      is_active: true,
      days_of_week: [1, 2, 3, 4, 5, 6, 7]
    },
    {
      id: "sched_04",
      robot_id: robotId,
      title: "Đo huyết áp & Nhịp tim tối",
      schedule_type: "VITALS_CHECK",
      time_of_day: "20:30",
      voice_prompt_template: "Cháu Kiến An nhắc Bác ngồi nghỉ và đo lại huyết áp tối nay nhé ạ!",
      is_active: true,
      days_of_week: [1, 2, 3, 4, 5, 6, 7]
    }
  ]);

  const [completedList, setCompletedList] = useState<string[]>(["sched_01"]);
  const [filterType, setFilterType] = useState<string>("ALL");
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [medicalRecord, setMedicalRecord] = useState<MedicalRecord | null>(null);

  // Ref luon giu ban schedules moi nhat de dung trong interval/effect ma khong can
  // dua "schedules" vao dependency (tranh sync lien tuc moi lan Firestore ban ve).
  const schedulesRef = useRef<CareSchedule[]>(schedules);
  useEffect(() => {
    schedulesRef.current = schedules;
  }, [schedules]);

  // Form state thêm mới
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<"MEDICATION" | "HYDRATION" | "VITALS_CHECK" | "SPEECH_LESSON">("MEDICATION");
  const [newTime, setNewTime] = useState("09:00");
  const [newPrompt, setNewPrompt] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      const q = query(collection(db, "care_schedules"), where("robot_id", "==", robotId));
      const unsub = onSnapshot(q, (snapshot) => {
        if (!snapshot.empty) {
          const loaded: CareSchedule[] = [];
          snapshot.forEach((d) => {
            loaded.push({ id: d.id, ...d.data() } as CareSchedule);
          });
          setSchedules(loaded);
        }
      });
      return () => unsub();
    } catch (e) {}
  }, [robotId]);

  // Lắng nghe sổ y bạ để lấy chuẩn lịch uống thuốc từ danh mục thuốc (medications_list)
  useEffect(() => {
    try {
      const unsub = onSnapshot(doc(db, "medical_records", robotId), (snap) => {
        if (snap.exists()) setMedicalRecord(snap.data() as MedicalRecord);
      });
      return () => unsub();
    } catch (e) {}
  }, [robotId]);

  // Tự động đồng bộ 1 cữ nhắc MEDICATION cho mỗi (thuốc x giờ uống) khai báo trong sổ y bạ.
  // Cữ nào người dùng tự tắt (is_active=false) vẫn được giữ nguyên qua các lần đồng bộ sau.
  // Thuốc nào bị xóa khỏi sổ y bạ thì cữ nhắc tự sinh tương ứng cũng được dọn theo.
  useEffect(() => {
    const meds = medicalRecord?.medications_list;
    if (!meds) return;

    const syncFromMedicalRecord = async () => {
      const desiredIds = new Set<string>();

      for (const med of meds) {
        for (const time of med.times || []) {
          const schedId = `auto_${med.id}_${time.replace(":", "")}`;
          desiredIds.add(schedId);

          const existing = schedulesRef.current.find((s) => s.id === schedId);
          const payload: Partial<CareSchedule> & { id: string; robot_id: string } = {
            id: schedId,
            robot_id: robotId,
            title: `${med.name} (${med.dosage})`,
            schedule_type: "MEDICATION",
            time_of_day: time,
            voice_prompt_template:
              `Bác ơi, đã đến giờ uống ${med.dosage} ${med.name} rồi ạ! ${med.instructions || ""}`.trim(),
            days_of_week: existing?.days_of_week || [1, 2, 3, 4, 5, 6, 7],
            source: "medical_record",
            medication_id: med.id
          };
          if (!existing) payload.is_active = true;

          try {
            await setDoc(doc(db, "care_schedules", schedId), payload, { merge: true });
          } catch (e) {
            console.warn("Không đồng bộ được cữ thuốc từ Sổ Y Bạ:", e);
          }
        }
      }

      const stale = schedulesRef.current.filter(
        (s) => s.source === "medical_record" && !desiredIds.has(s.id)
      );
      for (const s of stale) {
        try {
          await deleteDoc(doc(db, "care_schedules", s.id));
        } catch (e) {}
      }
    };

    syncFromMedicalRecord();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [robotId, JSON.stringify(medicalRecord?.medications_list || [])]);

  // Báo thức trên điện thoại giờ chạy toàn app (xem components/ReminderAlarm.tsx trong
  // layout.tsx), không còn gắn theo vòng đời trang này nữa - để chuông vẫn kêu dù đang
  // ở trang Chat/Sổ Y Bạ chứ không chỉ khi mở đúng trang Lịch Nhắc.

  const toggleComplete = (id: string) => {
    setCompletedList(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const toggleActive = async (id: string, currentVal: boolean) => {
    setSchedules(prev => prev.map(s => s.id === id ? { ...s, is_active: !currentVal } : s));
    try {
      await updateDoc(doc(db, "care_schedules", id), { is_active: !currentVal });
    } catch (e) {}
  };

  const handleDelete = async (id: string) => {
    const target = schedules.find((s) => s.id === id);
    if (target?.source === "medical_record") {
      alert("Cữ thuốc này lấy từ sổ y bạ. Hãy xóa thuốc trong sổ y bạ để bỏ cữ nhắc này.");
      return;
    }
    if (!confirm("Bạn có chắc muốn xóa lịch nhắc này?")) return;
    setSchedules(prev => prev.filter(s => s.id !== id));
    try {
      await deleteDoc(doc(db, "care_schedules", id));
    } catch (e) {}
  };

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    setSaving(true);
    const newSched: Omit<CareSchedule, "id"> = {
      robot_id: robotId,
      title: newTitle.trim(),
      schedule_type: newType,
      time_of_day: newTime,
      voice_prompt_template: newPrompt.trim() || `Cháu Kiến An nhắc Bác đến giờ ${newTitle} rồi ạ!`,
      is_active: true,
      days_of_week: [1, 2, 3, 4, 5, 6, 7],
      source: "manual"
    };

    try {
      const docRef = await addDoc(collection(db, "care_schedules"), newSched);
      setSchedules(prev => [...prev, { id: docRef.id, ...newSched }]);
      setShowAddModal(false);
      setNewTitle("");
      setNewPrompt("");
    } catch (err: any) {
      // Truoc day o day them 1 ban ghi CHI CO TRONG STATE LOCAL roi dong modal nhu the
      // da luu thanh cong - trong khi thuc te chua ghi duoc len Firestore nen bao thuc
      // (ca dien thoai lan ESP32, deu doc tu Firestore that) se khong bao gio kich hoat.
      console.error("Lỗi lưu cữ nhắc:", err);
      alert(
        err?.code === "permission-denied"
          ? "Không có quyền ghi Firestore (permission-denied) - cữ nhắc CHƯA được lưu."
          : `Lưu cữ nhắc thất bại: ${err?.message || "Lỗi không xác định"}`
      );
    } finally {
      setSaving(false);
    }
  };

  const filtered = schedules.filter(s => {
    if (filterType === "ALL") return true;
    return s.schedule_type === filterType;
  });

  const adherencePercent = schedules.length > 0
    ? Math.round((completedList.length / schedules.length) * 100)
    : 100;

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "MEDICATION":
        return <Pill className="w-3.5 h-3.5 text-medical-blue" />;
      case "HYDRATION":
        return <Droplet className="w-3.5 h-3.5 text-cyan-600" />;
      case "VITALS_CHECK":
        return <Activity className="w-3.5 h-3.5 text-red-500" />;
      default:
        return <Sparkles className="w-3.5 h-3.5 text-amber-500" />;
    }
  };

  const getTypeName = (type: string) => {
    switch (type) {
      case "MEDICATION":
        return "Thuốc uống";
      case "HYDRATION":
        return "Nước uống";
      case "VITALS_CHECK":
        return "Sinh hiệu";
      default:
        return "Bài tập";
    }
  };

  return (
    <div className="an-page">
      {/* Ghi chú nguồn dữ liệu: cữ thuốc lấy tự động từ Sổ Y Bạ, còn lại tự thêm tay */}
      <div className="p-2.5 bg-blue-50/80 rounded-xl flex items-center space-x-2 text-2xs text-slate-700 font-medium">
        <BookText className="w-3.5 h-3.5 text-medical-blue flex-shrink-0" />
        <span>Giờ uống thuốc lấy từ sổ y bạ. Cữ nước, đo huyết áp, bài học thì bạn tự thêm.</span>
      </div>

      {/* Thanh Tiến Độ & Nút Thêm Lịch Nhanh */}
      <div className="an-card flex items-center justify-between">
        <div>
          <span className="text-2xs font-bold text-slate-500">
            Tiến độ hôm nay
          </span>
          <div className="flex items-baseline space-x-1.5 mt-0.5">
            <span className="font-head text-3xl font-extrabold tracking-tight text-slate-900">{adherencePercent}%</span>
            <span className="text-xs text-slate-500 font-medium">
              ({completedList.length}/{schedules.length} cữ)
            </span>
          </div>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="py-2 px-3 bg-medical-blue hover:bg-medical-hover text-white rounded-xl shadow-xs flex items-center space-x-1 text-xs font-bold active:scale-95 transition-transform"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm lịch</span>
        </button>
      </div>

      {/* 2. Bộ Lọc Loại Lịch Nhắc */}
      <div className="an-seg">
        <button
          onClick={() => setFilterType("ALL")}
          aria-pressed={filterType === "ALL"}
        >
          Tất cả ({schedules.length})
        </button>
        <button
          onClick={() => setFilterType("MEDICATION")}
          aria-pressed={filterType === "MEDICATION"}
        >
          Thuốc uống
        </button>
        <button
          onClick={() => setFilterType("HYDRATION")}
          aria-pressed={filterType === "HYDRATION"}
        >
          Nước uống
        </button>
        <button
          onClick={() => setFilterType("VITALS_CHECK")}
          aria-pressed={filterType === "VITALS_CHECK"}
        >
          Sinh hiệu
        </button>
      </div>

      {/* 3. Danh Sách Cữ Thuốc & Nhắc Nhở */}
      <div className="space-y-3 an-two">
        {filtered.map((sched) => {
          const isDone = completedList.includes(sched.id);

          return (
            <div
              key={sched.id}
              className={`an-card transition-all flex flex-col space-y-3 ${
                isDone 
                  ? "!bg-emerald-100" 
                  : ""
              }`}
            >
              {/* Row 1: Time + Category + Switch */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-head text-2xl font-extrabold tracking-tight text-slate-900">
                    {sched.time_of_day}
                  </span>
                  <span className="flex items-center space-x-1 text-2xs font-bold px-2 py-0.5 rounded-md bg-slate-50 text-slate-700 border border-slate-200">
                    {getTypeIcon(sched.schedule_type)}
                    <span>{getTypeName(sched.schedule_type)}</span>
                  </span>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sched.is_active}
                      onChange={() => toggleActive(sched.id, sched.is_active)}
                      className="sr-only peer"
                    />
                    <div className="an-toggle"></div>
                  </label>
                  {sched.source !== "medical_record" && (
                    <button
                      onClick={() => handleDelete(sched.id)}
                      className="w-11 h-11 grid place-items-center text-slate-500 hover:text-red-600 transition-colors"
                      title="Xóa cữ này"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Row 2: Title & Voice Prompt */}
              <div>
                <div className="flex items-center gap-1.5">
                  <p className={`text-sm font-bold ${isDone ? "line-through text-slate-500" : "text-slate-900"}`}>
                    {sched.title}
                  </p>
                  {sched.source === "medical_record" && (
                    <span
                      title="Tự động lấy từ sổ y bạ - sửa trong sổ y bạ để thay đổi"
                      className="inline-flex items-center gap-0.5 text-2xs font-bold text-medical-blue bg-blue-50 px-1.5 py-0.5 rounded-md flex-shrink-0"
                    >
                      <BookText className="w-2.5 h-2.5" /> sổ y bạ
                    </span>
                  )}
                </div>
                <p className="text-2xs text-slate-500 font-medium flex items-start gap-1 mt-1 bg-slate-50 p-2 rounded-lg border border-slate-100">
                  <Volume2 className="w-3 h-3 text-medical-blue flex-shrink-0 mt-0.5" />
                  <span>&quot;{sched.voice_prompt_template}&quot;</span>
                </p>
              </div>

              {/* Row 3: Nút Xác Nhận Hoàn Thành */}
              <button
                type="button"
                onClick={() => toggleComplete(sched.id)}
                className={`w-full py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center space-x-1.5 transition-transform active:scale-98 ${
                  isDone
                    ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                    : "bg-medical-blue hover:bg-medical-hover text-white shadow-xs"
                }`}
              >
                <CheckCircle2 className={`w-4 h-4 ${isDone ? "text-emerald-700" : "text-white"}`} />
                <span>{isDone ? "Đã uống, bấm để hủy" : "Đã uống"}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Modal Thêm Lịch Nhắc Mới */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4 animate-fadeIn">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 shadow-elevated space-y-3.5 animate-slideUp">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Thêm cữ nhắc
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSchedule} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên thuốc hoặc việc cần nhắc
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="VD: Thuốc huyết áp Losartan 50mg"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium focus:border-medical-blue focus:ring-0"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Loại
                  </label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as any)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold focus:border-medical-blue focus:ring-0"
                  >
                    <option value="MEDICATION">Thuốc uống</option>
                    <option value="HYDRATION">Nước uống</option>
                    <option value="VITALS_CHECK">Sinh hiệu</option>
                    <option value="SPEECH_LESSON">Học nói</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Giờ nhắc
                  </label>
                  <input
                    type="time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-xs focus:border-medical-blue focus:ring-0"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Câu An sẽ nói
                </label>
                <textarea
                  rows={2}
                  value={newPrompt}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  placeholder="VD: Cháu Kiến An nhắc Bác uống thuốc sau ăn nhé ạ!"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium focus:border-medical-blue focus:ring-0"
                />
              </div>

              <button
                type="submit"
                disabled={saving || !newTitle.trim()}
                className="w-full py-2.5 bg-medical-blue hover:bg-medical-hover text-white rounded-xl font-bold text-xs shadow-xs flex items-center justify-center space-x-1.5 active:scale-98 transition-all disabled:opacity-50 mt-2"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? "Đang lưu..." : "Lưu lịch nhắc"}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
