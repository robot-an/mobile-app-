"use client";

import { ask, notify } from "@/components/Dialog";
import React, { memo, useCallback, useState, useEffect, useRef } from "react";
import {
  Send,
  Mic,
  MicOff,
  Sparkles,
  AlertTriangle,
  History,
  Plus,
  Trash2,
  Search,
  X,
  MessageSquare,
  Check,
  Clock,
  Volume2,
  VolumeX,
  Radio,
  FileText,
  Menu
} from "lucide-react";
import { 
  ChatSession,
  db, 
  doc, 
  onSnapshot, 
  auth, 
  onAuthStateChanged, 
  User as FirebaseUser,
  collection,
  addDoc,
  setDoc,
  deleteDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp
} from "@/lib/firebase";
import { backendFetch } from "@/lib/backend";
import { useRobotId } from "@/lib/robot-context";
import { useRobotMode } from "@/lib/use-robot-mode";
import { canRecord, recordWav, Recording } from "@/lib/record-wav";
import { Heard, LISTEN_FAILED, NOT_HEARD, sendRecording } from "@/lib/listen";
import { cleanReply, speakAsAn, stopAnVoice, unlockAnVoice, VoiceState } from "@/lib/an-voice";
import { isVoiceOn, setVoiceOn, useVoiceOn } from "@/lib/voice-pref";
import UserAvatar from "@/components/UserAvatar";
import AnFace from "@/components/AnFace";

interface Message {
  id: string;
  session_id?: string;
  sender: "user" | "bot";
  text: string;
  isEmergency?: boolean;
  rag_sources?: string[];
  time: string;
  timestamp?: any;
}

// Phiên robot nói chuyện qua mic dài ra mãi: chỉ hiện các tin MỚI NHẤT.
const MAX_SHOWN_MESSAGES = 100;

function messageMillis(timestamp: any): number {
  return typeof timestamp?.toMillis === "function" ? timestamp.toMillis() : Number.MAX_SAFE_INTEGER;
}

function greetingMessage(mode: "companion" | "speech_learning"): Message {
  return {
    id: "init_1",
    sender: "bot",
    text: mode === "companion"
      ? "Cháu chào bác ạ! Bác muốn hỏi gì cháu?"
      : "An chào bé! Bé bấm micro rồi nói với An nhé. Thích nghe truyện thì bảo: kể chuyện đi!",
    time: "Vừa xong"
  };
}

// Ghi nhớ từng bóng tin: gõ chữ hay đổi trạng thái loa chỉ vẽ lại đúng bóng liên quan, không phải cả trăm tin
const Bubble = memo(function Bubble({ msg, user, voiceState, onSpeak }: {
  msg: Message;
  user: FirebaseUser | null;
  voiceState: VoiceState;
  onSpeak: (text: string) => void;
}) {
  const speaking = voiceState !== "idle";
  return (
    <div
      className={`flex items-end gap-2 ${
        msg.sender === "user" ? "justify-end" : "justify-start"
      }`}
    >
      {msg.sender === "bot" && (
        <AnFace n={msg.isEmergency ? 6 : 4} className="w-11 !rounded-lg" />
      )}

      <div className={`max-w-[82%] px-4 py-3 rounded-2xl text-sm leading-relaxed ${
        msg.sender === "user"
          ? "bg-medical-blue text-white rounded-br-xs"
          : msg.isEmergency
          ? "bg-red-100 text-red-700 font-semibold rounded-bl-xs"
          : "bg-white text-slate-900 rounded-bl-xs"
      }`}>
        {msg.isEmergency && (
          <div className="flex items-center gap-1 text-red-600 font-bold text-2xs mb-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Báo động khẩn cấp!
          </div>
        )}

        <p className="an-sel whitespace-pre-line">{msg.sender === "bot" ? cleanReply(msg.text) : msg.text}</p>

        {msg.rag_sources && msg.rag_sources.length > 0 && (
          <div className="mt-1.5 pt-1 border-t border-slate-100 flex items-center gap-1 text-2xs text-emerald-700 font-semibold">
            <FileText className="w-3 h-3 text-emerald-600" />
            <span>Đã xem sổ y bạ và cẩm nang y tế</span>
          </div>
        )}

        <div className="flex items-center justify-between mt-1 pt-0.5">
          {msg.sender === "bot" && (
            <button
              onClick={() => {
                if (speaking) {
                  stopAnVoice();
                  return;
                }
                unlockAnVoice();
                onSpeak(msg.text);
              }}
              className="text-slate-400 hover:text-medical-blue transition-colors p-1.5 -m-1 flex items-center gap-1 text-2xs font-semibold"
              title={speaking ? "Dừng đọc" : "Nghe lại"}
            >
              {speaking
                ? <><VolumeX className="w-3.5 h-3.5" /> {voiceState === "loading" ? "An chuẩn bị đọc..." : "Dừng"}</>
                : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          )}
          <span className={`text-2xs block ml-auto font-medium opacity-60 ${
            msg.sender === "user" ? "text-blue-100" : "text-slate-400"
          }`}>
            {msg.time}
          </span>
        </div>
      </div>

      {msg.sender === "user" && (
        <UserAvatar user={user} size="sm" className="w-7 h-7 !rounded-lg mb-1 text-2xs" />
      )}
    </div>
  );
}, (a, b) => a.user === b.user && a.voiceState === b.voiceState && a.onSpeak === b.onSpeak &&
  a.msg.id === b.msg.id && a.msg.text === b.msg.text && a.msg.time === b.msg.time && a.msg.isEmergency === b.msg.isEmergency);

export default function MobileChatPage() {
  const robotId = useRobotId();
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const mode = useRobotMode(robotId);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  // Quản lý Voice (STT & TTS)
  const [isListening, setIsListening] = useState(false);
  const autoSpeak = useVoiceOn();
  const [voice, setVoice] = useState<{ text: string; state: VoiceState }>({ text: "", state: "idle" });
  const chatSpeakingRef = useRef(false);
  const recognitionRef = useRef<any>(null);
  const recordingRef = useRef<Recording | null>(null);

  // Quản lý Fullscreen Sidebar
  const [showSidebar, setShowSidebar] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>("");
  // Tự chuyển sang phiên vừa cập nhật (robot vừa nói chuyện thì hiện ngay), trừ khi người dùng tự chọn một phiên
  // cũ hoặc đang mở cuộc trò chuyện mới chưa gửi.
  const followLatestRef = useRef(true);
  const [searchQuery, setSearchQuery] = useState("");

  const [messages, setMessages] = useState<Message[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  // Chỉ cuộn đúng khung tin nhắn. scrollIntoView cuộn luôn cả trang bên ngoài, trên iPhone đầu trang bị đẩy lệch.
  const scrollToBottom = () => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const reco = new SpeechRecognition();
        reco.lang = "vi-VN";
        reco.continuous = false;
        reco.interimResults = false;

        reco.onresult = (event: any) => {
          const spokenText = event.results[0][0].transcript;
          if (spokenText) {
            setInput(spokenText);
            handleSend(spokenText);
          }
          setIsListening(false);
        };

        reco.onerror = () => setIsListening(false);
        reco.onend = () => setIsListening(false);

        recognitionRef.current = reco;
      }
    }
  }, [currentSessionId, mode]);

  // Rời trang chat thì An thôi đọc câu trả lời (không tắt lời nhắc thuốc đang đọc)
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false; // câu trả lời về sau khi đã rời trang thì không đọc
      if (chatSpeakingRef.current) stopAnVoice();
      cancelRecording();
    };
  }, []);

  const cancelRecording = () => {
    const recording = recordingRef.current;
    recordingRef.current = null;
    recording?.cancel();
  };

  // Lời nhắn của An chỉ hiện trên máy, không lưu vào đoạn chat
  const sayLocally = (text: string) => {
    setMessages((prev) => [...prev, { id: "local_" + Date.now(), session_id: currentSessionId, sender: "bot", text, time: "Vừa xong" }]);
    if (mountedRef.current && isVoiceOn()) speakVietnamese(text);
  };

  // Bé tập nói: gửi tiếng thật để An chấm phát âm
  const listenToChild = async () => {
    const recording = recordWav();
    recordingRef.current = recording;
    setIsListening(true);
    let wav: Blob | null = null;
    let micError = false;
    try {
      wav = await recording.result;
    } catch (e) {
      micError = true;
    }
    if (recordingRef.current !== recording) return; // đã hủy hoặc rời trang
    recordingRef.current = null;
    setIsListening(false);
    if (micError) {
      notify("Chưa mở được micro", "Bạn cho phép trang này dùng micro rồi thử lại nhé.");
      return;
    }
    if (!wav) {
      sayLocally(NOT_HEARD);
      return;
    }
    setLoading(true);
    let heard: Heard | null;
    try {
      heard = await sendRecording(robotId, wav);
    } catch (e) {
      console.error("Lỗi gửi tiếng bé đọc:", e);
      setLoading(false);
      sayLocally(LISTEN_FAILED);
      return;
    }
    setLoading(false);
    if (heard) await handleSend(heard.user_text, heard);
    else sayLocally(NOT_HEARD);
  };

  const speakVietnamese = useCallback((text: string) => {
    speakAsAn(text, robotId, (state) => {
      chatSpeakingRef.current = state !== "idle";
      setVoice({ text, state });
    });
  }, [robotId]);

  const toggleVoiceInput = () => {
    unlockAnVoice();
    stopAnVoice(); // không để mic nghe lại chính giọng An
    if (recordingRef.current) {
      recordingRef.current.finish();
      return;
    }
    if (mode === "speech_learning" && canRecord()) {
      if (!loading) listenToChild();
      return;
    }
    if (!recognitionRef.current) {
      notify("Máy này chưa nghe được giọng nói", "Bạn có thể gõ tin nhắn cho An.");
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      setIsListening(true);
      try {
        recognitionRef.current.start();
      } catch (e) {
        setIsListening(false);
      }
    }
  };

  useEffect(() => {
    try {
      const q = query(
        collection(db, "chat_sessions"),
        where("robot_id", "==", robotId),
        orderBy("updated_at", "desc"),
        limit(30)
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const loadedSessions: ChatSession[] = [];
        snapshot.forEach((docSnap) => {
          loadedSessions.push({ id: docSnap.id, ...docSnap.data() } as ChatSession);
        });
        setSessions(loadedSessions);

        if (followLatestRef.current && loadedSessions.length > 0) {
          setCurrentSessionId(loadedSessions[0].id);
        }
      });

      return () => unsubscribe();
    } catch (err) {}
  }, [robotId]);

  useEffect(() => {
    if (!currentSessionId) {
      setMessages([greetingMessage(mode)]);
      return;
    }

    try {
      // Chỉ lọc bằng (==), sắp xếp ở máy: không cần thêm chỉ mục ghép chiều giảm dần. Bản cũ orderBy tăng dần +
      // limit(50) chỉ lấy 50 tin ĐẦU của phiên, nên khi phiên robot dài quá 50 tin thì tin mới không bao giờ hiện.
      const q = query(
        collection(db, "chat_history"),
        where("robot_id", "==", robotId),
        where("session_id", "==", currentSessionId)
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        if (snapshot.empty) {
          // Phiên vừa tạo khi gửi tin: giữ tin đang chờ; phiên trống khác: không để lại tin của phiên trước
          setMessages((prev) => prev.some((m) => m.session_id === currentSessionId) ? prev : [greetingMessage(mode)]);
        } else {
          const loadedMsgs: Message[] = [];
          snapshot.forEach((docSnap) => {
            // Tin vừa ghi chưa có giờ máy chủ: dùng giờ ước tính để xếp đúng thứ tự
            const data = docSnap.data({ serverTimestamps: "estimate" });
            const timeStr = data.timestamp?.toDate 
              ? data.timestamp.toDate().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
              : "Vừa xong";

            loadedMsgs.push({
              id: docSnap.id,
              session_id: data.session_id,
              sender: data.sender,
              text: data.text,
              isEmergency: data.isEmergency,
              rag_sources: data.rag_sources_used,
              time: timeStr,
              timestamp: data.timestamp
            });
          });
          loadedMsgs.sort((a, b) => messageMillis(a.timestamp) - messageMillis(b.timestamp));
          setMessages(loadedMsgs.slice(-MAX_SHOWN_MESSAGES));
        }
      });

      return () => unsubscribe();
    } catch (err) {}
  }, [robotId, currentSessionId, mode]);

  const handleStartNewChat = () => {
    followLatestRef.current = false; // giữ màn chat mới đang trống, không nhảy sang phiên robot vừa cập nhật
    setCurrentSessionId("");
    setMessages([
      {
        id: "new_" + Date.now(),
        sender: "bot",
        text: mode === "companion"
          ? "Dạ, cháu Kiến An sẵn sàng cho cuộc trò chuyện mới cùng Bác. Bác muốn hỏi điều gì ạ?"
          : "Chào bé yêu! Bắt đầu đoạn chat mới cùng Chú Kiến An nào!",
        time: "Vừa xong"
      }
    ]);
    setShowSidebar(false);
  };

  const handleClearCurrentChat = async () => {
    if (!(await ask({ title: "Xóa hết tin nhắn trong đoạn chat này?", confirm: "Xóa tin nhắn", danger: true }))) return;

    if (currentSessionId) {
      try {
        const q = query(
          collection(db, "chat_history"),
          where("robot_id", "==", robotId),
          where("session_id", "==", currentSessionId)
        );
        const snap = await getDocs(q);
        snap.forEach(async (d) => {
          await deleteDoc(d.ref);
        });

        await setDoc(doc(db, "chat_sessions", currentSessionId), {
          last_message: "Đã xóa sạch nội dung",
          updated_at: serverTimestamp()
        }, { merge: true });
      } catch (err) {}
    }

    setMessages([
      {
        id: "cleared_" + Date.now(),
        sender: "bot",
        text: mode === "companion"
          ? "Đã làm sạch cuộc trò chuyện. Cháu Kiến An luôn sẵn sàng hỗ trợ Bác bất cứ lúc nào!"
          : "Đã làm sạch cuộc trò chuyện! Cùng chú Kiến An bắt đầu lại nào!",
        time: "Vừa xong"
      }
    ]);
    setShowSidebar(false);
  };

  const handleDeleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!(await ask({ title: "Xóa lịch sử đoạn chat này?", confirm: "Xóa đoạn chat", danger: true }))) return;

    try {
      await deleteDoc(doc(db, "chat_sessions", sessionId));
      const q = query(
        collection(db, "chat_history"),
        where("robot_id", "==", robotId),
        where("session_id", "==", sessionId)
      );
      const snap = await getDocs(q);
      snap.forEach(async (d) => {
        await deleteDoc(d.ref);
      });

      if (currentSessionId === sessionId) {
        handleStartNewChat();
      }
    } catch (err) {}
  };

  // `answer`: câu trả lời đã có sẵn (bé đọc bằng giọng nói), khỏi hỏi máy chủ lần nữa
  const handleSend = async (textToSend?: string, answer?: Heard) => {
    const queryText = (textToSend || input).trim();
    if (!queryText || loading) return;

    const timeNow = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    let activeSessionId = currentSessionId;

    if (!activeSessionId) {
      try {
        const titleSnippet = queryText.length > 25 ? queryText.slice(0, 25) + "..." : queryText;
        const newSessionRef = await addDoc(collection(db, "chat_sessions"), {
          robot_id: robotId,
          title: titleSnippet,
          mode: mode,
          last_message: queryText,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
          user_uid: user?.uid || "anonymous"
        });
        activeSessionId = newSessionRef.id;
        followLatestRef.current = true; // phiên vừa tạo là phiên mới nhất
        setCurrentSessionId(activeSessionId);
      } catch (err) {
        activeSessionId = "local_session_" + Date.now();
        setCurrentSessionId(activeSessionId);
      }
    }

    const tempUserMsg: Message = {
      id: "temp_" + Date.now(),
      session_id: activeSessionId,
      sender: "user",
      text: queryText,
      time: timeNow
    };
    setMessages(prev => [...prev, tempUserMsg]);
    setInput("");
    setLoading(true);

    try {
      // Lưu câu hỏi và hỏi An cùng lúc, không bắt An chờ hai lần ghi xong mới bắt đầu nghĩ
      const saved = Promise.all([
        addDoc(collection(db, "chat_history"), {
          session_id: activeSessionId,
          robot_id: robotId,
          sender: "user",
          text: queryText,
          user_uid: user?.uid || "anonymous",
          timestamp: serverTimestamp()
        }),
        setDoc(doc(db, "chat_sessions", activeSessionId), {
          last_message: queryText,
          updated_at: serverTimestamp()
        }, { merge: true })
      ]).catch((e) => console.error("Lỗi lưu câu hỏi:", e));

      const data = answer ? { success: true, data: answer } : await (await backendFetch(`/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: queryText,
          mode: mode,
          robot_id: robotId
        })
      })).json();

      const replyText = (data.success && data.data?.response_text)
        ? data.data.response_text
        : mode === "companion" ? "Cháu chưa trả lời được, bác hỏi lại cháu sau một phút nhé." : LISTEN_FAILED;
      const isEmergency = data.data?.is_emergency || false;
      const ragSources = data.data?.rag_sources_used || [];

      // Xem công tắc loa lúc này, không phải lúc bấm gửi: có thể vừa tắt trong khi An đang nghĩ
      if (replyText && mountedRef.current && isVoiceOn()) {
        speakVietnamese(replyText);
      }

      await saved; // câu hỏi phải vào đoạn chat trước câu trả lời
      await addDoc(collection(db, "chat_history"), {
        session_id: activeSessionId,
        robot_id: robotId,
        sender: "bot",
        text: replyText,
        isEmergency: isEmergency,
        rag_sources_used: ragSources,
        timestamp: serverTimestamp()
      });

      try {
        await setDoc(doc(db, "chat_sessions", activeSessionId), {
          last_message: replyText,
          updated_at: serverTimestamp()
        }, { merge: true });
      } catch (e) {}

    } catch (err) {
      console.error("Lỗi gửi tin nhắn:", err);
    } finally {
      setLoading(false);
    }
  };

  const filteredSessions = sessions.filter(s =>
    s.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.last_message?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatSessionDate = (timestamp: any) => {
    if (!timestamp) return "Vừa xong";
    try {
      const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
      return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) + 
             " " + date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "Gần đây";
    }
  };

  return (
    <div className="an-chat">
      {/* 1. THANH ĐIỀU KHIỂN CHAT CỐ ĐỊNH PHÍA TRÊN */}
      <div className="bg-white px-4 pb-3 flex items-center justify-between shadow-xs flex-shrink-0 z-10">
        <div className="flex items-center space-x-2">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <p className="text-xs font-bold text-slate-800">
            {mode === "companion" ? "Đang đồng hành" : "Đang dạy bé nói"}
          </p>
        </div>

        {/* Nút Loa & Nút Menu Slidebar */}
        <div className="flex items-center space-x-1.5">
          <button
            onClick={() => setVoiceOn(!autoSpeak)}
            className={`w-11 h-11 grid place-items-center rounded-xl border transition-colors ${
              autoSpeak 
                ? "bg-emerald-50 text-emerald-700 border-emerald-300" 
                : "bg-slate-100 text-slate-400 border-slate-200"
            }`}
            title={autoSpeak ? "Tắt giọng nói" : "Bật giọng nói"}
          >
            {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => setShowSidebar(true)}
            className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-medical-blue hover:bg-medical-hover text-white font-bold text-xs shadow-xs active:scale-95 transition-transform"
            title="Mở menu quản lý & lịch sử"
          >
            <Menu className="w-3.5 h-3.5" />
            <span>Đoạn chat cũ</span>
          </button>
        </div>
      </div>

      {/* 2. KHU VỰC CUỘN TIN NHẮN DUY NHẤT (OVERSCROLL CONTAIN) */}
      <div ref={listRef} className="flex-1 overflow-y-auto p-4 space-y-4 overscroll-contain">
        {messages.map((msg) => (
          <Bubble
            key={msg.id}
            msg={msg}
            user={user}
            voiceState={voice.text === msg.text ? voice.state : "idle"}
            onSpeak={speakVietnamese}
          />
        ))}

        {loading && (
          <div className="flex items-center space-x-2 bg-white px-3 py-2 rounded-xl border border-slate-200 w-fit text-xs text-slate-500 shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-medical-blue animate-spin" />
            <span>An đang nghĩ...</span>
          </div>
        )}

        {isListening && (
          <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between text-xs text-red-700 font-bold animate-pulse">
            <div className="flex items-center space-x-2">
              <Radio className="w-4 h-4 text-red-600 animate-spin" />
              <span>{mode === "companion" ? "Đang nghe... Hãy nói đi!" : "An đang nghe, bé đọc to lên nào!"}</span>
            </div>
            <button
              onClick={() => {
                cancelRecording();
                setIsListening(false);
              }}
              className="text-slate-500 hover:text-red-700 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

      </div>

      {/* 4. THANH NHẬP TIN NHẮN CỐ ĐỊNH ĐÁY */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (autoSpeak) unlockAnVoice();
          handleSend();
        }}
        className="p-2.5 bg-white flex items-center gap-2 flex-shrink-0 z-10"
      >
        <button
          type="button"
          onClick={toggleVoiceInput}
          className={`w-12 h-12 grid place-items-center flex-shrink-0 rounded-xl transition-all ${
            isListening
              ? "bg-red-600 text-white animate-bounce shadow-xs"
              : "bg-blue-100 text-slate-900 hover:bg-blue-200"
          }`}
          title="Nói giọng nói"
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-medical-blue" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isListening 
              ? "Đang lắng nghe..." 
              : mode === "companion"
              ? "Hỏi An bất cứ gì..."
              : "Nói cùng An..."
          }
          className="flex-1 min-w-0 h-12 px-4 rounded-xl border border-slate-200 focus:border-medical-blue focus:ring-0 text-sm bg-slate-50 text-slate-900 font-medium"
        />

        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="w-12 !h-12 grid place-items-center flex-shrink-0 bg-medical-blue hover:bg-medical-hover text-white rounded-xl font-bold disabled:opacity-40 transition-transform active:scale-95"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* ========================================================================= */}
      {/* 5. SLIDEBAR TRONG KHUNG DI ĐỘNG (LỊCH SỬ CHAT + CLEAR CHAT + CẨM NANG)     */}
      {/* ========================================================================= */}
      {showSidebar && (
        <div className="absolute inset-0 z-50 bg-white flex flex-col animate-slideRight">
          
          {/* Header Slidebar */}
          <div className="p-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center space-x-2">
              <AnFace n={8} className="w-12" />
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Các đoạn chat
                </h3>
                <p className="text-2xs text-slate-500 font-medium">
                  Xem lại hoặc bắt đầu đoạn mới
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowSidebar(false)}
              className=" p-1.5 rounded-xl hover:bg-slate-200 text-slate-600 transition-colors flex items-center gap-1 text-xs font-bold"
              title="Đóng menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

            {/* Cụm Nút Hành Động: Đoạn chat mới & Xóa sạch chat */}
            <div className="p-3 border-b border-slate-200 bg-white grid grid-cols-2 gap-2 flex-shrink-0">
              <button
                onClick={handleStartNewChat}
                className="py-2 px-3 bg-medical-blue hover:bg-medical-hover text-white rounded-xl font-bold text-xs flex items-center justify-center space-x-1.5 shadow-xs active:scale-98 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Đoạn chat mới</span>
              </button>

              <button
                onClick={handleClearCurrentChat}
                className="py-2 px-3 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-bold text-xs flex items-center justify-center space-x-1.5 active:scale-98 transition-all"
                title="Xóa toàn bộ tin nhắn đoạn chat này"
              >
                <Trash2 className="w-3.5 h-3.5 text-red-600" />
                <span>Xóa sạch chat</span>
              </button>
            </div>

            {/* Lịch sử */}
            <div className="p-2.5 bg-slate-100 border-b border-slate-200 flex items-center space-x-1.5 flex-shrink-0">
              <History className="w-3.5 h-3.5 text-medical-blue" />
              <span className="text-xs font-bold text-slate-700">Lịch sử ({sessions.length})</span>
            </div>

            {(
              <div className="flex-1 flex flex-col min-h-0 bg-white">
                <div className="p-2.5 border-b border-slate-100">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm lại nội dung đã trao đổi..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50 focus:border-medical-blue focus:ring-0"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2 pb-28">
                  {filteredSessions.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 space-y-1.5">
                      <MessageSquare className="w-8 h-8 mx-auto opacity-40" />
                      <p className="text-xs font-semibold">Chưa có lịch sử nào</p>
                      <p className="text-2xs text-slate-500">Hãy bắt đầu nhắn tin với Robot An!</p>
                    </div>
                  ) : (
                    filteredSessions.map((sess) => {
                      const isCurrent = sess.id === currentSessionId;
                      return (
                        <div
                          key={sess.id}
                          onClick={() => {
                            // Chọn phiên mới nhất = tiếp tục theo dõi trực tiếp; chọn phiên cũ = đứng yên ở phiên đó
                            followLatestRef.current = sess.id === sessions[0]?.id;
                            setCurrentSessionId(sess.id);
                            setShowSidebar(false);
                          }}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between group ${
                            isCurrent
                              ? "border-medical-blue bg-blue-50/50 shadow-xs"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="flex items-center space-x-1.5 min-w-0">
                              <AnFace n={sess.mode === "speech_learning" ? 8 : 4} className="w-9 !rounded-md" />
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {sess.title || "Cuộc trò chuyện"}
                              </p>
                            </div>
                            <button
                              onClick={(e) => handleDeleteSession(sess.id, e)}
                              title="Xóa đoạn chat này"
                              className="p-1 text-slate-400 hover:text-red-600 rounded-lg hover:bg-slate-100 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <p className="text-2xs text-slate-500 truncate mt-1">
                            {cleanReply(sess.last_message || "") || "Xem nội dung..."}
                          </p>

                          <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100 text-2xs text-slate-400 font-medium">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3 text-medical-blue" />
                              {formatSessionDate(sess.updated_at)}
                            </span>
                            {isCurrent && (
                              <span className="text-medical-blue font-bold flex items-center gap-0.5">
                                <Check className="w-3 h-3" /> Đang mở
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

        </div>
      )}
    </div>
  );
}
