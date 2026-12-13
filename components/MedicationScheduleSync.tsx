"use client";

import { useEffect } from "react";
import {
  CareSchedule,
  MedicationItem,
  collection,
  db,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  query,
  setDoc,
  where
} from "@/lib/firebase";
import { useRobotId } from "@/lib/robot-context";
import { planScheduleSync } from "@/lib/medication";

// Giữ cữ nhắc khớp với danh mục thuốc trong sổ y bạ, ở bất kỳ trang nào của app. Bản cũ chỉ đồng bộ khi mở trang
// Lịch, nên bỏ thuốc trong sổ y bạ xong An vẫn nhắc; và đồng bộ trước khi tải xong lịch nên bật lại cữ đã tắt.
export default function MedicationScheduleSync() {
  const robotId = useRobotId();

  useEffect(() => {
    // null = chưa có bản xác nhận từ máy chủ
    let meds: MedicationItem[] | null = null;
    let schedules: CareSchedule[] | null = null;
    let busy = false;
    let failedPlan = "";
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const sync = async () => {
      if (busy || stopped || !meds || !schedules) return;
      const plan = planScheduleSync(robotId, meds, schedules);
      const digest = JSON.stringify(plan);
      if ((!plan.upserts.length && !plan.deletes.length) || digest === failedPlan) return;
      busy = true;
      // Bản vừa dùng đã cũ kể từ lúc ghi: phải chờ bản mới từ máy chủ rồi mới so tiếp, nếu không sẽ ghi lặp vô tận
      schedules = null;
      try {
        await Promise.all([
          ...plan.upserts.map(({ id, data, clearStopped }) =>
            setDoc(doc(db, "care_schedules", id), clearStopped ? { ...data, stopped_at: deleteField() } : data, { merge: true })
          ),
          ...plan.deletes.map((id) => deleteDoc(doc(db, "care_schedules", id)))
        ]);
      } catch (e) {
        failedPlan = digest; // Bị từ chối thì không ghi lại đúng lệnh đó mãi
        console.warn("Không đồng bộ được cữ thuốc từ sổ y bạ:", e);
      } finally {
        busy = false;
      }
      queueSync();
    };

    // Ngừng thuốc ghi sổ y bạ và cữ nhắc cùng lúc nhưng hai bên báo về lần lượt: chờ đủ cả hai rồi mới so,
    // nếu không cữ vừa ngừng sẽ bị bật lại trong chốc lát
    const queueSync = () => {
      clearTimeout(timer);
      timer = setTimeout(sync, 400);
    };

    const settled = (meta: { fromCache: boolean; hasPendingWrites: boolean }) => !meta.fromCache && !meta.hasPendingWrites;

    const unsubRecord = onSnapshot(doc(db, "medical_records", robotId), { includeMetadataChanges: true }, (snap) => {
      meds = settled(snap.metadata) ? (snap.data()?.medications_list as MedicationItem[] | undefined) ?? null : null;
      queueSync();
    }, () => {});
    const unsubSchedules = onSnapshot(
      query(collection(db, "care_schedules"), where("robot_id", "==", robotId)),
      { includeMetadataChanges: true },
      (snap) => {
        schedules = settled(snap.metadata) ? snap.docs.map((d) => ({ ...d.data(), id: d.id }) as CareSchedule) : null;
        queueSync();
      },
      () => {}
    );

    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubRecord();
      unsubSchedules();
    };
  }, [robotId]);

  return null;
}
