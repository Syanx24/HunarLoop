import type { Page } from "@playwright/test";

// Drive the actual recorder and WAV encoder without ever opening a device.
export async function installSyntheticMic(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const context = new AudioContext();
        const target = context.createMediaStreamDestination();
        const oscillator = context.createOscillator();
        oscillator.connect(target);
        oscillator.start();
        // On a cold Chrome launch the recording timer can run before the
        // audio graph produces samples. Wait for its clock, not a timeout.
        await context.resume();
        await new Promise<void>((resolve) => {
          const ready = context.createConstantSource();
          ready.offset.value = 0;
          ready.connect(target);
          ready.onended = () => resolve();
          ready.start();
          ready.stop(context.currentTime + 0.12);
        });
        return target.stream;
      },
    });
  });
}
