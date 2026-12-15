"use client";

import { useEffect, useState } from "react";
import { db, doc, onSnapshot } from "@/lib/firebase";
import { useRobotStatus } from "@/lib/use-robot-status";

export type RobotMode = "companion" | "speech_learning";

/**
 * Chế độ đang chọn của robot, dùng chung cho mọi trang. Lấy từ Cài đặt trước (máy chủ cũng trả lời theo đó), chưa có
 * thì lấy chế độ robot báo về. Bản cũ mỗi nơi đọc một kiểu: tiêu đề ghi "đồng hành" mà trang chat đang "dạy bé nói",
 * còn nút nói nhanh luôn trả lời như với ông bà nên An gọi bé là "cụ".
 */
export function useRobotMode(robotId: string): RobotMode {
  const { status } = useRobotStatus(robotId);
  const [chosen, setChosen] = useState<unknown>(null);

  useEffect(() => {
    setChosen(null);
    return onSnapshot(doc(db, "config", robotId), (snap) => setChosen(snap.data()?.mode ?? null), () => {});
  }, [robotId]);

  return (chosen ?? status?.mode) === "speech_learning" ? "speech_learning" : "companion";
}
