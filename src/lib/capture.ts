import { callSeconds } from "./roleplay";

const RATE = 16_000;

export interface Capture {
  stop(): Promise<Blob>;
  cancel(): void;
  /** RMS meter, normalized to 0–1. */
  level(): number;
}

type Failure =
  "unsupported" | "permission" | "device" | "interrupted" | "empty" | "decode";

export class CaptureError extends Error {
  constructor(
    readonly code: Failure,
    message: string,
  ) {
    super(message);
    this.name = "CaptureError";
  }
}

function deviceError(error: unknown): CaptureError {
  const name =
    error instanceof Error || error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return new CaptureError(
      "permission",
      "Microphone access was denied. Allow it in your browser or type your reply.",
    );
  }
  if (name === "NotFoundError") {
    return new CaptureError(
      "device",
      "No microphone found. Connect one or type your reply.",
    );
  }
  return new CaptureError(
    "device",
    "Couldn’t start the microphone. Close other recording apps or type your reply.",
  );
}

function interrupted() {
  return new CaptureError(
    "interrupted",
    "Recording stopped unexpectedly. Try again or type your reply.",
  );
}

// decodeAudioData resamples the browser’s native container (e.g. MP4 or WebM)
// to the offline context rate. No browser-specific codec goes to the server.
async function encodeWav(recording: Blob, trim: boolean, seconds: number): Promise<Blob> {
  if (!recording.size)
    throw new CaptureError("empty", "No audio captured. Please record again.");
  const decoder = new OfflineAudioContext(1, 1, RATE);
  const audio = await decoder.decodeAudioData(await recording.arrayBuffer());
  if (audio.sampleRate !== RATE || !audio.length || !audio.numberOfChannels) {
    throw new CaptureError(
      "decode",
      "Couldn’t read this recording. Try again or type your reply.",
    );
  }

  // A background tab can delay the timer. Cap the actual payload as well.
  let count = Math.min(audio.length, RATE * seconds);
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) =>
    audio.getChannelData(i),
  );
  // Remove dead air from automatic turns before they reach speech recognition.
  // Keep 300 ms at each edge for quiet consonants and leave internal pauses alone.
  let offset = 0;
  if (trim) {
    const pad = Math.floor(RATE * 0.3);
    const quiet = (i: number) => channels.every((channel) => Math.abs(channel[i]) < 0.004);
    let first = 0;
    let end = count;
    while (first < end && quiet(first)) first++;
    while (end > first && quiet(end - 1)) end--;
    if (first === end) throw new CaptureError("empty", "No speech detected.");
    offset = Math.max(0, first - pad);
    count = Math.min(count, end + pad) - offset;
  }
  const buffer = new ArrayBuffer(44 + count * 2);
  const view = new DataView(buffer);
  const tag = (at: number, text: string) => {
    for (let i = 0; i < text.length; ++i)
      view.setUint8(at + i, text.charCodeAt(i));
  };
  tag(0, "RIFF");
  view.setUint32(4, buffer.byteLength - 8, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, count * 2, true);
  for (let i = 0; i < count; ++i) {
    let sample = 0;
    for (const channel of channels) sample += channel[offset + i];
    sample = Math.max(-1, Math.min(1, sample / channels.length));
    view.setInt16(
      44 + 2 * i,
      Math.round(sample * (sample < 0 ? 32768 : 32767)),
      true,
    );
  }
  return new Blob([buffer], { type: "audio/wav" });
}

// Metering is optional. Never connect microphone audio to the speakers.
function createMeter() {
  let context: AudioContext | undefined;
  const close = () => {
    if (context) void context.close().catch(() => {});
    context = undefined;
  };
  try {
    context = new AudioContext();
    // Start in the original click gesture before awaiting microphone access.
    if (context.state === "suspended") void context.resume().catch(() => {});
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    const values = new Float32Array(analyser.fftSize);
    return {
      close,
      running: () => context?.state === "running",
      connect(stream: MediaStream) {
        try {
          context?.createMediaStreamSource(stream).connect(analyser);
        } catch {
          close();
        }
      },
      level() {
        if (context?.state !== "running") return 0;
        analyser.getFloatTimeDomainData(values);
        let sum = 0;
        for (const sample of values) sum += sample * sample;
        return Math.min(1, Math.sqrt(sum / values.length) * 5);
      },
    };
  } catch {
    close();
    return undefined;
  }
}

async function openStream() {
  if (
    !globalThis.isSecureContext ||
    !globalThis.navigator?.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined" ||
    typeof OfflineAudioContext === "undefined"
  ) {
    throw new CaptureError(
      "unsupported",
      "Recording requires a compatible browser on HTTPS or localhost. You can type instead.",
    );
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: { ideal: 1 },
        echoCancellation: true,
        noiseSuppression: true,
      },
      video: false,
    });
  } catch (error) {
    throw deviceError(error);
  }
}

// Create the audio context on Start call, and request the device only after the
// server confirms live mode. A fresh MediaRecorder is used for each reply.
export class CallInput {
  readonly meter = createMeter();
  private stream?: MediaStream;
  private closed = false;

  async open() {
    const stream = await openStream();
    if (this.closed) {
      for (const track of stream.getTracks()) track.stop();
      throw interrupted();
    }
    this.stream = stream;
    this.mute();
    this.meter?.connect(stream);
  }

  activate() {
    if (!this.stream || this.closed || !this.meter?.running()) throw interrupted();
    for (const track of this.stream.getTracks()) track.enabled = true;
    return this.stream;
  }

  mute() {
    for (const track of this.stream?.getTracks() ?? []) track.enabled = false;
  }

  close() {
    this.closed = true;
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = undefined;
    this.meter?.close();
  }
}

/** Call from a user gesture or with a previously opened call input. */
export async function startCapture(
  onLimit: () => void,
  onError: (error: Error) => void,
  input?: CallInput,
  seconds: number = callSeconds.voice,
): Promise<Capture> {
  const meter = input ? input.meter : createMeter();
  let stream: MediaStream;
  try {
    stream = input ? input.activate() : await openStream();
  } catch (error) {
    if (!input) meter?.close();
    throw error;
  }

  const tracks = stream.getTracks();
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    if (input) input.mute();
    else meter?.close();
    for (const track of tracks) {
      track.removeEventListener("ended", onEnded);
      if (!input) track.stop();
    }
  };

  let recorder: MediaRecorder;
  try {
    if (!tracks.some((track) => track.readyState === "live"))
      throw interrupted();
    if (!input) meter?.connect(stream);
    recorder = new MediaRecorder(stream);
  } catch (error) {
    release();
    throw deviceError(error);
  }

  const chunks: Blob[] = [];
  let state: "active" | "stopping" | "closed" = "active";
  let timer: ReturnType<typeof setTimeout>;
  let resolveResult!: (wav: Blob) => void;
  let rejectResult!: (error: Error) => void;
  const result = new Promise<Blob>((resolve, reject) => {
    resolveResult = resolve;
    rejectResult = reject;
  });
  // A cancelled or disconnected recording may never have a caller awaiting stop().
  void result.catch(() => {});

  function finish(value: Blob | Error, notify = false) {
    if (state === "closed") return;
    const wasActive = state === "active";
    state = "closed";
    clearTimeout(timer);
    recorder.onstop = recorder.onerror = recorder.ondataavailable = null;
    if (recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // Track cleanup also stops a recorder whose input has already ended.
      }
    }
    release();
    chunks.length = 0;
    if (value instanceof Error) {
      rejectResult(value);
      if (notify && wasActive) onError(value);
    } else {
      resolveResult(value);
    }
  }

  function onEnded() {
    finish(interrupted(), true);
  }

  function stop() {
    if (state !== "active") return result;
    state = "stopping";
    clearTimeout(timer);
    timer = setTimeout(() => finish(interrupted()), 10_000);
    try {
      recorder.stop();
    } catch {
      finish(interrupted());
    }
    release();
    return result;
  }

  recorder.ondataavailable = ({ data }) => {
    if (data.size) chunks.push(data);
  };
  recorder.onerror = onEnded;
  recorder.onstop = () => {
    if (state !== "stopping") return onEnded();
    const recording = new Blob(chunks, { type: recorder.mimeType });
    chunks.length = 0;
    void encodeWav(recording, !!input, seconds).then(
      (wav) => finish(wav),
      (error: unknown) =>
        finish(
          error instanceof CaptureError
            ? error
            : new CaptureError(
                "decode",
                "Couldn’t read this recording. Try again or type your reply.",
              ),
        ),
    );
  };
  for (const track of tracks) track.addEventListener("ended", onEnded);
  try {
    recorder.start();
  } catch (error) {
    const failure = deviceError(error);
    finish(failure);
    throw failure;
  }
  timer = setTimeout(() => {
    if (state !== "active") return;
    // Close the microphone even if the UI disappeared or its callback throws.
    stop();
    onLimit();
  }, seconds * 1000);

  return {
    stop,
    cancel: () => finish(new DOMException("Recording cancelled", "AbortError")),
    level: () => (state === "active" ? (meter?.level() ?? 0) : 0),
  };
}
