"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  BookText,
  Check,
  Plus,
  Save,
  Trash2,
  Volume2,
  X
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
import AnFace from "@/components/AnFace";
import SegTabs, { SegItem, SlidePane } from "@/components/SegTabs";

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
    }
  ]);

  const [completedList, setCompletedList] = useState<string[]>([]);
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
  const [newType, setNewType] = useState<"MEDICATION" | "HYDRATION" | "SPEECH_LESSON">("MEDICATION");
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

  // Ô lọc chỉ đếm những cữ còn tồn tại, tránh tỷ lệ vượt 100%
  const doneCount = schedules.filter((s) => completedList.includes(s.id)).length;
  const adherencePercent = schedules.length > 0 ? Math.round((doneCount / schedules.length) * 100) : 0;

  const TYPE: Record<string, { name: string; face: number }> = {
    MEDICATION: { name: "Thuốc", face: 5 },
    HYDRATION: { name: "Nước", face: 4 },
    SPEECH_LESSON: { name: "Học nói", face: 3 }
  };
  // Cữ đo huyết áp hoặc bài tập lưu từ bản cũ vẫn hiện, dưới tên chung
  const typeOf = (type: string) => TYPE[type] ?? { name: "Việc khác", face: 11 };

  const PARTS = [
    { name: "Sáng", from: "00:00", to: "11:00" },
    { name: "Trưa và chiều", from: "11:00", to: "18:00" },
    { name: "Tối", from: "18:00", to: "24:00" }
  ];
  const sorted = [...filtered].sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
  const FILTERS: SegItem<string>[] = [
    { id: "ALL", label: `Tất cả (${schedules.length})` },
    { id: "MEDICATION", label: "Thuốc" },
    { id: "HYDRATION", label: "Nước" },
    { id: "SPEECH_LESSON", label: "Học nói" }
  ];

  return (
    <div className="an-page an-split select-none">
      <aside className="an-aside">
        <div className="an-card an-ringcard">
          <span className="ring" style={{ "--p": `${adherencePercent}%` } as React.CSSProperties}>
            <AnFace n={schedules.length && doneCount === schedules.length ? 18 : 5} />
          </span>
          <div>
            <b>{doneCount}/{schedules.length}</b>
            <span>cữ đã xong hôm nay</span>
          </div>
        </div>

        <button type="button" onClick={() => setShowAddModal(true)} className="an-btn">
          <Plus className="w-5 h-5" /> Thêm lịch
        </button>

        <SegTabs label="Lọc loại cữ nhắc" items={FILTERS} value={filterType} onChange={setFilterType} />

        <p className="an-tip">
          <BookText className="w-4 h-4" /> Giờ uống thuốc lấy từ sổ y bạ. Cữ nước, bài học thì bạn tự thêm.
        </p>
      </aside>

      <SlidePane index={FILTERS.findIndex((f) => f.id === filterType)} className="an-main">
        {sorted.length === 0 && (
          <div className="an-card text-center !py-12">
            <AnFace n={16} className="w-32 mx-auto" />
            <p className="font-head font-bold text-lg mt-4">Chưa có cữ nào ở mục này</p>
          </div>
        )}
        {PARTS.map((part) => {
          const list = sorted.filter((s) => s.time_of_day >= part.from && s.time_of_day < part.to);
          if (!list.length) return null;
          return (
            <section key={part.name} className="an-card an-list">
              <h2>{part.name}</h2>
              <ul>
                {list.map((sched) => {
                  const isDone = completedList.includes(sched.id);
                  return (
                    <li key={sched.id} className={`${isDone ? "done" : ""} ${sched.is_active ? "" : "off"}`}>
                      <time>{sched.time_of_day}</time>
                      <AnFace n={isDone ? 18 : typeOf(sched.schedule_type).face} className="w-14" />
                      <div className="grow">
                        <b>{sched.title}</b>
                        <p>
                          <Volume2 className="w-3.5 h-3.5" />
                          {sched.voice_prompt_template}
                        </p>
                      </div>
                      <em title={sched.source === "medical_record" ? "Lấy từ sổ y bạ, sửa trong sổ y bạ để thay đổi" : undefined}>
                        {sched.source === "medical_record" ? "Từ sổ y bạ" : typeOf(sched.schedule_type).name}
                      </em>
                      <div className="act">
                        <button type="button" className="an-check" aria-pressed={isDone} onClick={() => toggleComplete(sched.id)}>
                          <Check className="w-4 h-4" strokeWidth={3} /> {isDone ? "Đã xong" : "Đánh dấu xong"}
                        </button>
                        <label className="relative inline-flex items-center cursor-pointer" title={sched.is_active ? "An đang nhắc cữ này" : "Đang tắt nhắc"}>
                          <input type="checkbox" checked={sched.is_active} onChange={() => toggleActive(sched.id, sched.is_active)} className="sr-only peer" aria-label={`Nhắc cữ ${sched.title}`} />
                          <div className="an-toggle"></div>
                        </label>
                        {sched.source !== "medical_record" ? (
                          <button type="button" onClick={() => handleDelete(sched.id)} className="an-del" title="Xóa cữ này" aria-label={`Xóa cữ ${sched.title}`}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : <span className="an-del" aria-hidden="true" />}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </SlidePane>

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
