import React from "react";

/** Một trong 24 nét mặt thật của robot (số thứ tự giống firmware): 0 chờ, 3 đang nói, 5 uống thuốc, 6 báo động... */
export default function AnFace({ n, className = "", label }: { n: number; className?: string; label?: string }) {
  return (
    <span className={`an-face ${className}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <i style={{ backgroundPosition: `${(n % 6) * 20}% ${(Math.floor(n / 6) / 3) * 100}%` }} />
    </span>
  );
}
