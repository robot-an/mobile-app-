"use client";

import React, { useEffect, useRef, useState } from "react";
import { LucideIcon } from "lucide-react";

export interface SegItem<T extends string> {
  id: T;
  label: string;
  icon?: LucideIcon;
}

/**
 * Thanh chọn có nền trượt liền mạch theo mục vừa bấm: mép đi trước chạy nhanh, mép theo sau chạy chậm
 * nên nền kéo dãn ra rồi co lại. Dùng phím mũi tên để chuyển mục.
 */
export default function SegTabs<T extends string>({ items, value, onChange, label }: {
  items: SegItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ l: number; r: number; way: "fwd" | "back" | "none" }>({ l: 0, r: 0, way: "none" });
  const index = items.findIndex((i) => i.id === value);
  const signature = items.map((i) => i.label).join("|");

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = (animate: boolean) => {
      const btn = el.querySelector<HTMLElement>("[aria-selected=true]");
      if (!btn) return;
      const l = btn.offsetLeft;
      const r = el.scrollWidth - l - btn.offsetWidth;
      setThumb((prev) => prev.l === l && prev.r === r ? prev : ({ l, r, way: !animate || (!prev.l && !prev.r) ? "none" : l >= prev.l ? "fwd" : "back" }));
      // Thanh dài hơn khung thì tự cuộn cho mục đang chọn vào giữa
      el.scrollTo({ left: l - (el.clientWidth - btn.offsetWidth) / 2, behavior: animate ? "smooth" : "auto" });
    };
    measure(true);
    let first = true;
    const observer = new ResizeObserver(() => {
      if (first) first = false;
      else measure(false);
    });
    // Chữ đổi bề rộng khi phông tải xong, nên theo dõi cả từng nút
    observer.observe(el);
    el.querySelectorAll("button").forEach((b) => observer.observe(b));
    return () => observer.disconnect();
  }, [value, signature]);

  const handleKey = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + items.length) % items.length;
    onChange(items[next].id);
    box.current?.querySelectorAll<HTMLElement>("button")[next]?.focus();
  };

  return (
    <div ref={box} className={`an-seg ${items.some((i) => i.icon) ? "icons" : ""}`} role="tablist" aria-label={label} onKeyDown={handleKey}>
      <i className={`thumb ${thumb.way}`} style={{ left: thumb.l, right: thumb.r }} aria-hidden="true" />
      {items.map(({ id, label: text, icon: Icon }) => (
        <button key={id} type="button" role="tab" aria-selected={id === value} tabIndex={id === value ? 0 : -1} onClick={() => onChange(id)}>
          {Icon && <Icon className="w-5 h-5" strokeWidth={2.2} />}
          <span>{text}</span>
        </button>
      ))}
    </div>
  );
}

/** Nội dung của mục đang chọn, trượt vào từ đúng phía người dùng vừa bấm tới. */
export function SlidePane({ index, className = "", children }: { index: number; className?: string; children: React.ReactNode }) {
  const last = useRef(index);
  const way = useRef("");
  if (index !== last.current) {
    way.current = index > last.current ? "from-r" : "from-l";
    last.current = index;
  }
  return <div key={index} className={`an-pane ${way.current} ${className}`}>{children}</div>;
}
