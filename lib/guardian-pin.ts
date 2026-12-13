// Mật khẩu người thân: 6 số, người nhà giữ, hỏi lại trước khi ngừng / bỏ / sửa thuốc.
// Chỉ lưu bản băm (PBKDF2 + salt) trong config/{robotId}. Đây là khóa để người đang uống thuốc khỏi bấm nhầm
// trên app, không thay cho tài khoản Google: ai giữ tài khoản người giám hộ vẫn toàn quyền với dữ liệu.

export interface GuardianPinRecord {
  salt: string;
  hash: string;
  iterations: number;
  updated_at: string;
}

export const PIN_LENGTH = 6;
const ITERATIONS = 150_000;
const MAX_TRIES = 5;
const LOCK_MS = 5 * 60_000;

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => new Uint8Array((hex.match(/../g) || []).map((h) => parseInt(h, 16)));

async function derive(pin: string, saltHex: string, iterations: number): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("Trình duyệt này không hỗ trợ mật khẩu người thân.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex), iterations },
    key,
    256
  );
  return toHex(new Uint8Array(bits));
}

/** Trả về lý do không nhận mật khẩu mới, hoặc null nếu dùng được. */
export function pinProblem(pin: string): string | null {
  if (!/^\d+$/.test(pin) || pin.length !== PIN_LENGTH) return `Mật khẩu cần đúng ${PIN_LENGTH} chữ số.`;
  // 111111, 123456, 654321
  const steps = Array.from(pin).slice(1).map((d, i) => Number(d) - Number(pin[i]));
  if (Math.abs(steps[0]) <= 1 && steps.every((s) => s === steps[0])) return "Số này dễ đoán quá. Chọn số khác giúp An nhé.";
  return null;
}

export async function createPin(pin: string): Promise<GuardianPinRecord> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, hash: await derive(pin, salt, ITERATIONS), iterations: ITERATIONS, updated_at: new Date().toISOString() };
}

export async function verifyPin(pin: string, record: GuardianPinRecord): Promise<boolean> {
  return (await derive(pin, record.salt, record.iterations)) === record.hash;
}

// Nhập sai nhiều lần thì khóa 5 phút, nhớ theo máy để tải lại trang cũng không hết khóa
export interface TryState {
  fails: number;
  lockedUntil: number;
}

export function afterWrongPin(state: TryState, now: number): TryState {
  const fails = state.fails + 1;
  return fails >= MAX_TRIES ? { fails: 0, lockedUntil: now + LOCK_MS } : { fails, lockedUntil: 0 };
}

export const triesLeft = (state: TryState) => MAX_TRIES - state.fails;
