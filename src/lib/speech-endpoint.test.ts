import { describe, expect, it } from "vitest";
import { createSpeechEndpoint } from "./speech-endpoint";

function meter() {
  const detector = createSpeechEndpoint();
  let elapsed = 0;
  function feed(duration: number, ...levels: number[]) {
    let phase = detector.update(0, elapsed);
    for (let i = 0; i < duration / 40; i++) {
      elapsed += 40;
      phase = detector.update(levels[i % levels.length], elapsed);
    }
    return phase;
  }
  return { detector, feed };
}

describe("speech endpoint", () => {
  it("accepts immediate speech, allows a thinking pause and finishes once", () => {
    const { detector, feed } = meter();
    expect(feed(600, 0.2, 0.3, 0.08)).toBe("speaking");
    expect(detector.hasSpeech).toBe(true);
    expect(feed(1000, 0.002)).toBe("pause");
    expect(feed(480, 0.26)).toBe("speaking");
    expect(feed(1280, 0)).toBe("pause");
    expect(feed(40, 0)).toBe("finished");
    expect(feed(800, 1)).toBe("finished");
    expect(detector.hasSpeech).toBe(true);
  });

  it("ignores an empty room, isolated clicks and brief bursts", () => {
    const { detector, feed } = meter();
    expect(feed(1200, 0)).toBe("waiting");
    for (const burst of [40, 80, 200]) {
      expect(feed(burst, 1)).toBe("waiting");
      expect(feed(1800, 0.003)).toBe("waiting");
    }
    expect(detector.hasSpeech).toBe(false);
  });

  it("learns a steady fan level, then separates speech from that same floor", () => {
    const { feed } = meter();
    expect(feed(4000, 0.062, 0.054, 0.065)).toBe("waiting");
    expect(feed(880, 0.15, 0.25, 0.08)).toBe("speaking");
    expect(feed(1440, 0.067, 0.056)).toBe("finished");
  });

  it("retains a quiet first word that started before the noise floor was known", () => {
    const { detector, feed } = meter();
    feed(400, 0.05);
    expect(feed(400, 0.003)).toBe("pause");
    expect(detector.hasSpeech).toBe(true);
    expect(feed(1000, 0.003)).toBe("finished");
  });

  it("keeps softer speech going after a louder onset", () => {
    const { feed } = meter();
    feed(600, 0.003);
    feed(400, 0.25);
    expect(feed(1760, 0.018)).toBe("speaking");
    expect(feed(1360, 0)).toBe("finished");
  });

  it("does not treat a throttled clock or repeated sample as a full turn", () => {
    const detector = createSpeechEndpoint();
    for (let i = 0; i < 10; i++) detector.update(1, 4000);
    expect(detector.hasSpeech).toBe(false);
    for (let t = 4040; t <= 4400; t += 40) detector.update(0.5, t);
    expect(detector.hasSpeech).toBe(true);
    expect(detector.update(0, 9000)).not.toBe("finished");
    expect(detector.update(0, 8800)).not.toBe("finished");
  });
});
