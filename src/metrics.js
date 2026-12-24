import { syllable } from "syllable";
import { daleChall } from "dale-chall";
import pluralize from "pluralize";
const familiar = new Set(daleChall);
const segment = new Intl.Segmenter("en", { granularity: "sentence" });
const token = /\p{L}+(?:[’']\p{L}+)*|\d+(?:[.,]\d+)*/gu;
export function analyze(text, preview = false) {
  const all = text.match(token) || [];
  const words = all.length;
  const counts = new Map();
  let syllables = 0,
    sentences = 0;
  for (const p of text.split(/\n+/)) {
    for (const s of segment.segment(
      p.replace(/\b(Mr|Mrs|Dr|Prof|Ms|St|Jr|Sr)\.(?=\s)/g, "$1"),
    )) {
      if (/[\p{L}\d]/u.test(s.segment)) sentences++;
    }
  }
  for (const raw of all) {
    const w = raw.toLowerCase().replace("’", "'");
    const info = counts.get(w) || {
      count: 0,
      syllables: Math.max(1, syllable(w)),
    };
    info.count++;
    counts.set(w, info);
    syllables += info.syllables;
  }
  const avg = words / Math.max(1, sentences);
  const grade = Math.max(
    0,
    Math.round(
      10 * (0.39 * avg + (11.8 * syllables) / Math.max(1, words) - 15.59),
    ) / 10,
  );
  if (preview) return { words, grade, minutes: Math.ceil(words / 200) };
  const study = [...counts]
    .filter(
      ([w, a]) =>
        w.length >= 6 &&
        a.syllables >= 2 &&
        /^[a-z]+$/.test(w) &&
        !familiar.has(w) &&
        !familiar.has(pluralize.singular(w)),
    )
    .sort(
      (a, b) =>
        b[1].count - a[1].count ||
        b[1].syllables - a[1].syllables ||
        a[0].localeCompare(b[0]),
    )
    .slice(0, 12)
    .map(([w]) => w);
  return {
    words,
    grade,
    avg: avg.toFixed(1),
    study,
    minutes: Math.max(1, Math.ceil(words / 200)),
  };
}
export function boundary(k, filters) {
  const target = filters[k + "Limit"];
  const tolerance = filters.flex
    ? k === "words"
      ? Math.round(target * 0.15)
      : 1
    : 0;
  return (
    Math.round(
      (target + (filters[k] === "low" ? tolerance : -tolerance)) * 10,
    ) / 10
  );
}
export function matches(metrics, filters) {
  return ["words", "grade"].every((k) => {
    const mode = filters[k];
    return (
      mode === "any" ||
      (mode === "low"
        ? metrics[k] <= boundary(k, filters)
        : metrics[k] > boundary(k, filters))
    );
  });
}
