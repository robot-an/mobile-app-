// Ghi tiếng bé tập nói thành WAV 16 kHz một kênh, đúng loại robot gửi lên, để máy chủ chấm phát âm.
// Không dùng nhận dạng giọng nói của điện thoại ở đây: nó tự sửa "bông hao đỏ" thành "bông hoa đỏ" nên không chấm được.

const RATE = 16000;
const MAX_MS = 7000; // máy chủ nhận tối đa 256 KB, khoảng 8 giây
const WAIT_MS = 6000; // chờ bé bắt đầu nói
const QUIET_MS = 1300; // im chừng này sau khi nói thì coi như nói xong
const SPEECH_LEVEL = 0.02;

export interface Recording {
  /** WAV của câu vừa nói; null khi không nghe thấy ai nói hoặc bị hủy. Lỗi micro thì ném ra. */
  result: Promise<Blob | null>;
  finish: () => void;
  cancel: () => void;
}

export function wavFrom(samples: Float32Array, rate: number): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, s: string) => s.split("").forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  return new Blob([view.buffer as ArrayBuffer], { type: "audio/wav" });
}

export const canRecord = () =>
  typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

export function recordWav(): Recording {
  let cancelled = false;
  let stopped = false;
  let stop = () => {};
  const finish = () => {
    stopped = true;
    stop();
  };

  const run = async (): Promise<Blob | null> => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ctx: AudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    let timer: ReturnType<typeof setInterval> | undefined;
    try {
      if (stopped) return null;
      await ctx.resume().catch(() => {});
      const meter = ctx.createAnalyser();
      meter.fftSize = 2048;
      ctx.createMediaStreamSource(stream).connect(meter);

      const recorder = new MediaRecorder(stream);
      const parts: Blob[] = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      const done = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
      stop = () => { if (recorder.state !== "inactive") recorder.stop(); };
      recorder.start();

      const started = Date.now();
      const wave = new Float32Array(meter.fftSize);
      let spokenAt = 0;
      timer = setInterval(() => {
        meter.getFloatTimeDomainData(wave);
        const level = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
        const now = Date.now();
        if (level > SPEECH_LEVEL) spokenAt = now;
        if (spokenAt ? now - spokenAt > QUIET_MS : now - started > WAIT_MS) stop();
        if (now - started > MAX_MS + WAIT_MS) stop();
      }, 80);

      await done;
      if (cancelled || !spokenAt) return null;
      const sound = await ctx.decodeAudioData(await new Blob(parts, { type: recorder.mimeType }).arrayBuffer());
      // Chỉ giữ đoạn cuối có tiếng nói, bỏ phần im lặng lúc bé chưa nói
      const end = Math.min(sound.duration, (spokenAt - started) / 1000 + 0.5);
      const length = Math.min(end, MAX_MS / 1000);
      const offline = new OfflineAudioContext(1, Math.max(1, Math.round(length * RATE)), RATE);
      const source = offline.createBufferSource();
      source.buffer = sound;
      source.connect(offline.destination);
      source.start(0, end - length);
      return wavFrom((await offline.startRendering()).getChannelData(0), RATE);
    } finally {
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      ctx.close().catch(() => {});
    }
  };

  return {
    result: run(),
    finish,
    cancel: () => {
      cancelled = true;
      finish();
    }
  };
}
