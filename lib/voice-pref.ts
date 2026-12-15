import { useSyncExternalStore } from "react";
import { speakAsAn, stopAnVoice, StateListener, unlockAnVoice } from "@/lib/an-voice";

// Một công tắc loa duy nhất cho máy này: nút loa ở trang chat và "Tự động đọc to" trong Cài đặt là cùng một thứ.
// Bản cũ mỗi trang giữ một công tắc riêng, rời trang chat rồi quay lại là loa tự bật; nhắc thuốc và nút nói nhanh
// thì không xem công tắc nào nên tắt loa rồi An vẫn nói.
const KEY = "an_voice_on";
const listeners = new Set<() => void>();
let remembered: boolean | null = null; // dùng khi trình duyệt không cho lưu

function saved(): boolean | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === null ? remembered : value === "1";
  } catch {
    return remembered;
  }
}

function save(on: boolean) {
  remembered = on;
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
  listeners.forEach((notify) => notify());
}

/** Đọc lúc sắp nói, không giữ giá trị cũ: tắt loa trong lúc An đang nghĩ thì câu trả lời cũng không được đọc. */
export function isVoiceOn(): boolean {
  return saved() ?? true;
}

/** Gọi trong thao tác bấm. Tắt thì An im ngay, kể cả lời nhắc đang đọc. */
export function setVoiceOn(on: boolean): void {
  save(on);
  if (on) unlockAnVoice();
  else stopAnVoice();
}

/** Máy chưa chọn lần nào thì theo lựa chọn đã lưu trong Cài đặt của robot. */
export function adoptVoiceChoice(on: unknown): void {
  if (typeof on === "boolean" && saved() === null) save(on);
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  window.addEventListener("storage", notify); // đổi ở thẻ trình duyệt khác
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}

export function useVoiceOn(): boolean {
  return useSyncExternalStore(subscribe, isVoiceOn, () => true);
}

/** Mọi câu An TỰ nói đều đi qua đây. Người dùng bấm "Nghe lại" thì gọi thẳng speakAsAn. */
export function speakIfOn(text: string, robotId: string, onState?: StateListener): void {
  if (isVoiceOn()) speakAsAn(text, robotId, onState);
}
