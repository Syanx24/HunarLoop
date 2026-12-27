import { afterEach, describe, expect, it, vi } from "vitest";
import { CallInput, startCapture } from "./capture";

function microphone() {
  vi.useFakeTimers();
  const track = Object.assign(new EventTarget(), {
    readyState: "live",
    enabled: true,
    stop: vi.fn(),
  });
  const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [track] });
  const close = vi.fn().mockResolvedValue(undefined);
  const samples = [
    new Float32Array([-1.2, 0.5, 1.5, 0.75]),
    new Float32Array([-1.2, -0.5, 1.5, 0.25]),
  ];
  const decode = vi.fn().mockResolvedValue({
    length: samples[0].length,
    numberOfChannels: samples.length,
    sampleRate: 16_000,
    getChannelData: (i: number) => samples[i],
  });
  const record = vi.fn();
  const onLimit = vi.fn();
  const onError = vi.fn();
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      close = close;
      createMediaStreamSource() {
        return { connect: vi.fn() };
      }
      createAnalyser() {
        return {
          getFloatTimeDomainData: (values: Float32Array) => values.fill(0.1),
        };
      }
    },
  );
  vi.stubGlobal(
    "OfflineAudioContext",
    class {
      constructor(_channels: number, _frames: number, rate: number) {
        expect(rate).toBe(16_000);
      }
      decodeAudioData = decode;
    },
  );
  vi.stubGlobal(
    "MediaRecorder",
    class {
      mimeType = "audio/mp4";
      state = "inactive";
      ondataavailable?: (event: { data: Blob }) => void;
      onstop?: () => void;
      start() {
        record();
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        void Promise.resolve().then(() => {
          this.ondataavailable?.({ data: new Blob(["compressed recording"]) });
          this.onstop?.();
        });
      }
    },
  );
  return {
    track,
    close,
    getUserMedia,
    decode,
    record,
    onLimit,
    onError,
    start: () => startCapture(onLimit, onError),
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("voice capture", () => {
  it("keeps one disabled device between replies and releases it on hang-up", async () => {
    const mic = microphone();
    const input = new CallInput();
    await input.open();
    expect(mic.track.enabled).toBe(false);
    for (let turn = 0; turn < 3; turn++) {
      const capture = await startCapture(mic.onLimit, mic.onError, input);
      expect(mic.track.enabled).toBe(true);
      await capture.stop();
      expect(mic.track.enabled).toBe(false);
    }
    expect(mic.getUserMedia).toHaveBeenCalledOnce();
    expect(mic.track.stop).not.toHaveBeenCalled();
    input.close();
    expect(mic.track.stop).toHaveBeenCalledOnce();
    expect(mic.close).toHaveBeenCalledOnce();
  });

  it("discards late microphone permission after the caller has left", async () => {
    const mic = microphone();
    const input = new CallInput();
    const opening = input.open();
    input.close();
    await expect(opening).rejects.toMatchObject({ code: "interrupted" });
    expect(mic.track.stop).toHaveBeenCalledOnce();
    expect(mic.record).not.toHaveBeenCalled();
  });

  it("trims edges of hands-free audio and keeps quiet gaps within an answer", async () => {
    const mic = microphone();
    const input = new CallInput();
    await input.open();
    const samples = new Float32Array(48000);
    samples.fill(0.12, 16000, 20000);
    samples.fill(0.2, 28000, 32000);
    mic.decode.mockResolvedValueOnce({
      length: samples.length, sampleRate: 16000, numberOfChannels: 1,
      getChannelData: () => samples,
    });
    const capture = await startCapture(mic.onLimit, mic.onError, input);
    const wav = await capture.stop();
    expect(wav.size).toBe(44 + (16000 + 2 * 4800) * 2);
    input.close();
  });

  it("downmixes and clips PCM, writes the WAV header and releases the microphone once", async () => {
    const mic = microphone();
    const capture = await mic.start();
    expect(capture.level()).toBeCloseTo(0.5);
    const first = capture.stop();
    expect(capture.stop()).toBe(first);
    expect(mic.track.stop).toHaveBeenCalledOnce();
    expect(capture.level()).toBe(0);
    const wav = await first;
    expect(wav.type).toBe("audio/wav");
    const data = await wav.arrayBuffer();
    const view = new DataView(data);
    const header = new TextDecoder().decode(data.slice(0, 44));
    expect(header.slice(0, 4)).toBe("RIFF");
    expect(header.slice(8, 16)).toBe("WAVEfmt ");
    expect(header.slice(36, 40)).toBe("data");
    expect(view.getUint32(4, true)).toBe(data.byteLength - 8);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(28, true)).toBe(32_000);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(8);
    expect(
      [44, 46, 48, 50].map((offset) => view.getInt16(offset, true)),
    ).toEqual([-32768, 0, 32767, 16384]);
    expect(mic.close).toHaveBeenCalledOnce();
    expect(mic.onError).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops at 20 seconds and truncates excess samples even if the browser ran late", async () => {
    const mic = microphone();
    mic.decode.mockResolvedValueOnce({
      length: 350_000,
      sampleRate: 16_000,
      numberOfChannels: 1,
      getChannelData: () => new Float32Array(350_000),
    });
    const capture = await mic.start();
    vi.advanceTimersByTime(19_999);
    expect(mic.onLimit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(mic.onLimit).toHaveBeenCalledOnce();
    expect(mic.track.stop).toHaveBeenCalledOnce();
    expect((await capture.stop()).size).toBe(640_044);
  });

  it("gives a Grand Interview answer 30 seconds while still capping delayed recordings", async () => {
    const mic = microphone();
    mic.decode.mockResolvedValueOnce({
      length: 500_000, sampleRate: 16_000, numberOfChannels: 1,
      getChannelData: () => new Float32Array(500_000),
    });
    const capture = await startCapture(mic.onLimit, mic.onError, undefined, 30);
    vi.advanceTimersByTime(29_999);
    expect(mic.onLimit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(mic.onLimit).toHaveBeenCalledOnce();
    expect((await capture.stop()).size).toBe(960_044);
  });

  it("discards cancelled audio without decoding or notifying", async () => {
    const mic = microphone();
    const capture = await mic.start();
    capture.cancel();
    capture.cancel();
    vi.advanceTimersByTime(30_000);
    await expect(capture.stop()).rejects.toMatchObject({ name: "AbortError" });
    expect(mic.track.stop).toHaveBeenCalledOnce();
    expect(mic.close).toHaveBeenCalledOnce();
    expect(mic.decode).not.toHaveBeenCalled();
    expect(mic.onLimit).not.toHaveBeenCalled();
    expect(mic.onError).not.toHaveBeenCalled();
  });

  it("reports an interrupted microphone exactly once", async () => {
    const mic = microphone();
    const capture = await mic.start();
    mic.track.dispatchEvent(new Event("ended"));
    mic.track.dispatchEvent(new Event("ended"));
    expect(mic.onError).toHaveBeenCalledOnce();
    await expect(capture.stop()).rejects.toMatchObject({ code: "interrupted" });
    expect(mic.track.stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves no context running if permission is refused", async () => {
    const mic = microphone();
    mic.getUserMedia.mockRejectedValueOnce(
      new DOMException("Denied", "NotAllowedError"),
    );
    await expect(mic.start()).rejects.toMatchObject({ code: "permission" });
    expect(mic.close).toHaveBeenCalledOnce();
    expect(mic.record).not.toHaveBeenCalled();
  });

  it("does not request audio in an insecure context", async () => {
    const mic = microphone();
    vi.stubGlobal("isSecureContext", false);
    await expect(mic.start()).rejects.toMatchObject({ code: "unsupported" });
    expect(mic.getUserMedia).not.toHaveBeenCalled();
  });

  it("releases tracks when starting the recorder fails", async () => {
    const mic = microphone();
    mic.record.mockImplementationOnce(() => {
      throw new Error("Failed");
    });
    await expect(mic.start()).rejects.toMatchObject({ code: "device" });
    expect(mic.track.stop).toHaveBeenCalledOnce();
    expect(mic.close).toHaveBeenCalledOnce();
  });

  it("allows transcription without a live meter and hides low-level decode errors", async () => {
    const mic = microphone();
    vi.stubGlobal("AudioContext", undefined);
    mic.decode.mockRejectedValueOnce(new Error("Bad codec"));
    const capture = await mic.start();
    expect(capture.level()).toBe(0);
    await expect(capture.stop()).rejects.toMatchObject({ code: "decode" });
    expect(mic.track.stop).toHaveBeenCalledOnce();
    expect(mic.onError).not.toHaveBeenCalled();
  });
});
