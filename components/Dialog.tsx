"use client";

import React, { useEffect, useState } from "react";
import Sheet from "@/components/Sheet";
import { useStatusShade } from "@/lib/status-bar";

/**
 * Hộp hỏi và báo ngay trong app. Thay cho alert()/confirm() của trình duyệt: hai hộp đó hiện tên miền trên đầu
 * nên người dùng nhận ra ngay đây là trang web. Gọi ask()/notify() ở bất cứ đâu;
 * <DialogHost /> đặt một lần trong khung app.
 */
interface Request {
  id: number;
  title: string;
  message?: string;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  done: (ok: boolean) => void;
}

let open: ((r: Request) => void) | null = null;
let count = 0;

function show(r: Omit<Request, "id" | "done">): Promise<boolean> {
  return new Promise((done) => {
    if (open) return open({ ...r, id: ++count, done });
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

  if (!current) return null;

  return (
    <Sheet key={current.id} className="an-ask" labelledBy="an-ask-title" lightDismiss onDismiss={() => close(false)}>
      <div>
        <h2 id="an-ask-title">{current.title}</h2>
        {current.message && <p>{current.message}</p>}
        {/* Con trỏ bàn phím đặt ở nút an toàn: bấm Enter nhầm không xóa mất gì */}
        <button type="button" data-autofocus={current.cancel ? undefined : true} className={`go ${current.danger ? "danger" : ""}`} onClick={() => close(true)}>
          {current.confirm}
        </button>
        {current.cancel && (
          <button type="button" data-autofocus className="no" onClick={() => close(false)}>
            {current.cancel}
          </button>
        )}
      </div>
    </Sheet>
  );
}
