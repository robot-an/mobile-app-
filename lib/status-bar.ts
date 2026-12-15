"use client";

import { useEffect } from "react";

// Màu của màn chờ và màn đăng nhập, cũng là màu iPhone thấy đầu tiên lúc mở app
const SKY = "#6cb4ff";

interface Shade {
  color: string;
  alpha: number;
}

let page = SKY;
const shades = new Set<Shade>();

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function cover(base: string, { color, alpha }: Shade): string {
  const top = channels(color);
  return "#" + channels(base).map((c, i) => Math.round(c * (1 - alpha) + top[i] * alpha).toString(16).padStart(2, "0")).join("");
}

// Khi app nằm trên màn hình chính, iPhone tự vẽ một dải màu sau đồng hồ và pin, trang web không chạm tới được.
// Đời máy thì lấy màu đó từ thẻ theme-color, đời khác lấy từ nền trang (biến --bar trong globals.css),
// nên đặt cả hai cho cùng màu với đầu trang thì dải đó mới liền với app.
function repaint() {
  const color = Array.from(shades).reduce(cover, page);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  document.documentElement.style.setProperty("--bar", color);
}

/** Cho dải sau đồng hồ cùng màu với đầu trang đang mở, rời trang thì về lại xanh trời. */
export function useStatusBar(color: string) {
  useEffect(() => {
    page = color;
    repaint();
    return () => {
      page = SKY;
      repaint();
    };
  }, [color]);
}

/** Hộp thoại phủ màn mờ lên app thì dải sau đồng hồ cũng mờ theo. color và alpha lấy đúng màu của màn mờ đó. */
export function useStatusShade(open: boolean, color = "#000000", alpha = 0.6) {
  useEffect(() => {
    if (!open) return;
    const shade = { color, alpha };
    shades.add(shade);
    repaint();
    return () => {
      shades.delete(shade);
      repaint();
    };
  }, [open, color, alpha]);
}

/**
 * App mở từ màn hình chính iPhone (navigator.standalone chỉ có trên iOS). Máy này không có nút quay lại, nên
 * đổi mục ở menu đáy không được chất vào lịch sử: vuốt từ mép trái sẽ lôi cả trang cũ ra như trình duyệt.
 */
export function isIosHomeApp(): boolean {
  return typeof navigator !== "undefined" && (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
