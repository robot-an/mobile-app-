"use client";

import React, { Suspense, useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import InstallPage, { installButton } from "@/components/InstallPage";
import { getIosTargetUrl } from "@/lib/downloadConfig";

function openTarget(url: string) {
  if (!url) return;
  if (url.endsWith(".mobileconfig") || url.endsWith(".ipa")) {
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } else {
    window.location.href = url;
  }
}

function IOSInstall() {
  const searchParams = useSearchParams();
  const method = searchParams.get("method") || undefined;
  const isPreview = searchParams.get("preview") === "true";
  const open = useCallback(() => openTarget(getIosTargetUrl(method)), [method]);

  // Quét mã QR là tải luôn, khỏi bấm thêm
  useEffect(() => {
    if (isPreview) return;
    const timer = setTimeout(open, 400);
    return () => clearTimeout(timer);
  }, [isPreview, open]);

  return (
    <InstallPage
      title="Cài An lên iPhone"
      lead="iPhone sẽ hỏi có cho tải hồ sơ không. Bấm Cho phép, rồi làm theo ba bước dưới đây."
      action={
        <button type="button" onClick={open} className={installButton}>
          Tải lại hồ sơ cài đặt
        </button>
      }
      steps={[
        <>Bấm <b>Đóng</b> ở thông báo vừa hiện.</>,
        <>Mở <b>Cài đặt</b> của iPhone, bấm dòng <b>Đã tải về hồ sơ</b> ở gần trên cùng.</>,
        <>Bấm <b>Cài đặt</b> ở góc trên bên phải. Biểu tượng An sẽ nằm ngoài màn hình chính.</>,
      ]}
    >
      <p className="mt-5 text-base font-medium max-w-md">
        Không muốn cài hồ sơ? Mở <a href="/?login=1" className="font-bold underline underline-offset-4">An trên Safari</a>, bấm
        nút <b>Chia sẻ</b>, chọn <b>Thêm vào MH chính</b>.
      </p>
    </InstallPage>
  );
}

export default function IOSDownloadPage() {
  return (
    <Suspense fallback={<div className="min-h-screen w-full bg-sky-400" />}>
      <IOSInstall />
    </Suspense>
  );
}
