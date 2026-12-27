import { expect, it } from "vitest";
import { spokenLanguages } from "./profile";
import { categories, statuses } from "./support";
import { supportCopy } from "./support-copy";

it("covers all ten interface languages", () => {
  expect(spokenLanguages).toHaveLength(10);
  expect(Object.keys(supportCopy).sort()).toEqual([...spokenLanguages].sort());
});

it.each(spokenLanguages)("covers support labels, categories and statuses in %s", locale => {
  const copy = supportCopy[locale];
  const { categories: topics, statuses: states, ...labels } = copy;
  expect(Object.keys(copy).sort()).toEqual(Object.keys(supportCopy.en).sort());
  expect(Object.keys(topics).sort()).toEqual([...categories].sort());
  expect(Object.keys(states).sort()).toEqual([...statuses].sort());

  for (const text of [...Object.values(topics), ...Object.values(states), ...Object.values(labels)]) {
    expect(text.trim()).not.toBe("");
    expect(text).not.toContain("\uFFFD");
  }
  expect(new Set(Object.values(states)).size).toBe(statuses.length);
  expect(copy.guest).toContain(copy.contact);
  expect(copy.categories.credits).toBe("LoopCredits");
});
