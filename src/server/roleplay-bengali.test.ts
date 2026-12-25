import { expect, it, vi } from "vitest";
import { gapReport, localMark, nextPrompt } from "./roleplay-grading";
import { roleScene } from "./roleplay-scenes";

vi.mock("server-only", () => ({}));

function scene(lesson: number) {
  return roleScene({ skill: "sales", language: "bn", lesson });
}

it.each([
  [0, "বাজেট কত?", "কত অর্ডার?", "২৫০", "১২", "১৯৯ টাকার বেসিক নিলে আপনার ১২টি অর্ডার হবে।"],
  [1, "বাড়তি খরচ নিয়ে আপনার মূল চিন্তাটা কী?", "মাসে কতটি অর্ডার আসে?", "৪৫০", "৩৫", "৩৯৯ টাকার প্রো নিলে আপনার ৩৫টি অর্ডারই হবে।"],
] as const)("answers the Bengali price question first in lesson %i", (lesson, price, orders, limit, volume, close) => {
  const path = scene(lesson);
  const first = localMark(path, [], price);
  expect(first.stage).toBe(1);
  expect(nextPrompt(path, [first])).toContain(limit);
  const second = localMark(path, [first], orders);
  expect(second.stage).toBe(0);
  expect(nextPrompt(path, [first, second])).toContain(volume);
  const last = localMark(path, [first, second], close);
  expect(last.passed[5]).toBe(true);
  const report = gapReport(path, [first, second, last]);
  for (const item of report.criteria) {
    expect([price, orders, close]).toContain(item.evidence);
  }
});

it("recognises mixed-script discovery in order and keeps a wrong recommendation out of the accuracy score", () => {
  const path = scene(1);
  const first = localMark(path, [], "প্রতি মাসে কত orders পান?");
  expect(nextPrompt(path, [first])).toContain("৩৫");
  const second = localMark(path, [first], "আপনার budget কত?");
  expect(nextPrompt(path, [first, second])).toContain("৪৫০");
  const wrong = "৩৫টা অর্ডারের জন্য বেসিক নিন।";
  const last = localMark(path, [first, second], wrong);
  expect(last.passed[5]).toBe(false);
  expect(gapReport(path, [first, second, last]).criteria[5].evidence).toBe(wrong);
});
