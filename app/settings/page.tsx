"use client";

import { ask } from "@/components/Dialog";
import React, { useState, useEffect, useRef } from "react";
import { 
  Settings, 
  User, 
  Volume2, 
  ShieldAlert, 
  Save, 
  CheckCircle,
  LogOut,
  LogIn,
  HeartHandshake,
  Sparkles,
  Phone,
  Sliders,
  Cloud,
  Check,
  RefreshCw,
  Wifi,
  KeyRound,
  Loader2,
  AlertTriangle
} from "lucide-react";
import { 
  auth, 
  onAuthStateChanged, 
  User as FirebaseUser, 
  signInWithGoogle,
  signOutAccount,
  MedicalRecord,
  db,
  doc,
  onSnapshot,
  setDoc,
  getDoc
} from "@/lib/firebase";
import { backendFetch } from "@/lib/backend";
import { useRobotId } from "@/lib/robot-context";
import { setVoiceOn, useVoiceOn } from "@/lib/voice-pref";
import { FCM_TOKEN_STORAGE_KEY } from "@/components/PushNotificationManager";
import UserAvatar from "@/components/UserAvatar";
import AnFace from "@/components/AnFace";
import { useGuardian } from "@/components/GuardianPin";

const MODES = [
  { id: "companion", face: 4, title: "Đồng hành", note: "Cho ông bà", color: "#A9D2FF" },
  { id: "speech_learning", face: 8, title: "Học nói", note: "Cho bé 2 đến 5 tuổi", color: "#FFE08A" }
] as const;

const PERSONAS = [
  { id: "playful", face: 12, title: "Lém lỉnh", note: "Hay đùa, chuyện sức khỏe thì nghiêm túc", color: "#FFB48F" },
  { id: "gentle", face: 10, title: "Ngoan hiền", note: "Lễ phép, nói nhẹ nhàng", color: "#A9DDB8" }
] as const;

function Pick({ face, title, note, color, on, onPick }: { face: number; title: string; note: string; color: string; on: boolean; onPick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className="an-pick" style={{ "--c": color } as React.CSSProperties}>
      <AnFace n={face} />
      <b>{title}</b>
      <span className="s">{note}</span>
    </button>
  );
}

export default function MobileSettingsPage() {
  const robotId = useRobotId();
  const guardian = useGuardian();

  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [mode, setMode] = useState<"companion" | "speech_learning">("companion");
  const [persona, setPersona] = useState<"playful" | "gentle">("playful");
  const [volume, setVolume] = useState<number>(85);
  const [voiceGender, setVoiceGender] = useState<"female" | "male">("female");
  const [speechSpeed, setSpeechSpeed] = useState<"slow" | "normal">("normal");
  const autoSpeak = useVoiceOn();
  const [autoSos, setAutoSos] = useState<boolean>(true);
  const [fallSensitivity, setFallSensitivity] = useState<"low" | "medium" | "high">("medium");
  const [emergencyPhone, setEmergencyPhone] = useState<string>("0912.345.678");

  const [syncStatus, setSyncStatus] = useState<"synced" | "saving" | "idle">("synced");
  const isInitialLoad = useRef(true);
  const autosaveTimerRef = useRef<any>(null);

  // Cấu hình WiFi cho Robot (đổi mạng khi robot đang online qua mạng cũ)
  const [wifiSsid, setWifiSsid] = useState<string>("");
  const [wifiPassword, setWifiPassword] = useState<string>("");
  const [wifiSending, setWifiSending] = useState<boolean>(false);
  const [wifiResetting, setWifiResetting] = useState<boolean>(false);
  const [wifiFeedback, setWifiFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // 1. Theo dõi trạng thái tài khoản
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubAuth();
  }, []);

  // 2. Tải và Lắng Nghe Toàn Bộ Cài Đặt Thời Gian Thực Từ Cloud Firestore
  useEffect(() => {
    // Khôi phục nhanh từ LocalStorage trong khi chờ Firestore
    try {
      const cached = localStorage.getItem(`robot_config_${robotId}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.mode) setMode(parsed.mode);
        if (parsed.persona === "gentle" || parsed.persona === "playful") setPersona(parsed.persona);
        if (parsed.volume !== undefined) setVolume(parsed.volume);
        if (parsed.voice_gender) setVoiceGender(parsed.voice_gender);
        if (parsed.speech_speed) setSpeechSpeed(parsed.speech_speed);
        if (parsed.auto_sos !== undefined) setAutoSos(parsed.auto_sos);
        if (parsed.fall_sensitivity) setFallSensitivity(parsed.fall_sensitivity);
        if (parsed.emergency_phone) setEmergencyPhone(parsed.emergency_phone);
      }
    } catch (e) {}

    // Lắng nghe config collection
    const unsubConfig = onSnapshot(doc(db, "config", robotId), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.mode) setMode(data.mode);
        if (data.persona === "gentle" || data.persona === "playful") setPersona(data.persona);
        if (data.volume !== undefined) setVolume(data.volume);
        if (data.voice_gender) setVoiceGender(data.voice_gender);
        if (data.speech_speed) setSpeechSpeed(data.speech_speed);
        if (data.auto_sos !== undefined) setAutoSos(data.auto_sos);
        if (data.fall_sensitivity) setFallSensitivity(data.fall_sensitivity);
      }
      setTimeout(() => {
        isInitialLoad.current = false;
      }, 500);
    });

    // Lắng nghe mode/persona từ status
    const unsubStatus = onSnapshot(doc(db, "status", robotId), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.mode) setMode(data.mode);
        if (data.persona === "gentle" || data.persona === "playful") setPersona(data.persona);
      }
    });

    // Lắng nghe sđt khẩn cấp từ medical_records
    const unsubPatient = onSnapshot(doc(db, "medical_records", robotId), (snap) => {
      if (snap.exists()) {
        const rec = snap.data() as MedicalRecord;
        if (rec.emergency_contact) {
          setEmergencyPhone(rec.emergency_contact);
        }
      }
    });

    return () => {
      unsubConfig();
      unsubStatus();
      unsubPatient();
    };
  }, [robotId]);

  // 3. Tự Động Lưu Lên Firebase Ngay Khi Thay Đổi (Auto-Save on Change)
  const triggerAutoSave = (newValues: {
    mode?: "companion" | "speech_learning";
    persona?: "playful" | "gentle";
    volume?: number;
    voiceGender?: "female" | "male";
    speechSpeed?: "slow" | "normal";
    autoSpeak?: boolean;
    autoSos?: boolean;
    fallSensitivity?: "low" | "medium" | "high";
    emergencyPhone?: string;
  }) => {
    if (isInitialLoad.current) return;

    const payload = {
      mode: newValues.mode ?? mode,
      persona: newValues.persona ?? persona,
      volume: newValues.volume ?? volume,
      voice_gender: newValues.voiceGender ?? voiceGender,
      speech_speed: newValues.speechSpeed ?? speechSpeed,
      auto_speak: newValues.autoSpeak ?? autoSpeak,
      auto_sos: newValues.autoSos ?? autoSos,
      fall_sensitivity: newValues.fallSensitivity ?? fallSensitivity,
      emergency_phone: newValues.emergencyPhone ?? emergencyPhone
    };

    // Lưu ngay vào localStorage
    try {
      localStorage.setItem(`robot_config_${robotId}`, JSON.stringify(payload));
    } catch (e) {}

    setSyncStatus("saving");

    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(async () => {
      try {
        const configDoc = {
          mode: payload.mode,
          persona: payload.persona,
          volume: payload.volume,
          voice_gender: payload.voice_gender,
          speech_speed: payload.speech_speed,
          auto_speak: payload.auto_speak,
          auto_sos: payload.auto_sos,
          fall_sensitivity: payload.fall_sensitivity,
          updated_at: new Date().toISOString()
        };
        // Lưu Firestore config + configs (khớp cả FE lẫn BE)
        await Promise.all([
          setDoc(doc(db, "config", robotId), configDoc, { merge: true }),
          setDoc(doc(db, "configs", robotId), configDoc, { merge: true }),
        ]);

        // Lưu Firestore status
        await setDoc(doc(db, "status", robotId), {
          mode: payload.mode,
          persona: payload.persona
        }, { merge: true });

        // Lưu Firestore SĐT khẩn cấp
        if (payload.emergency_phone) {
          await setDoc(doc(db, "medical_records", robotId), {
            emergency_contact: payload.emergency_phone
          }, { merge: true });
        }

        // Gửi Backend API
        await backendFetch(`/api/config?robot_id=${robotId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: payload.mode,
            persona: payload.persona,
            volume: payload.volume,
            voice_gender: payload.voice_gender,
            auto_sos: payload.auto_sos
          })
        });

        setSyncStatus("synced");
      } catch (err) {
        setSyncStatus("synced");
      }
    }, 450);
  };

  const handleSendWifiConfig = async () => {
    if (!wifiSsid.trim() || wifiSending) return;
    setWifiSending(true);
    setWifiFeedback(null);
    try {
      const res = await backendFetch(`/api/wifi-config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ robot_id: robotId, ssid: wifiSsid.trim(), password: wifiPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail || "Gửi cấu hình thất bại");
      setWifiFeedback({ type: "success", text: data.message || "Đã gửi cấu hình WiFi mới xuống robot." });
      setWifiPassword("");
    } catch (err: any) {
      setWifiFeedback({ type: "error", text: err?.message || "Không gửi được cấu hình WiFi. Kiểm tra robot có đang online không." });
    } finally {
      setWifiSending(false);
    }
  };

  const handleResetWifi = async () => {
    if (wifiResetting) return;
    if (!(await ask({ title: "Cho robot quên WiFi đang lưu?", message: "Robot sẽ khởi động lại và vào chế độ cấu hình để bạn nhập WiFi mới.", confirm: "Đặt lại WiFi", danger: true }))) return;
    setWifiResetting(true);
    setWifiFeedback(null);
    try {
      const res = await backendFetch(`/api/wifi-reset?robot_id=${robotId}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail || "Đặt lại WiFi thất bại");
      setWifiFeedback({ type: "success", text: data.message || "Đã yêu cầu robot đặt lại WiFi." });
    } catch (err: any) {
      setWifiFeedback({ type: "error", text: err?.message || "Không gửi được lệnh đặt lại WiFi." });
    } finally {
      setWifiResetting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error("Lỗi đăng nhập Google:", error);
    }
  };

  const handleSignOut = async () => {
    try {
      const fcmToken = typeof window !== "undefined" ? localStorage.getItem(FCM_TOKEN_STORAGE_KEY) : null;
      if (fcmToken) {
        try {
          await backendFetch("/api/fcm-token", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ robot_id: robotId, token: fcmToken }),
          });
          localStorage.removeItem(FCM_TOKEN_STORAGE_KEY);
        } catch (e) {}
      }
      await signOutAccount();
    } catch (error) {
      console.error("Lỗi đăng xuất:", error);
    }
  };

  return (
    <div className="an-page select-none"><div className="an-cols">

      {/* 2. CÀI ĐẶT 1: CHẾ ĐỘ HOẠT ĐỘNG (Tự động lưu) */}
      <div className="an-card space-y-3">
        <label className="an-h">
          <span>An chăm ai?</span>
        </label>

        <div className="grid grid-cols-2 gap-3">
          {MODES.map((m) => (
            <Pick key={m.id} {...m} on={mode === m.id} onPick={() => { setMode(m.id); triggerAutoSave({ mode: m.id }); }} />
          ))}
        </div>

        <h2 className="an-h pt-3">Tính cách của An</h2>
        <div className="grid grid-cols-2 gap-3">
          {PERSONAS.map((p) => (
            <Pick key={p.id} {...p} on={persona === p.id} onPick={() => { setPersona(p.id); triggerAutoSave({ persona: p.id }); }} />
          ))}
        </div>
      </div>

      {/* 3. CÀI ĐẶT 2: ÂM LƯỢNG & GIỌNG NÓI AI (Tự động lưu) */}
      <div className="an-card space-y-3.5">
        <label className="an-h">
          <span>Giọng nói</span>
        </label>

        {/* Thanh trượt âm lượng */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800">
            <span>Âm lượng loa</span>
            <span className="text-medical-blue font-bold">{volume}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(e) => {
              const val = parseInt(e.target.value);
              setVolume(val);
              triggerAutoSave({ volume: val });
            }}
            aria-label="Âm lượng loa"
            style={{ "--v": `${volume}%` } as React.CSSProperties}
          />
        </div>

        {/* Tùy chọn giọng đọc & Tốc độ */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-2xs font-bold text-slate-600 mb-1">
              Giọng đọc
            </label>
            <select
              value={voiceGender}
              onChange={(e: any) => {
                const val = e.target.value;
                setVoiceGender(val);
                triggerAutoSave({ voiceGender: val });
              }}
              className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900 focus:border-medical-blue"
            >
              <option value="female">Nữ, ấm áp</option>
              <option value="male">Nam, dứt khoát</option>
            </select>
          </div>

          <div>
            <label className="block text-2xs font-bold text-slate-600 mb-1">
              Tốc độ
            </label>
            <select
              value={speechSpeed}
              onChange={(e: any) => {
                const val = e.target.value;
                setSpeechSpeed(val);
                triggerAutoSave({ speechSpeed: val });
              }}
              className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900 focus:border-medical-blue"
            >
              <option value="normal">Bình thường</option>
              <option value="slow">Chậm cho ông bà</option>
            </select>
          </div>
        </div>

        {/* Toggle Tự động đọc câu trả lời */}
        <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
          <div>
            <p className="text-xs font-bold text-slate-900">Tự động đọc to câu trả lời</p>
            <p className="text-2xs text-slate-500">Đọc ngay khi An trả lời</p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer ml-2 flex-shrink-0">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => {
                const val = e.target.checked;
                setVoiceOn(val);
                triggerAutoSave({ autoSpeak: val });
              }}
              className="sr-only peer"
            />
            <div className="an-toggle"></div>
          </label>
        </div>
      </div>

      {/* 4. CÀI ĐẶT 3: CẢNH BÁO AN TOÀN & SOS (Tự động lưu) */}
      <div className="an-card space-y-3">
        <label className="an-h">
          <span>Khi có chuyện</span>
        </label>

        {/* Toggle Tự động hú còi */}
        <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
          <div>
            <p className="text-xs font-bold text-slate-900">Tự động hú còi khi ngã</p>
            <p className="text-2xs text-slate-500">Kêu to để gọi người tới giúp</p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer ml-2 flex-shrink-0">
            <input
              type="checkbox"
              checked={autoSos}
              onChange={(e) => {
                const val = e.target.checked;
                setAutoSos(val);
                triggerAutoSave({ autoSos: val });
              }}
              className="sr-only peer"
            />
            <div className="an-toggle"></div>
          </label>
        </div>

        {/* Độ nhạy cảm biến ngã */}
        <div>
          <label className="block text-2xs font-bold text-slate-600 mb-1">
            Độ nhạy khi báo ngã
          </label>
          <select
            value={fallSensitivity}
            onChange={(e: any) => {
              const val = e.target.value;
              setFallSensitivity(val);
              triggerAutoSave({ fallSensitivity: val });
            }}
            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900 focus:border-medical-blue"
          >
            <option value="high">Cao, báo cả va chạm nhẹ</option>
            <option value="medium">Vừa, nên dùng</option>
            <option value="low">Thấp, chỉ báo khi ngã mạnh</option>
          </select>
        </div>

        {/* Số điện thoại SOS */}
        <div>
          <label className="block text-2xs font-bold text-slate-600 mb-1 flex items-center gap-1">
            <Phone className="w-3 h-3 text-emerald-600" />
            Số nhận cuộc gọi và SMS khẩn cấp
          </label>
          <input
            type="text"
            value={emergencyPhone}
            onChange={(e) => {
              const val = e.target.value;
              setEmergencyPhone(val);
              triggerAutoSave({ emergencyPhone: val });
            }}
            placeholder="0912.345.678"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900 focus:border-medical-blue"
          />
        </div>
      </div>

      {/* 4a. MẬT KHẨU NGƯỜI THÂN: hỏi trước khi ngừng, bỏ hoặc sửa thuốc */}
      <div className="an-card space-y-3">
        <h2 className="an-h">Mật khẩu người thân</h2>
        <p className="text-sm font-medium text-slate-600">
          An hỏi mật khẩu này trước khi ngừng, bỏ hoặc sửa thuốc, để ông bà hay bé không lỡ tay tắt lời nhắc.
          {guardian.updatedAt && ` Đặt ngày ${new Date(guardian.updatedAt).toLocaleDateString("vi-VN")}.`}
        </p>
        <button type="button" onClick={guardian.manage} disabled={guardian.status === "unknown"} className="an-btn w-full disabled:opacity-40">
          <KeyRound className="w-5 h-5" /> {guardian.status === "set" ? "Đổi mật khẩu" : "Đặt mật khẩu"}
        </button>
      </div>

      {/* 4b. CÀI ĐẶT: KẾT NỐI WIFI CHO ROBOT */}
      <div className="an-card space-y-3">
        <label className="an-h">
          <span>WiFi của robot</span>
        </label>
        <p className="text-2xs text-slate-500 -mt-2 leading-relaxed">
          Dùng khi Robot đang online qua mạng cũ và bạn muốn đổi sang mạng khác. Nếu Robot đang
          offline hoàn toàn (lần đầu thiết lập), hãy kết nối điện thoại vào WiFi <span className=" font-bold">RobotAn-Setup</span> (mật khẩu <span className=" font-bold">anbotsetup</span>) do chính Robot phát ra để chọn mạng nhà và điền mật khẩu.
        </p>

        <div className="space-y-2">
          <input
            type="text"
            value={wifiSsid}
            onChange={(e) => setWifiSsid(e.target.value)}
            placeholder="Tên mạng WiFi (SSID)"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 bg-white focus:border-medical-blue focus:ring-0"
          />
          <input
            type="password"
            value={wifiPassword}
            onChange={(e) => setWifiPassword(e.target.value)}
            placeholder="Mật khẩu WiFi"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 bg-white focus:border-medical-blue focus:ring-0"
          />
        </div>

        {wifiFeedback && (
          <div className={`p-2.5 rounded-xl text-2xs font-bold flex items-start gap-1.5 ${
            wifiFeedback.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"
          }`}>
            {wifiFeedback.type === "success" ? <Check className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /> : <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />}
            <span>{wifiFeedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleSendWifiConfig}
            disabled={!wifiSsid.trim() || wifiSending}
            className="py-2.5 px-3 bg-medical-blue hover:bg-medical-hover text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all disabled:opacity-40"
          >
            {wifiSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
            <span>{wifiSending ? "Đang gửi..." : "Gửi cấu hình"}</span>
          </button>
          <button
            type="button"
            onClick={handleResetWifi}
            disabled={wifiResetting}
            className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all disabled:opacity-40 border border-slate-200"
          >
            {wifiResetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Đặt lại WiFi</span>
          </button>
        </div>
      </div>

      {/* 5. CÀI ĐẶT 4: TÀI KHOẢN NGƯỜI DÙNG */}
      <div className="an-card space-y-2.5">
        <label className="an-h">
          <span>Tài khoản</span>
        </label>

        {user ? (
          <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center space-x-2 min-w-0">
              <UserAvatar user={user} size="sm" className="!rounded-lg" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">
                  {user.displayName || "Người giám hộ"}
                </p>
                <p className="text-2xs text-slate-500 truncate">
                  {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="p-1.5 text-xs text-red-600 hover:bg-red-50 rounded-lg font-bold flex items-center gap-1 flex-shrink-0 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="w-full py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 border border-slate-200 transition-colors"
          >
            <LogIn className="w-4 h-4 text-medical-blue" />
            <span>Đăng nhập bằng Google</span>
          </button>
        )}
      </div>

    </div></div>
  );
}
