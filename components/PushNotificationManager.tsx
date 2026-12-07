"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { backendFetch } from "@/lib/backend";
import { useRobotId } from "@/lib/robot-context";

export const FCM_TOKEN_STORAGE_KEY = "robot_an_fcm_token";

// Đăng ký nhận thông báo đẩy (FCM) trên thiết bị Android/iOS cho các cảnh báo SOS và té ngã.
// Chỉ kích hoạt khi chạy trong ứng dụng đóng gói bằng Capacitor (WebView native).
export default function PushNotificationManager() {
  const robotId = useRobotId();
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined" || !Capacitor.isNativePlatform()) {
      return;
    }

    let cancelled = false;
    const platform = Capacitor.getPlatform();

    const setupPush = async () => {
      try {
        if (platform === "android") {
          await PushNotifications.createChannel({
            id: "emergency_alerts",
            name: "Cảnh báo khẩn cấp SOS & Té ngã",
            description: "Thông báo mức ưu tiên tối đa khi Robot An phát hiện té ngã hoặc bấm nút SOS",
            importance: 5,
            visibility: 1,
            lights: true,
            vibration: true,
            sound: "default",
          });
        }

        let permStatus = await PushNotifications.checkPermissions();
        if (permStatus.receive === "prompt") {
          permStatus = await PushNotifications.requestPermissions();
        }
        if (permStatus.receive !== "granted") {
          console.warn("[FCM] Người dùng chưa cấp quyền thông báo đẩy.");
          return;
        }

        await PushNotifications.register();
      } catch (err) {
        console.warn("[FCM] Không thể khởi tạo PushNotifications:", err);
      }
    };

    const regListenerPromise = PushNotifications.addListener("registration", async (token) => {
      if (cancelled || !token?.value) return;
      try {
        localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token.value);
      } catch (e) {}

      try {
        await backendFetch("/api/fcm-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            robot_id: robotId,
            token: token.value,
            platform,
          }),
        });
      } catch (err) {
        console.warn("[FCM] Không gửi được token thiết bị lên server:", err);
      }
    });

    const errListenerPromise = PushNotifications.addListener("registrationError", (err) => {
      console.warn("[FCM] Lỗi đăng ký FCM token:", err);
    });

    const actionListenerPromise = PushNotifications.addListener(
      "pushNotificationActionPerformed",
      (notification) => {
        if (cancelled) return;
        const eventType = notification.notification?.data?.event_type;
        if (eventType === "FALL_DETECTED" || eventType === "SOS_BUTTON" || eventType === "FALL_UNANSWERED") {
          router.push("/");
        } else {
          router.push("/alerts");
        }
      }
    );

    setupPush();

    return () => {
      cancelled = true;
      regListenerPromise.then((h) => h.remove()).catch(() => {});
      errListenerPromise.then((h) => h.remove()).catch(() => {});
      actionListenerPromise.then((h) => h.remove()).catch(() => {});
    };
  }, [robotId, router]);

  return null;
}
