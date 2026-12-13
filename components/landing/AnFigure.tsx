import React from "react";
import "./an-brand.css";

// Vị trí màn hình (% của ảnh) đo từ turntable.json: robot góc 0 độ và ảnh cận đầu
const VIEWS = {
  full: { src: "/an/r/a180.webp", w: 720, h: 768, box: { left: "38.7%", top: "26.7%", width: "22.6%", height: "15.9%" } },
  head: { src: "/an/head.webp", w: 1100, h: 1000, box: { left: "34%", top: "36.8%", width: "32%", height: "26.4%" } },
};

/** Robot An đứng yên với một trong 24 nét mặt (số thứ tự giống firmware: 0 chờ, 2 suy nghĩ, 11 xin chào, 14 buồn). */
export default function AnFigure({ view = "full", face = 0 }: { view?: keyof typeof VIEWS; face?: number }) {
  const v = VIEWS[view];
  return (
    <div className="an-fig" aria-hidden="true">
      <img src={v.src} width={v.w} height={v.h} alt="" />
      <i style={{ ...v.box, backgroundPosition: `${(face % 6) * 20}% ${(Math.floor(face / 6) / 3) * 100}%` }} />
    </div>
  );
}
