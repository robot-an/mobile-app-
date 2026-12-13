"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getVietnamNow } from "@/lib/time";

/** Trời tối (18h tới 6h sáng, giờ Việt Nam): phòng bật đèn bàn và các thẻ chuyển sang kính sẫm. */
export function useNight(): boolean {
  const [night, setNight] = useState(false);
  useEffect(() => {
    const tick = () => {
      const hour = parseInt(getVietnamNow().hhmm, 10);
      setNight(hour >= 18 || hour < 6);
    };
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, []);
  return night;
}

/** Phòng khách dựng từ file CAD của An, làm nền cho trang Nhà. */
export default function Room({ night }: { night: boolean }) {
  return (
    <div className="an-room" aria-hidden="true">
      <div className="scene">
        <img key={String(night)} src={`/an/room/${night ? "night" : "day"}-p.webp`} alt="" />
        <div id="an-stage" />
      </div>
    </div>
  );
}

/** Nét mặt sống và câu An nói, gắn đúng lên màn hình của An trong ảnh phòng. */
export function RoomStage({ face, say }: { face: number; say: string }) {
  const [stage, setStage] = useState<HTMLElement | null>(null);
  useEffect(() => setStage(document.getElementById("an-stage")), []);
  if (!stage) return null;
  return createPortal(
    <>
      <i className="face" style={{ backgroundPosition: `${(face % 6) * 20}% ${(Math.floor(face / 6) / 3) * 100}%` }} />
      <p className="say" key={say}>{say}</p>
    </>,
    stage
  );
}
