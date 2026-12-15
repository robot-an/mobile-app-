import type { CareSchedule, MedicationItem } from "@/lib/firebase";

export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

export const medLabel = (med: MedicationItem) => [med.name, med.dosage].filter(Boolean).join(" ");

const cleanTimes = (med: MedicationItem) => (med.times || []).map((t) => t.trim()).filter(Boolean);

const vnDate = (iso: string) =>
  new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

export const stoppedText = (iso: string) => `Ngừng từ ${vnDate(iso)}`;

const looks = (med: MedicationItem) => (med.appearance || "").trim().replace(/[.!?\s]+$/, "");
const sentence = (text: string) => {
  const s = text.trim().replace(/[.!?;,\s]+$/, "");
  return s ? `${s[0].toUpperCase()}${s.slice(1)}.` : "";
};

/**
 * Câu An đọc khi tới giờ: thuốc gì, liều bao nhiêu, trông thế nào, uống ra sao, và dặn không tự uống thêm.
 * Câu đầu phải đủ tên và liều vì robot đọc từng câu một (máy chủ chia, xem scheduler_service.py).
 */
export function reminderPrompt(med: MedicationItem): string {
  return [
    `Bác ơi, đến giờ uống ${med.name}${med.dosage ? `, liều ${med.dosage}` : ""} rồi ạ.`,
    looks(med) ? `Thuốc này ${looks(med).replace(/^./, (c) => c.toLowerCase())}.` : "",
    sentence(med.instructions || ""),
    "Bác uống đúng liều, đừng tự uống thêm nhé."
  ].filter(Boolean).join(" ");
}

/**
 * Dòng thuốc mà An đọc khi trò chuyện (medication_schedule). Phải luôn khớp danh mục thuốc, nếu không người thân
 * đã cho ngừng mà hỏi An thì An vẫn bảo phải uống.
 */
export function medicationSummary(list: MedicationItem[]): string {
  const active = list.filter((m) => !m.stopped_at);
  const stopped = list.filter((m) => m.stopped_at);
  const lines = active.length
    ? active.map((m) => {
        const notes = [looks(m) && `trông: ${looks(m)}`, m.instructions].filter(Boolean).join("; ");
        return `${cleanTimes(m).join(", ")}: ${medLabel(m)}${notes ? ` (${notes})` : ""}`;
      })
    : ["Hiện không có thuốc nào phải uống"];
  if (stopped.length) {
    lines.push(`Đã ngừng, KHÔNG uống nữa: ${stopped.map((m) => `${medLabel(m)} (từ ${vnDate(m.stopped_at!)})`).join(", ")}`);
  }
  return lines.join("; ").slice(0, 4000);
}

/** Những thay đổi với thuốc đang uống mà phải có mật khẩu người thân mới được lưu. Thêm thuốc mới thì không cần. */
export function guardedChanges(saved: MedicationItem[], next: MedicationItem[]): string[] {
  const changes: string[] = [];
  for (const med of saved) {
    if (med.stopped_at) continue;
    const now = next.find((m) => m.id === med.id);
    if (!now) {
      changes.push(`Bỏ thuốc ${medLabel(med)}`);
      continue;
    }
    if (medLabel(now) !== medLabel(med)) changes.push(`Đổi ${medLabel(med)} thành ${medLabel(now) || "(để trống)"}`);
    const before = cleanTimes(med).sort().join(", ");
    const after = cleanTimes(now).sort().join(", ");
    if (before !== after) changes.push(`Giờ uống ${medLabel(now)}: ${before || "chưa có"} đổi thành ${after || "không nhắc"}`);
  }
  return changes;
}

export interface SyncPlan {
  upserts: { id: string; data: Partial<CareSchedule>; clearStopped: boolean }[];
  deletes: string[];
}

/**
 * Mỗi (thuốc x giờ uống) trong sổ y bạ là một cữ nhắc. Chỉ trả về phần đang lệch.
 * Cữ người thân tự tắt vẫn giữ tắt; thuốc đã ngừng thì mọi cữ của nó phải tắt.
 * `schedules` phải là danh sách thật từ máy chủ: thiếu cữ cũ thì cữ đang tắt sẽ bị bật lại.
 */
export function planScheduleSync(robotId: string, meds: MedicationItem[], schedules: CareSchedule[]): SyncPlan {
  const plan: SyncPlan = { upserts: [], deletes: [] };
  const wanted = new Set<string>();

  for (const med of meds) {
    for (const time of cleanTimes(med)) {
      const id = `auto_${med.id}_${time.replace(":", "")}`;
      if (wanted.has(id)) continue;
      wanted.add(id);
      const old = schedules.find((s) => s.id === id);
      const data: Partial<CareSchedule> = {
        id,
        robot_id: robotId,
        title: `${med.name} (${med.dosage})`,
        schedule_type: "MEDICATION",
        time_of_day: time,
        voice_prompt_template: reminderPrompt(med),
        source: "medical_record",
        medication_id: med.id
      };
      let clearStopped = false;
      if (!old) data.days_of_week = ALL_DAYS;
      if (med.stopped_at) {
        data.is_active = false;
        data.stopped_at = med.stopped_at;
      } else if (!old) {
        data.is_active = true;
      } else if (old.stopped_at) {
        data.is_active = true;
        clearStopped = true;
      }
      const same = old && !clearStopped && Object.entries(data).every(([k, v]) => (old as any)[k] === v);
      if (!same) plan.upserts.push({ id, data, clearStopped });
    }
  }

  plan.deletes = schedules.filter((s) => s.source === "medical_record" && !wanted.has(s.id)).map((s) => s.id);
  return plan;
}
