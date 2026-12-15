import { backendFetch } from "@/lib/backend";

// App đọc bằng ĐÚNG giọng của robot: backend tổng hợp (POST /api/speak), app chỉ phát lại.
// Không lấy được (mất mạng, hết lượt trong ngày, máy chủ bận) thì dùng giọng có sẵn của điện thoại, không im lặng.

const MAX_CHUNK = 200; // backend nhận tối đa 220 ký tự mỗi lần
const FETCH_TIMEOUT_MS = 15000;
const CACHE_SIZE = 12;

export type VoiceState = "loading" | "speaking" | "idle";
export type StateListener = (state: VoiceState) => void;

/** Bỏ ký hiệu Markdown AI hay chèn (**đậm**, # tiêu đề, * gạch đầu dòng) để ô chat không hiện dấu thô. */
export function cleanReply(text: string): string {
  return (text || "")
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, "")
    .replace(/^([ \t]*)[*-][ \t]+/gm, "$1• ")
    .replace(/\*\*|__|`+/g, "")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?;:]|$)/g, "$1$2")
    .trim();
}

/** Bỏ ký hiệu định dạng và biểu tượng để không bị đọc thành tiếng. */
export function speakableText(text: string): string {
  return text
    .replace(/[*_#`>~|•]+/g, " ")
    .replace(/[☀-➿️‍]|[\uD83C-\uD83E][\uDC00-\uDFFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Chia câu trả lời dài thành từng đoạn ngắn, ngắt ở cuối câu để không đứt giữa chừng. */
export function speechChunks(text: string, limit = MAX_CHUNK): string[] {
  const chunks: string[] = [];
  let rest = speakableText(text);
  while (rest.length > limit) {
    const head = rest.slice(0, limit + 1);
    const ends = /[.!?…](?=\s)/g;
    let cut = 0;
    for (let m = ends.exec(head); m; m = ends.exec(head)) cut = m.index + 1;
    if (cut < limit / 3) cut = Math.max(head.lastIndexOf(", "), head.lastIndexOf("; "), head.lastIndexOf(": ")) + 1;
    if (cut < limit / 3) cut = head.lastIndexOf(" ");
    if (cut <= 0) cut = limit;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

let player: HTMLAudioElement | null = null;
let unlocked = false;
let turn = 0; // đọc câu mới hoặc bấm dừng thì các lượt đọc cũ hết hiệu lực
let finishCurrent: (() => void) | null = null;
let listener: StateListener | null = null;
const cache = new Map<string, Promise<string>>(); // câu -> địa chỉ blob của âm thanh

function getPlayer(): HTMLAudioElement {
  if (!player) player = new Audio();
  return player;
}

/** WAV im lặng 0,05 giây (8 kHz, 8 bit, 1 kênh). */
function silentWav(): string {
  const samples = 400;
  const view = new DataView(new ArrayBuffer(44 + samples));
  const ascii = (at: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
  ascii(0, "RIFF"); view.setUint32(4, 36 + samples, true); ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 8000, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  ascii(36, "data"); view.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) view.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([view.buffer], { type: "audio/wav" }));
}

/** Gọi ngay trong thao tác bấm: iPhone chỉ cho phát tiếng (tải về sau đó) trên thẻ audio đã phát trong một lần bấm. */
export function unlockAnVoice(): void {
  if (unlocked || finishCurrent || typeof window === "undefined") return;
  try {
    const audio = getPlayer();
    audio.src = silentWav();
    audio.play().then(() => { unlocked = true; }).catch(() => {});
  } catch {}
}

function fetchSpeech(robotId: string, text: string): Promise<string> {
  const key = `${robotId}|${text}`;
  const known = cache.get(key);
  if (known) return known;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const request = backendFetch("/api/speak", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, robot_id: robotId }),
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`speak ${res.status}`);
      return URL.createObjectURL(await res.blob());
    })
    .finally(() => clearTimeout(timer));

  cache.set(key, request);
  request.catch(() => cache.delete(key)); // lỗi thì lần sau thử lại
  if (cache.size > CACHE_SIZE) {
    const oldest = cache.keys().next().value as string;
    cache.get(oldest)?.then((url) => URL.revokeObjectURL(url)).catch(() => {});
    cache.delete(oldest);
  }
  return request;
}

function playUrl(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = getPlayer();
    let settled = false;
    const done = (error?: unknown) => {
      if (settled) return; // play() báo lỗi muộn sau khi đã dừng: không đụng vào lượt đọc mới
      settled = true;
      audio.onended = null;
      audio.onerror = null;
      finishCurrent = null;
      if (error) reject(error);
      else resolve();
    };
    finishCurrent = () => done();
    audio.onended = () => done();
    audio.onerror = () => done(new Error("audio"));
    audio.src = url;
    audio.play().catch((e) => done(e || new Error("play")));
  });
}

function playDeviceVoice(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "vi-VN";
    utterance.rate = 0.95;
    const done = () => {
      utterance.onend = null;
      utterance.onerror = null;
      finishCurrent = null;
      resolve();
    };
    finishCurrent = done;
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  });
}

export function stopAnVoice(): void {
  turn += 1;
  if (typeof window === "undefined") return;
  const finish = finishCurrent;
  const notify = listener;
  listener = null;
  finish?.();
  if (finish) player?.pause(); // không dừng đoạn im lặng đang mở khóa tiếng cho iPhone
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  notify?.("idle");
}

/** Đọc `text` bằng giọng robot. Lượt đọc sau tự dừng lượt trước. */
export async function speakAsAn(text: string, robotId: string, onState?: StateListener): Promise<void> {
  if (typeof window === "undefined") return;
  stopAnVoice();
  const mine = turn;
  const chunks = speechChunks(text);
  if (chunks.length === 0) return;

  listener = onState ?? null;
  onState?.("loading");
  for (let i = 0; i < chunks.length; i++) {
    try {
      const url = await fetchSpeech(robotId, chunks[i]);
      if (mine !== turn) return;
      onState?.("speaking");
      // Tải trước đoạn kế tiếp trong lúc đang đọc để không bị ngắt quãng
      if (chunks[i + 1]) fetchSpeech(robotId, chunks[i + 1]).catch(() => {});
      await playUrl(url);
      if (mine !== turn) return;
    } catch {
      if (mine !== turn) return;
      // Đọc nốt phần còn lại bằng giọng của máy, không đổi qua đổi lại giữa hai giọng
      onState?.("speaking");
      await playDeviceVoice(chunks.slice(i).join(" "));
      if (mine !== turn) return;
      break;
    }
  }
  listener = null;
  onState?.("idle");
}
