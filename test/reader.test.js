import test from "node:test";
import assert from "node:assert/strict";
import { analyze, matches } from "../src/metrics.js";
import { chooseSeven, tier } from "../src/ranking.js";

const f = {
  words: "low",
  grade: "low",
  wordsLimit: 900,
  gradeLimit: 9,
  flex: true,
};
test("grade is based on syllables and sentence length", () => {
  const data = analyze("I see a red cat. ".repeat(20));
  assert.equal(data.words, 100);
  assert.equal(data.grade, 0);
  assert.equal(
    analyze("The big cat ran up the hill to see the sun.").grade,
    0.5,
  );
  assert.equal(
    analyze("A difficult question.").grade,
    analyze("A difficult question.", true).grade,
  );
});
test("soft limits and strict thresholds", () => {
  assert(matches({ words: 1035, grade: 10 }, f));
  assert(!matches({ words: 1036, grade: 10 }, f));
  assert(!matches({ words: 1035, grade: 10.1 }, f));
  assert(!matches({ words: 901, grade: 9 }, { ...f, flex: false }));
  assert.equal(tier({ metrics: { words: 910, grade: 9.5 } }, f), 1);
});
test("three rounds never repeat a story", () => {
  const items = Array.from({ length: 16 }, (_, i) => ({
    source: String(i % 4),
    url: String(i),
    seed: i / 16,
    metrics: { words: 700 + i, grade: 8 },
  }));
  const seen = new Set();
  for (const n of [7, 7, 2, 0]) {
    const choices = chooseSeven(items, f, seen);
    assert.equal(choices.length, n);
    for (const item of choices) {
      assert(!seen.has(item.url));
      seen.add(item.url);
    }
  }
});
test("strict filters omit unknown and out-of-range articles", () => {
  const candidates = [
    { url: "a", metrics: { words: 1234, grade: 12 } },
    { url: "b" },
  ];
  assert.deepEqual(
    chooseSeven(candidates, { ...f, flex: false }, new Set()),
    [],
  );
});
