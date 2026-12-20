"use client";

import React, { useLayoutEffect, useRef } from "react";

/**
 * Tấm trượt từ đáy, dựng trên <dialog> của trình duyệt: trình duyệt tự khóa phần phía sau, giữ con trỏ bên trong,
 * đóng bằng Esc hoặc nút quay lại và đặt tấm ở lớp trên cùng, nên không phải tự viết và không phải canh z-index.
 * Gắn vào là mở, gỡ ra là đóng. Phần tử có data-autofocus được chọn sẵn.
 */
export default function Sheet({ onDismiss, label, labelledBy, lightDismiss = false, className = "", children }: {
  onDismiss: () => void;
  label?: string;
  labelledBy?: string;
  /** Chạm ra ngoài cũng đóng. Để tắt với tấm có ô đang điền, kẻo lỡ tay là mất. */
  lightDismiss?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    (dialog.querySelector<HTMLElement>("[data-autofocus]") ?? dialog).focus({ preventScroll: true });
    // Đóng trước khi gỡ thì con trỏ mới được trả về nút vừa bấm
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      aria-labelledby={labelledBy}
      className={`an-sheet ${className}`}
      onCancel={(e) => {
        e.preventDefault();
        onDismiss();
      }}
      onClose={(e) => {
        // Trình duyệt vẫn có thể tự đóng (bấm Esc liên tiếp). Nơi gọi chưa chịu đóng thì mở lại, không để kẹt.
        const dialog = e.currentTarget;
        if (dialog.open || !dialog.isConnected) return;
        onDismiss();
        requestAnimationFrame(() => dialog.isConnected && !dialog.open && dialog.showModal());
      }}
      onClick={(e) => lightDismiss && e.target === e.currentTarget && onDismiss()}
    >
      {children}
    </dialog>
  );
}
