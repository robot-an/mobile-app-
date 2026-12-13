import React from "react";
import InstallPage, { installButton } from "@/components/InstallPage";

// App chưa có trên Google Play và chưa có file APK trên web (cả hai link đều 404),
// nên Android dùng bản web ghim ra màn hình chính. Khi có link thật thì thêm nút ở đây.
export default function AndroidDownloadPage() {
  return (
    <InstallPage
      title="Cài An lên Android"
      lead="Mở An bằng Chrome rồi ghim ra màn hình chính, dùng như app bình thường."
      action={
        <a href="/?login=1" className={installButton}>
          Mở An
        </a>
      }
      steps={[
        <>Bấm <b>Mở An</b> ở trên, nhớ mở bằng <b>Chrome</b>.</>,
        <>Bấm nút <b>ba chấm</b> ở góc trên bên phải của Chrome.</>,
        <>Chọn <b>Thêm vào màn hình chính</b>, rồi bấm <b>Thêm</b>.</>,
      ]}
    />
  );
}
