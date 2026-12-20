"use client";

import { ask, notify } from "@/components/Dialog";
import React, { useState, useEffect } from "react";
import {
  BookText,
  Check,
  HeartPulse,
  KeyRound,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Volume2,
  X
} from "lucide-react";
import {
  CareSchedule,
  MedicationItem,
  db,
  doc,
  collection,
  addDoc,
  deleteDoc,
  deleteField,
  updateDoc,
  onSnapshot,
  query,
  runTransaction,
  where
} from "@/lib/firebase";
import { useRobotId } from "@/lib/robot-context";
import { useStatusShade } from "@/lib/status-bar";
import { medicationSummary, stoppedText } from "@/lib/medication";
import { TAKEN_NOT_SENT, useTaken } from "@/lib/taken";
import { useGuardian } from "@/components/GuardianPin";
import AnFace from "@/components/AnFace";
import SegTabs, { SegItem, SlidePane } from "@/components/SegTabs";

const saveError = (e: any) =>
  e?.code === "permission-denied"
    ? "Không có quyền ghi dữ liệu nên CHƯA lưu được."
    : "Chưa lưu được, có thể do mất mạng. Lịch nhắc vẫn giữ như cũ, bạn thử lại nhé.";

export default function SchedulesPage() {
  const robotId = useRobotId();

  const guardian = useGuardian();

  const [schedules, setSchedules] = useState<CareSchedule[]>([]);
  const [loaded, setLoaded] = useState(false);

  const { isTaken, mark } = useTaken(robotId);
  const [filterType, setFilterType] = useState<string>("ALL");
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  useStatusShade(showAddModal);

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
        setSchedules(snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as CareSchedule));
        setLoaded(true);
      });
      return () => unsub();
    } catch (e) {}
  }, [robotId]);

  // Cữ thuốc tự sinh từ sổ y bạ được giữ khớp ở components/MedicationScheduleSync.tsx (chạy toàn app).

  // Báo thức trên điện thoại giờ chạy toàn app (xem components/ReminderAlarm.tsx trong
  // layout.tsx), không còn gắn theo vòng đời trang này nữa - để chuông vẫn kêu dù đang
  // ở trang Chat/Sổ Y Bạ chứ không chỉ khi mở đúng trang Lịch Nhắc.

  const toggleComplete = async (sched: CareSchedule) => {
    if (!(await mark(sched, !isTaken(sched.id)))) notify("Chưa báo được cho robot", TAKEN_NOT_SENT);
  };

  // Các cữ của cùng một loại thuốc trong sổ y bạ ngừng và uống lại cùng nhau
  const sameMedicine = (sched: CareSchedule) =>
    sched.source === "medical_record" && sched.medication_id
      ? schedules.filter((s) => s.source === "medical_record" && s.medication_id === sched.medication_id)
      : [sched];

  const doseLines = (sched: CareSchedule) => [
    sched.title,
    `Nhắc lúc ${sameMedicine(sched).map((s) => s.time_of_day).sort().join(", ")}`
  ];

  const toggleActive = async (sched: CareSchedule) => {
    if (sched.is_active && sched.schedule_type === "MEDICATION") {
      const ok = await guardian.ask({
        title: "Tạm tắt nhắc thuốc?",
        lines: [sched.title, `An sẽ không nhắc cữ ${sched.time_of_day} cho tới khi bật lại.`],
        confirmLabel: "Tắt cữ này"
      });
      if (!ok) return;
    }
    try {
      await updateDoc(doc(db, "care_schedules", sched.id), { is_active: !sched.is_active });
    } catch (e) {
      notify("Lưu không thành công", saveError(e));
    }
  };

  // Ngừng hẳn (đã khỏi) hoặc cho uống lại. Ghi cùng lúc thuốc trong sổ y bạ, mọi cữ nhắc của nó và dòng thuốc mà
  // An đọc khi trò chuyện, để không còn chỗ nào nhắc tiếp. Dùng transaction nên mất mạng thì báo lỗi, không ghi dở.
  const setStopped = async (sched: CareSchedule, stop: boolean) => {
    const group = sameMedicine(sched);
    const stoppedAt = new Date().toISOString();
    await runTransaction(db, async (tx) => {
      const recordRef = doc(db, "medical_records", robotId);
      if (sched.source === "medical_record") {
        const list = ((await tx.get(recordRef)).data()?.medications_list || []) as MedicationItem[];
        const next = list.map((med) => {
          if (med.id !== sched.medication_id) return med;
          const { stopped_at: _, ...rest } = med;
          return stop ? { ...rest, stopped_at: stoppedAt } : rest;
        });
        tx.update(recordRef, { medications_list: next, medication_schedule: medicationSummary(next) });
      }
      for (const s of group) {
        tx.update(doc(db, "care_schedules", s.id), { is_active: !stop, stopped_at: stop ? stoppedAt : deleteField() });
      }
    });
  };

  const handleRecovered = async (sched: CareSchedule) => {
    const ok = await guardian.ask({
      title: "Đã khỏi, ngừng thuốc này?",
      lines: doseLines(sched),
      mustAgree: "Bác sĩ đã đồng ý cho ngừng. Tự bỏ thuốc huyết áp, tim mạch hay tiểu đường có thể nguy hiểm.",
      confirmLabel: "Ngừng nhắc thuốc này"
    });
    if (!ok) return;
    try {
      await setStopped(sched, true);
    } catch (e) {
      console.error("Lỗi ngừng thuốc:", e);
      notify("Lưu không thành công", saveError(e));
    }
  };

  const handleResume = async (sched: CareSchedule) => {
    const ok = await guardian.ask({
      title: "Uống lại thuốc này?",
      lines: doseLines(sched),
      mustAgree: "Bác sĩ đã dặn uống lại thuốc này.",
      confirmLabel: "Nhắc lại từ hôm nay"
    });
    if (!ok) return;
    try {
      await setStopped(sched, false);
    } catch (e) {
      console.error("Lỗi nhắc lại thuốc:", e);
      notify("Lưu không thành công", saveError(e));
    }
  };

  const handleDelete = async (sched: CareSchedule) => {
    const ok = sched.schedule_type === "MEDICATION" && !sched.stopped_at
      ? await guardian.ask({
          title: "Xóa cữ thuốc này?",
          lines: doseLines(sched),
          mustAgree: "Tôi chắc chắn thuốc này không cần uống nữa.",
          confirmLabel: "Xóa cữ thuốc"
        })
      : await ask({ title: "Xóa lịch nhắc này?", message: sched.title, confirm: "Xóa lịch nhắc", danger: true });
    if (!ok) return;
    try {
      await deleteDoc(doc(db, "care_schedules", sched.id));
    } catch (e) {
      notify("Lưu không thành công", saveError(e));
    }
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
      voice_prompt_template: newPrompt.trim() || (newType === "MEDICATION"
        ? `Bác ơi, đến giờ uống ${newTitle.trim()} rồi ạ. Bác uống đúng liều, đừng tự uống thêm nhé.`
        : `Bác ơi, đến giờ ${newTitle.trim()} rồi ạ.`),
      is_active: true,
      days_of_week: [1, 2, 3, 4, 5, 6, 7],
      source: "manual"
    };

    try {
      await addDoc(collection(db, "care_schedules"), newSched);
      setShowAddModal(false);
      setNewTitle("");
      setNewPrompt("");
    } catch (err: any) {
      // Truoc day o day them 1 ban ghi CHI CO TRONG STATE LOCAL roi dong modal nhu the
      // da luu thanh cong - trong khi thuc te chua ghi duoc len Firestore nen bao thuc
      // (ca dien thoai lan ESP32, deu doc tu Firestore that) se khong bao gio kich hoat.
      console.error("Lỗi lưu cữ nhắc:", err);
      notify(
        "Chưa lưu được cữ nhắc",
        err?.code === "permission-denied"
          ? "Không có quyền ghi Firestore (permission-denied) - cữ nhắc CHƯA được lưu."
          : `Lưu cữ nhắc thất bại: ${err?.message || "Lỗi không xác định"}`
      );
    } finally {
      setSaving(false);
    }
  };

  const current = schedules.filter((s) => !s.stopped_at);
  // Thuốc đã ngừng: mỗi loại một dòng, dù trước đó uống mấy cữ
  const stopped = schedules.filter(
    (s) => s.stopped_at && sameMedicine(s).every((other) => s.time_of_day < other.time_of_day || s.id === other.id)
  );

  const filtered = current.filter(s => {
    if (filterType === "ALL") return true;
    return s.schedule_type === filterType;
  });

  // Ô lọc chỉ đếm những cữ còn tồn tại, tránh tỷ lệ vượt 100%
  const doneCount = current.filter((s) => isTaken(s.id)).length;
  const adherencePercent = current.length > 0 ? Math.round((doneCount / current.length) * 100) : 0;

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
    { id: "ALL", label: `Tất cả (${current.length})` },
    { id: "MEDICATION", label: "Thuốc" },
    { id: "HYDRATION", label: "Nước" },
    { id: "SPEECH_LESSON", label: "Học nói" }
  ];

  return (
    <div className="an-page an-split select-none">
      <aside className="an-aside">
        <div className="an-card an-ringcard">
          <span className="ring" style={{ "--p": `${adherencePercent}%` } as React.CSSProperties}>
            <AnFace n={current.length && doneCount === current.length ? 18 : 5} />
          </span>
          <div>
            <b>{doneCount}/{current.length}</b>
            <span>cữ đã xong hôm nay</span>
          </div>
        </div>

        <button type="button" onClick={() => setShowAddModal(true)} className="an-btn">
          <Plus className="w-5 h-5" /> Thêm lịch
        </button>

        {guardian.status === "none" && current.some((s) => s.schedule_type === "MEDICATION") && (
          <div className="an-card space-y-3">
            <p className="text-base font-semibold">
              Đặt mật khẩu người thân để không ai lỡ tay bỏ thuốc của ông bà hay bé.
            </p>
            <button type="button" onClick={guardian.manage} className="an-check w-full">
              <KeyRound className="w-4 h-4" /> Đặt mật khẩu
            </button>
          </div>
        )}

        <SegTabs label="Lọc loại cữ nhắc" items={FILTERS} value={filterType} onChange={setFilterType} />

        <p className="an-tip">
          <BookText className="w-4 h-4" /> Giờ uống thuốc lấy từ sổ y bạ. Cữ nước, bài học thì bạn tự thêm.
        </p>
      </aside>

      <SlidePane index={FILTERS.findIndex((f) => f.id === filterType)} className="an-main">
        {loaded && sorted.length === 0 && (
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
                  const isDone = isTaken(sched.id);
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
                        <button type="button" className="an-check" aria-pressed={isDone} onClick={() => toggleComplete(sched)}>
                          <Check className="w-4 h-4" strokeWidth={3} /> {isDone ? "Đã xong" : "Đánh dấu xong"}
                        </button>
                        <label className="relative inline-flex items-center cursor-pointer" title={sched.is_active ? "An đang nhắc cữ này" : "Đang tắt nhắc"}>
                          <input type="checkbox" checked={sched.is_active} onChange={() => toggleActive(sched)} className="sr-only peer" aria-label={`Nhắc cữ ${sched.title}`} />
                          <div className="an-toggle"></div>
                        </label>
                        {sched.source !== "medical_record" ? (
                          <button type="button" onClick={() => handleDelete(sched)} className="an-del" title="Xóa cữ này" aria-label={`Xóa cữ ${sched.title}`}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : <span className="an-del" aria-hidden="true" />}
                      </div>
                      {sched.schedule_type === "MEDICATION" && (
                        <button type="button" onClick={() => handleRecovered(sched)} className="an-recover">
                          <HeartPulse className="w-4 h-4" /> Đã khỏi, ngừng thuốc
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        {stopped.length > 0 && (filterType === "ALL" || filterType === "MEDICATION") && (
          <section className="an-card an-list">
            <h2>Đã ngừng</h2>
            <ul>
              {stopped.map((sched) => (
                <li key={sched.id} className="stopped">
                  <div className="grow">
                    <b>{sched.title}</b>
                    <p>{stoppedText(sched.stopped_at!)}. An không nhắc thuốc này nữa.</p>
                  </div>
                  <div className="act">
                    <button type="button" className="an-check" onClick={() => handleResume(sched)}>
                      <RotateCcw className="w-4 h-4" /> Uống lại
                    </button>
                    {sched.source !== "medical_record" && (
                      <button type="button" onClick={() => handleDelete(sched)} className="an-del" title="Xóa khỏi danh sách" aria-label={`Xóa ${sched.title} khỏi danh sách`}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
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
                  placeholder="VD: 1 viên Losartan 50mg, viên tròn màu hồng"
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
