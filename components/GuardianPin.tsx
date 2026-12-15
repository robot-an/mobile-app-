"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, KeyRound, Loader2, X } from "lucide-react";
import { confirmGuardianAccount, db, doc, onSnapshot, prepareGoogleSignIn, runTransaction } from "@/lib/firebase";
import { useRobotId } from "@/lib/robot-context";
import { useStatusShade } from "@/lib/status-bar";
import {
  GuardianPinRecord,
  PIN_LENGTH,
  TryState,
  afterWrongPin,
  createPin,
  pinProblem,
  triesLeft,
  verifyPin
} from "@/lib/guardian-pin";

export interface GuardianRequest {
  title: string;
  lines: string[];        // Nói rõ việc sắp làm, để người thân biết mình đang đồng ý điều gì
  mustAgree?: string;     // Câu phải tích vào trước khi bấm được nút
  confirmLabel: string;
}

// "unknown": chưa hỏi được máy chủ. Không được coi như "chưa có", nếu không tắt mạng là đặt lại được mật khẩu.
type PinState = { status: "unknown" } | { status: "none" } | { status: "set"; record: GuardianPinRecord };
type View = "verify" | "create" | "forgot" | "change";

interface GuardianValue {
  status: PinState["status"];
  updatedAt: string | null;
  /** Hỏi mật khẩu người thân. true = đã xác nhận, false = thôi không làm nữa. */
  ask: (request: GuardianRequest) => Promise<boolean>;
  /** Mở bảng đặt hoặc đổi mật khẩu. */
  manage: () => void;
}

const GuardianContext = createContext<GuardianValue | null>(null);

export function useGuardian() {
  const value = useContext(GuardianContext);
  if (!value) throw new Error("useGuardian must be used inside GuardianProvider");
  return value;
}

const TRIES_KEY = (robotId: string) => `guardian_pin_tries_${robotId}`;

function readTries(robotId: string): TryState {
  try {
    const saved = JSON.parse(localStorage.getItem(TRIES_KEY(robotId)) || "");
    if (typeof saved.fails === "number" && typeof saved.lockedUntil === "number") return saved;
  } catch (e) {}
  return { fails: 0, lockedUntil: 0 };
}

function writeTries(robotId: string, state: TryState) {
  try {
    localStorage.setItem(TRIES_KEY(robotId), JSON.stringify(state));
  } catch (e) {}
}

export function GuardianProvider({ children }: { children: React.ReactNode }) {
  const robotId = useRobotId();
  const [pin, setPin] = useState<PinState>({ status: "unknown" });
  const [open, setOpen] = useState<{ view: View; request: GuardianRequest | null } | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    setPin({ status: "unknown" });
    return onSnapshot(
      doc(db, "config", robotId),
      { includeMetadataChanges: true },
      (snap) => {
        const record = snap.data()?.guardian_pin as GuardianPinRecord | undefined;
        if (record?.hash) setPin({ status: "set", record });
        else setPin({ status: snap.metadata.fromCache ? "unknown" : "none" });
      },
      () => setPin({ status: "unknown" })
    );
  }, [robotId]);

  const finish = useCallback((ok: boolean) => {
    setOpen(null);
    resolver.current?.(ok);
    resolver.current = null;
  }, []);

  const ask = useCallback((request: GuardianRequest) => {
    resolver.current?.(false);
    setOpen({ view: "verify", request });
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const hasPin = pin.status === "set";
  const manage = useCallback(() => setOpen({ view: hasPin ? "change" : "create", request: null }), [hasPin]);

  // previousHash = mật khẩu đang thay (null nếu đặt lần đầu). Máy khác vừa đổi trước thì không ghi đè.
  const savePin = useCallback(
    async (next: string, previousHash: string | null) => {
      const record = await createPin(next);
      const ref = doc(db, "config", robotId);
      await runTransaction(db, async (tx) => {
        const current = (await tx.get(ref)).data()?.guardian_pin?.hash ?? null;
        if (current !== previousHash) throw new Error("Mật khẩu vừa được đổi ở máy khác. Bạn đóng bảng này rồi thử lại.");
        tx.set(ref, { guardian_pin: record }, { merge: true });
      });
      writeTries(robotId, { fails: 0, lockedUntil: 0 });
    },
    [robotId]
  );

  const value = useMemo<GuardianValue>(
    () => ({ status: pin.status, updatedAt: pin.status === "set" ? pin.record.updated_at : null, ask, manage }),
    [pin, ask, manage]
  );

  return (
    <GuardianContext.Provider value={value}>
      {children}
      {open && (
        <GuardianDialog
          key={`${open.view}-${open.request?.title ?? ""}`}
          robotId={robotId}
          pin={pin}
          startView={open.view}
          request={open.request}
          onSavePin={savePin}
          onDone={finish}
        />
      )}
    </GuardianContext.Provider>
  );
}

function PinInput({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className="block">
      <span className="block text-sm font-bold text-slate-700 mb-1.5">{label}</span>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        maxLength={PIN_LENGTH}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        className="w-full min-h-[52px] px-4 rounded-2xl border-2 border-slate-200 bg-white text-center text-2xl font-extrabold tracking-[.45em] text-slate-900 focus:border-medical-blue focus:ring-0"
      />
    </label>
  );
}

const errorText = (e: any, fallback: string) => {
  switch (e?.code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Bạn chưa đăng nhập xong.";
    case "auth/popup-blocked":
      return "Trình duyệt vừa chặn cửa sổ Google. Bạn bấm lại lần nữa nhé.";
    case "auth/user-mismatch":
      return "Đây không phải tài khoản đang quản lý An.";
    case "unavailable":
      return "Mất mạng nên chưa lưu được. Bạn kiểm tra mạng rồi thử lại.";
  }
  return e?.code || !e?.message ? fallback : e.message;
};

function GuardianDialog({ robotId, pin, startView, request, onSavePin, onDone }: {
  robotId: string;
  pin: PinState;
  startView: View;
  request: GuardianRequest | null;
  onSavePin: (next: string, previousHash: string | null) => Promise<void>;
  onDone: (ok: boolean) => void;
}) {
  useStatusShade(true);
  const [view, setView] = useState<View>(startView);
  const [entered, setEntered] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState<TryState>(() => readTries(robotId));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone(false);
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [onDone]);

  useEffect(() => {
    if (view === "forgot") prepareGoogleSignIn();
  }, [view]);

  const go = (v: View) => {
    setView(v);
    setError(null);
    setEntered("");
    setNext("");
    setAgain("");
  };

  const waitMs = Math.max(0, tries.lockedUntil - now);
  const waitSeconds = Math.ceil(waitMs / 1000);
  const waitText = `${Math.floor(waitSeconds / 60)}:${String(waitSeconds % 60).padStart(2, "0")}`;

  // Lần đầu chưa có mật khẩu thì đặt trước, đặt xong vẫn phải nhập lại để xác nhận
  const shown: View | "unknown" = pin.status === "unknown" ? "unknown" : view === "verify" && pin.status === "none" ? "create" : view;

  const run = async (job: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e: any) {
      console.warn("Mật khẩu người thân:", e);
      setError(errorText(e, fallback));
    } finally {
      setBusy(false);
    }
  };

  const checkPin = (then: () => void) =>
    run(async () => {
      if (pin.status !== "set") return;
      const current = readTries(robotId);
      if (current.lockedUntil > Date.now()) {
        setTries(current);
        return;
      }
      if (await verifyPin(entered, pin.record)) {
        const clear = { fails: 0, lockedUntil: 0 };
        writeTries(robotId, clear);
        setTries(clear);
        then();
        return;
      }
      const state = afterWrongPin(current, Date.now());
      writeTries(robotId, state);
      setTries(state);
      setNow(Date.now());
      setEntered("");
      setError(state.lockedUntil ? null : `Chưa đúng. Còn ${triesLeft(state)} lần thử.`);
    }, "Chưa kiểm tra được mật khẩu. Bạn thử lại nhé.");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (shown === "verify") {
      checkPin(() => onDone(true));
    } else if (shown === "change") {
      checkPin(() => {
        if (pin.status === "set") setReplacing(pin.record.hash);
        go("create");
      });
    } else if (shown === "forgot") {
      run(async () => {
        await confirmGuardianAccount();
        if (pin.status === "set") setReplacing(pin.record.hash);
        go("create");
      }, "Chưa xác nhận được tài khoản Google. Bạn thử lại nhé.");
    } else if (shown === "create") {
      const problem = pinProblem(next) || (next !== again ? "Hai lần nhập chưa giống nhau." : null);
      if (problem) {
        setError(problem);
        return;
      }
      run(async () => {
        await onSavePin(next, replacing);
        setTries(readTries(robotId)); // Vừa chứng minh là người giám hộ nên hết khóa luôn
        if (request) go("verify");
        else onDone(true);
      }, "Chưa lưu được mật khẩu. Bạn thử lại nhé.");
    }
  };

  const title =
    shown === "create" ? (replacing ? "Đặt mật khẩu mới" : "Đặt mật khẩu người thân")
    : shown === "change" ? "Đổi mật khẩu người thân"
    : shown === "forgot" ? "Quên mật khẩu người thân"
    : request?.title ?? "Mật khẩu người thân";

  const locked = waitMs > 0 && (shown === "verify" || shown === "change");
  const ready =
    shown === "verify" ? entered.length === PIN_LENGTH && (!request?.mustAgree || agreed)
    : shown === "change" ? entered.length === PIN_LENGTH
    : shown === "create" ? next.length === PIN_LENGTH && again.length === PIN_LENGTH
    : true;
  const action =
    shown === "verify" ? request?.confirmLabel ?? "Xác nhận"
    : shown === "change" ? "Tiếp tục"
    : shown === "create" ? "Lưu mật khẩu"
    : "Đăng nhập lại bằng Google";

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center p-4 animate-fadeIn">
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md max-h-full overflow-y-auto bg-white rounded-3xl p-5 shadow-elevated space-y-4 animate-slideUp"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="an-h">{title}</h3>
          <button type="button" onClick={() => onDone(false)} aria-label="Đóng" className="grid place-items-center w-11 h-11 -mt-2 -mr-2 rounded-xl text-slate-500 hover:bg-slate-100 flex-shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {shown === "unknown" && (
          <p className="text-base font-medium text-slate-700">An đang hỏi máy chủ. Nếu chờ lâu, bạn kiểm tra lại mạng nhé.</p>
        )}

        {shown === "verify" && request && (
          <>
            <ul className="space-y-1 text-base font-semibold text-slate-900">
              {request.lines.map((line) => <li key={line}>{line}</li>)}
            </ul>
            {request.mustAgree && (
              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-50 text-base font-semibold text-slate-900 cursor-pointer">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 w-5 h-5 flex-shrink-0 accent-[#11893c]" />
                <span>{request.mustAgree}</span>
              </label>
            )}
          </>
        )}

        {shown === "create" && (
          <p className="text-base font-medium text-slate-700">
            {PIN_LENGTH} chữ số, do người nhà tự đặt và giữ. An sẽ hỏi số này trước khi ngừng, bỏ hoặc sửa thuốc, nên đừng cho người đang uống thuốc biết.
          </p>
        )}

        {shown === "forgot" && (
          <p className="text-base font-medium text-slate-700">
            Đăng nhập lại đúng tài khoản Google đang quản lý An, rồi đặt mật khẩu mới.
          </p>
        )}

        {(shown === "verify" || shown === "change") && !locked && (
          <PinInput label={shown === "change" ? "Mật khẩu đang dùng" : "Mật khẩu người thân"} value={entered} onChange={setEntered} autoFocus />
        )}
        {shown === "create" && (
          <div className="space-y-3">
            <PinInput label="Mật khẩu mới" value={next} onChange={setNext} autoFocus />
            <PinInput label="Nhập lại lần nữa" value={again} onChange={setAgain} />
          </div>
        )}

        {locked && (
          <p role="alert" className="flex gap-2 p-3.5 rounded-2xl bg-red-50 text-red-800 text-base font-bold">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" /> Nhập sai nhiều lần. Thử lại sau {waitText}.
          </p>
        )}
        {error && !locked && <p role="alert" className="text-base font-bold text-red-700">{error}</p>}

        {shown !== "unknown" && !locked && (
          <button type="submit" disabled={busy || !ready} className="an-btn w-full disabled:opacity-40">
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <KeyRound className="w-5 h-5" />} {action}
          </button>
        )}
        {(shown === "verify" || shown === "change") && (
          <button type="button" onClick={() => go("forgot")} className="block mx-auto min-h-[44px] px-3 text-sm font-bold text-slate-600 underline underline-offset-4">
            Quên mật khẩu
          </button>
        )}
      </form>
    </div>
  );
}
