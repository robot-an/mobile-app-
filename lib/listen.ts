import { backendFetch } from "@/lib/backend";

export interface Heard {
  user_text: string;
  response_text: string;
  is_emergency: boolean;
  rag_sources_used?: string[];
}

export const NOT_HEARD = "An nghe chưa rõ. Bé bấm micro rồi nói lại cho An nghe nhé!";
export const LISTEN_FAILED = "An đang bận một chút, lát nữa bé đọc lại cho An nghe nhé.";

/** Gửi tiếng bé đọc lên máy chủ để chấm phát âm. null = không nghe thấy lời nào. Ném lỗi khi máy chủ không chấm được. */
export async function sendRecording(robotId: string, wav: Blob): Promise<Heard | null> {
  const res = await backendFetch(`/api/listen?robot_id=${encodeURIComponent(robotId)}`, {
    method: "POST",
    headers: { "Content-Type": "audio/wav" },
    body: wav
  });
  if (!res.ok) throw new Error(`Máy chủ trả lời ${res.status}`);
  const data = (await res.json()).data;
  return data?.heard ? data : null;
}
