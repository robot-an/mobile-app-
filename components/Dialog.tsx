"use client";

import React, { useEffect, useRef, useState } from "react";
import { useStatusShade } from "@/lib/status-bar";

/**
 * Hộp hỏi và báo ngay trong app, trượt lên từ đáy. Thay cho alert()/confirm() của trình duyệt: hai hộp đó hiện
 * tên miền trên đầu nên người dùng nhận ra ngay đây là trang web. Gọi ask()/notify() ở bất cứ đâu;
 * <DialogHost /> đặt một lần trong khung app.
 */
interface Request {
  title: string;
  message?: string;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  done: (ok: boolean) => void;
}

let open: ((r: Request) => void) | null = null;

function show(r: Omit<Request, "done">): Promise<boolean> {
  return new Promise((done) => {
    if (open) return open({ ...r, done });
    // Trang nằm ngoài khung app thì vẫn phải hỏi được
    const text = [r.title, r.message].filter(Boolean).join("\n\n");
    if (r.cancel) done(window.confirm(text));
    else {
      window.alert(text);
      done(true);
    }
  });
}

export function ask(options: { title: string; message?: string; confirm: string; danger?: boolean }): Promise<boolean> {
  return show({ ...options, cancel: "Thôi" });
}

export function notify(title: string, message?: string): Promise<boolean> {
  return show({ title, message, confirm: "Đã hiểu" });
}

export default function DialogHost() {
  const [queue, setQueue] = useState<Request[]>([]);
  const safe = useRef<HTMLButtonElement>(null);
  const current = queue[0];

  useEffect(() => {
    open = (r) => setQueue((q) => [...q, r]);
    return () => {
      open = null;
    };
  }, []);

  const close = (ok: boolean) => {
    current?.done(ok);
    setQueue((q) => q.slice(1));
  };

  useStatusShade(!!current, "#0a2342", 0.6);
  // Con trỏ bàn phím đặt ở nút an toàn: bấm Enter nhầm không xóa mất gì
  useEffect(() => safe.current?.focus({ preventScroll: true }), [current]);

  if (!current) return null;

  return (
    <div
      className="an-ask"
      onClick={(e) => e.target === e.currentTarget && close(false)}
      onKeyDown={(e) => e.key === "Escape" && close(false)}
    >
      <div role="alertdialog" aria-modal="true" aria-labelledby="an-ask-title">
        <h2 id="an-ask-title">{current.title}</h2>
        {current.message && <p>{current.message}</p>}
        <button type="button" ref={current.cancel ? undefined : safe} className={`go ${current.danger ? "danger" : ""}`} onClick={() => close(true)}>
          {current.confirm}
        </button>
        {current.cancel && (
          <button type="button" ref={safe} className="no" onClick={() => close(false)}>
            {current.cancel}
          </button>
        )}
      </div>
    </div>
  );
}
