"use client";

import React, { useEffect, useState } from "react";
import AnFigure from "@/components/landing/AnFigure";
import { anFonts } from "@/components/landing/fonts";
import { prepareGoogleSignIn, signInWithGoogle } from "@/lib/firebase";

const PREPARE_TIMEOUT_MS = 8000;

// null = người dùng tự đóng cửa sổ Google, không phải lỗi
function signInErrorMessage(code?: string): string | null {
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return null;
    case "auth/popup-blocked":
      return "Trình duyệt vừa chặn cửa sổ Google. Bạn bấm lại lần nữa, hoặc cho phép cửa sổ bật lên nhé.";
    case "auth/network-request-failed":
      return "Mạng đang yếu nên chưa mở được Google. Bạn kiểm tra mạng rồi bấm lại nhé.";
    default:
      return "Đăng nhập chưa được. Bạn bấm lại giúp An nhé.";
  }
}

export default function LoginScreen({ onBack }: { onBack?: () => void }) {
  const [near, setNear] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Chờ Google tải xong mới cho bấm, để cửa sổ mở ngay và không bị chặn. Mạng kẹt thì vẫn mở nút sau vài giây.
  useEffect(() => {
    const done = () => setReady(true);
    const timer = setTimeout(done, PREPARE_TIMEOUT_MS);
    prepareGoogleSignIn().then(done);
    return () => clearTimeout(timer);
  }, []);

  const handleGoogleSignIn = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      console.error("Lỗi đăng nhập Google:", err);
      setError(signInErrorMessage(err?.code));
    } finally {
      setSigningIn(false);
    }
  };

  // An đứng cạnh nút và đổi nét mặt: lỗi thì buồn, đang đăng nhập thì suy nghĩ, rê tới nút thì nháy mắt
  const face = error ? 14 : signingIn ? 2 : near ? 12 : 11;

  return (
    <div className={`an-sky ${anFonts}`}>
      <div className="an-in">
        <div>
          <h1>Chào bạn, An đây!</h1>
          <p>Đăng nhập để xem lịch thuốc, sổ y bạ và nhận tin báo khi người nhà cần giúp. Chỉ người giám hộ mới xem được.</p>
          {error && <p className="an-err" role="alert">{error}</p>}
          <button
            type="button"
            className="an-g"
            onClick={handleGoogleSignIn}
            onPointerEnter={() => setNear(true)}
            onPointerLeave={() => setNear(false)}
            disabled={signingIn || !ready}
          >
            <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.36 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.36 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
              />
            </svg>
            <span>{!ready ? "Đang mở Google..." : signingIn ? "Đang đăng nhập..." : "Đăng nhập bằng Google"}</span>
          </button>
          {onBack && (
            <button type="button" className="an-back" onClick={onBack}>
              Xem An làm được gì
            </button>
          )}
        </div>
        <AnFigure face={face} />
      </div>
    </div>
  );
}
