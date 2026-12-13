import { auth, getAppCheckToken } from "@/lib/firebase";

export const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "https://robot-an-backend-4gw0.onrender.com";

// Gọi REST backend kèm Firebase ID token của user đang đăng nhập. Backend từ chối request
// không có token (401) hoặc robot_id không thuộc về user (403) - xem software/backend/api/auth.py.
export async function backendFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const token = await auth.currentUser?.getIdToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  // Lớp bảo vệ "request đến từ app thật": gắn token App Check nếu đã bật (xem lib/firebase.ts).
  // Chưa bật thì trả null và không thêm header - backend đang log-only nên vẫn chấp nhận.
  const appCheckToken = await getAppCheckToken();
  if (appCheckToken) headers.set("X-Firebase-AppCheck", appCheckToken);
  return fetch(`${BACKEND_URL}${path}`, { ...init, headers });
}
