import { useEffect, useRef, type RefObject } from "react";

// A single closed contour. At rest its two edges meet to form a round-ended smile.
function mouthPath(skeptical: boolean, opening: number) {
  const width = (skeptical ? 7 : 8.5) - opening * 2;
  const y = skeptical ? 12 : 9.5 + opening * 1.5;
  const curve = y + (skeptical ? -2 : 9.5) * (1 - opening) + 2 * opening;
  return `M${-width} ${y} Q0 ${curve - 5 * opening} ${width} ${y} Q0 ${curve + 9 * opening} ${-width} ${y}Z`;
}

type Player = HTMLAudioElement & { captureStream?: () => MediaStream };

// Read a copy of the host's playback. Never reroute the output or open the mic.
function measureVoice(player: Player) {
  if (!player.captureStream || !window.AudioContext) return;
  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  function close() {
    stream?.getTracks().forEach((track) => track.stop());
    void context?.close();
  }
  try {
    stream = player.captureStream();
    if (!stream.getAudioTracks().length) {
      close();
      return;
    }
    context = new AudioContext();
    const meter = context.createAnalyser();
    meter.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(meter);
    const samples = new Float32Array(meter.fftSize);
    return {
      close,
      read() {
        if (context?.state !== "running") return;
        meter.getFloatTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) energy += sample * sample;
        const rms = Math.sqrt(energy / samples.length);
        return Math.min(1, Math.sqrt(Math.max(0, rms - 0.008) * 5));
      },
    };
  } catch {
    close();
  }
}

export function useMouth(
  audio: RefObject<HTMLAudioElement | null>,
  speaking: boolean,
  skeptical: boolean,
) {
  const ref = useRef<SVGPathElement>(null);
  const rest = mouthPath(skeptical, 0);
  useEffect(() => {
    const path = ref.current;
    const player = audio.current;
    if (!speaking || !path || !player) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let meter: ReturnType<typeof measureVoice>;
    let frame = 0;
    let last = 0;
    let opening = 0;
    function draw(now: number) {
      if (!player || !path) return;
      const elapsed = Math.min(80, now - last);
      last = now;
      // Some browsers cannot expose the playing track. Use the playback clock
      // there so the mouth still stops when the audio pauses or stalls.
      const time = player.currentTime;
      const fallback = .32 + .23 * Math.sin(21 * time) + .14 * Math.sin(32 * time);
      const target = player.paused || player.ended || player.seeking || player.readyState < 3
        ? 0 : meter?.read() ?? Math.max(0, fallback);
      // A quick attack and softer release smooth the gaps between syllables.
      opening += (target - opening) * (1 - Math.exp(-elapsed / (target > opening ? 35 : 60)));
      const value = Math.round(opening * 100) / 100;
      path.setAttribute("d", mouthPath(skeptical, value));
      frame = requestAnimationFrame(draw);
    }
    function stop() {
      cancelAnimationFrame(frame);
      meter?.close();
      meter = undefined;
      opening = 0;
      path?.setAttribute("d", rest);
    }
    function update() {
      stop();
      if (player && !reduced.matches) {
        meter = measureVoice(player);
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    }
    update();
    reduced.addEventListener("change", update);
    return () => {
      reduced.removeEventListener("change", update);
      stop();
    };
  }, [audio, speaking, skeptical, rest]);
  return { ref, d: rest };
}
