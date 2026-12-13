"use client";

import React, { useEffect, useRef } from "react";
import { mountLanding } from "./landingEngine";
import { anFonts } from "./fonts";
import "./an-brand.css";

interface AnLandingProps {
  /** Có thì nút "Đăng nhập" mở màn đăng nhập tại chỗ; không có thì đi theo link /?login=1 */
  onLogin?: () => void;
}

// Phần tĩnh viết ở đây, phần chuyển động (xoay robot, bấm thử) nằm trong landingEngine.js và chạy
// trực tiếp trên DOM. Component không có state nên React không ghi đè lên phần đó.
export default function AnLanding({ onLogin }: AnLandingProps) {
  const root = useRef<HTMLDivElement>(null);
  const login = useRef(onLogin);
  login.current = onLogin;

  useEffect(() => {
    if (!root.current) return;
    return mountLanding(root.current, () => {
      if (!login.current) return false;
      login.current();
      return true;
    });
  }, []);

  return (
    <div className={`anl ${anFonts}`} ref={root}>
      <nav aria-label="Chính"><span className="lamp" />
       <a className="logo" href="#dau"><i />An</a><a href="#thu">Bấm thử</a><a href="#xoay">Xem robot</a><a href="#vong">Vòng cổ</a><a className="in" href="/?login=1" data-login>Đăng nhập</a><a className="go" href="#tai">Tải app</a></nav>

      <header className="hero" id="dau">
       <h1>Có An ở nhà</h1>
       <div className="stage fold" id="stage">
        <p className="lede">Robot để bàn trò chuyện với ông bà, nhắc uống thuốc đúng giờ, và nhắn cho bạn khi ông bà cần giúp.</p>
        <div className="cta"><a className="btn k" href="#tai">Tải app</a><a className="btn" href="#thu">Bấm thử An</a><button className="sw" id="sw" role="switch" aria-checked={false} aria-label="Chuyển sang ban đêm"><span /></button></div>
        <div className="bot" id="b1" role="button" tabIndex={0} aria-label="Chọc An"><div className="shade" /><canvas /><div className="face" /><div className="quip" aria-live="polite" /></div>
        <div className="fan">
         <a className="card c1" href="#thu" data-go="med"><u><i data-f="5" /></u><h2>Nhắc thuốc</h2><p>Quên thì An nhắc lại. Vẫn quên thì An nhắn bạn.</p></a>
         <a className="card c2" href="#thu" data-go="chat"><u><i data-f="8" /></u><h2>Trò chuyện</h2><p>Nói tiếng Việt, hỏi gì cũng đáp, và hay trêu.</p></a>
         <a className="card c3" href="#thu" data-go="sos"><u><i data-f="6" /></u><h2>Nút SOS</h2><p>Giữ 3 giây, An đếm ngược rồi báo người nhà.</p></a>
         <a className="card c4" href="#tai"><u><i data-f="18" /></u><h2>Sổ y bạ</h2><p>Lịch thuốc, huyết áp và hồ sơ khám nằm một chỗ.</p></a>
        </div>
       </div>
      </header>

      <section className="try" id="thu"><div className="wrap">
       <div className="top"><h2>Bấm thử một ngày của An</h2>
        <div className="tabs" role="tablist"><span className="lamp" /><button role="tab" data-t="med">Nhắc thuốc</button><button role="tab" data-t="sos">SOS</button><button role="tab" data-t="chat">Trò chuyện</button></div></div>
       <div className="play">
        <div className="room" id="room"><p className="say" id="say" aria-live="polite" />
         <div className="head" id="head"><img src="/an/head.webp" alt="Đầu robot An nhìn từ phía trước" /><div className="face"><b /></div><button className="tap" aria-label="Chạm vào màn hình của An" /></div>
         <div className="ctl" id="ctl" /></div>
        <div className="phone"><div className="scr" id="scr"><div className="clock" id="clock" /><p>Điện thoại của bạn</p><div id="nts" /><div className="none" id="none">Chưa có gì phải lo.</div></div></div>
       </div>
       <p className="note">Bản thử chạy ngay trên trang, không gửi tin thật. Giờ giấc được tua nhanh, lời An là ví dụ.</p>
      </div></section>

      <section className="spin" id="xoay"><div className="wrap">
       <div className="g"><div><h2>Xoay An một vòng</h2><div className="pts" id="pts" /></div>
        <div className="bot" id="b2" role="img" aria-label="Robot An, kéo ngang để xoay"><div className="shade" /><canvas /><div className="face" /></div></div>
       <h3>24 nét mặt, chạm để An đổi</h3><div className="faces" id="faces" />
      </div></section>

      <section className="neck" id="vong"><div className="wrap g">
       <img src="/an/vong.webp" alt="Bản thiết kế 3D vòng cổ An, mặt tròn màu kem, viền xanh rêu" />
       <div><h2>Ra khỏi nhà thì có vòng cổ</h2><p>An đứng trên bàn nên không đi theo ông bà được. Vòng cổ sẽ lo phần đó: phát hiện té ngã và gửi vị trí GPS.</p>
        <ul className="st"><li><svg className="i" viewBox="0 0 18 18"><path d="M4 9l4 4 7-8" /></svg>Đã thiết kế xong mạch</li><li><svg className="i" viewBox="0 0 18 18"><path d="M4 9l4 4 7-8" /></svg>Đã thiết kế xong vỏ</li><li className="no"><svg className="i" viewBox="0 0 18 18"><path d="M9 4v5l3 3" /></svg>Đang làm chiếc chạy thật đầu tiên</li></ul></div>
      </div></section>

      <section className="dl" id="tai"><div className="wrap g">
       <div className="l"><h2>Đưa An về điện thoại</h2><p id="dlp">Mở camera điện thoại, quét đúng mã của máy bạn. Trên Android, mở xong bấm menu Chrome rồi chọn Thêm vào màn hình chính.</p><a className="btn k" href="/?login=1" data-login>Dùng luôn trên web</a></div>
       <div className="qr"><div className="q" id="qi"><img src="/an/qr-ios.svg" alt="Mã QR cài trên iPhone" /><h3>iPhone</h3><p>iOS 15 trở lên</p><a className="btn k" href="/ios">Cài trên iPhone</a></div>
        <div className="q" id="qa"><img src="/an/qr-android.svg" alt="Mã QR cài trên Android" /><h3>Android</h3><p>Mở bằng Chrome</p><a className="btn k" href="/?login=1" data-login>Mở trên Android</a></div></div>
      </div></section>
      <footer><div className="peek"><div className="hd" id="pk"><img src="/an/head.webp" alt="" /><div className="face" /></div></div><div className="wm">Robot An</div><div className="wrap"><span>An không thay bác sĩ. Nguy cấp hãy gọi 115.</span><span>roboaian.com</span></div></footer>
    </div>
  );
}
