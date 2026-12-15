"use client";

import { useEffect, useState } from "react";
import { db, doc, onSnapshot } from "@/lib/firebase";
import { adoptVoiceChoice } from "@/lib/voice-pref";

export type RobotMode = "companion" | "speech_learning";

/**
 * Chế độ đang chọn của robot, dùng chung cho mọi trang. Lấy từ Cài đặt trước (máy chủ cũng trả lời theo đó), chưa có
 * thì lấy chế độ robot báo về. Bản cũ mỗi nơi đọc một kiểu: tiêu đề ghi "đồng hành" mà trang chat đang "dạy bé nói",
 * còn nút nói nhanh luôn trả lời như với ông bà nên An gọi bé là "cụ".
 */
export function useRobotMode(robotId: string): RobotMode {
  const [chosen, setChosen] = useState<unknown>(null);
  const [reported, setReported] = useState<unknown>(null);

  // Chỉ giữ đúng ô "mode", không dùng useRobotStatus: hook đó đổi mỗi 5 giây và mỗi nhịp robot báo về, làm cả trang
  // chat (tới 100 tin) vẽ lại liên tục nên gõ chữ và cuộn bị khựng.
  useEffect(() => {
    setChosen(null);
    setReported(null);
    const stopConfig = onSnapshot(doc(db, "config", robotId), (snap) => {
      const config = snap.data();
      setChosen(config?.mode ?? null);
      adoptVoiceChoice(config?.auto_speak);
    }, () => {});
    const stopStatus = onSnapshot(doc(db, "status", robotId), (snap) => setReported(snap.data()?.mode ?? null), () => {});
    return () => {
      stopConfig();
      stopStatus();
    };
  }, [robotId]);

  return (chosen ?? reported) === "speech_learning" ? "speech_learning" : "companion";
}
