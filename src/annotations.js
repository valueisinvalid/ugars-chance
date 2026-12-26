// Offsets use the same UTF-16 indices as String.slice and RegExp.matchAll.
export const tokens = /[\p{L}\p{M}]+(?:[’'‐-][\p{L}\p{M}]+)*|\d+(?:[.,]\d+)*/gu;

const sentences = new Intl.Segmenter("en", { granularity: "sentence" });
export function sentenceAt(text, offset) {
  if (offset < 0 || offset >= text.length) return null;
  const start = text.lastIndexOf("\n\n", offset);
  const end = text.indexOf("\n\n", offset);
  const from = start < 0 ? 0 : start + 2;
  const paragraph = text.slice(from, end < 0 ? text.length : end);
  // Keep UTF-16 positions intact while masking non-terminal title periods.
  const masked = paragraph
    .replace(/\b(Mrs?|Ms|Dr|Prof|St|Jr|Sr|Gen)\.(?=\s+\p{Lu})/gu, "$1_")
    .replace(/[\r\n]/g, " ");
  const range = sentences.segment(masked).containing(offset - from);
  if (!range) return null;
  const raw = paragraph.slice(range.index, range.index + range.segment.length);
  return {
    text: raw.trim(),
    index: offset - from - range.index - (raw.length - raw.trimStart().length),
  };
}
export function context(text, offset, word) {
  return sentenceAt(text, offset)?.text || word;
}

// Preserve the unchanged edges of an edit. Inside the changed region only
// attach unambiguous matches. Keep the old excerpt for detached notes.
export function relocate(notes, before, after) {
  if (before === after || !notes.length) return notes;
  const length = Math.min(before.length, after.length);
  let prefix = 0,
    suffix = 0;
  while (prefix < length && before[prefix] === after[prefix]) prefix++;
  while (
    suffix < length - prefix &&
    before.at(-1 - suffix) === after.at(-1 - suffix)
  )
    suffix++;
  const positions = new Map();
  for (const match of after.matchAll(tokens)) {
    if (!positions.has(match[0])) positions.set(match[0], []);
    positions.get(match[0]).push(match.index);
  }
  const occupied = new Set();
  return notes.map((note) => {
    const { offset, word } = note;
    if (offset < 0) return note;
    let next = -1;
    const hits = positions.get(word) || [];
    if (offset + word.length <= prefix) next = offset;
    else if (offset >= before.length - suffix)
      next = offset + after.length - before.length;
    else {
      const candidates = hits.filter(
        (i) => i + word.length > prefix && i < after.length - suffix,
      );
      if (candidates.length === 1) next = candidates[0];
      else {
        const matches = candidates.filter(
          (i) => context(after, i, word) === note.excerpt,
        );
        if (matches.length === 1) next = matches[0];
      }
    }
    if (!hits.includes(next) || occupied.has(next))
      return { ...note, offset: -1 };
    occupied.add(next);
    return { ...note, offset: next, excerpt: context(after, next, word) };
  });
}

export function pathData(points) {
  let path = "M" + points[0].join(" ");
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1],
      [a, b] = points[i];
    path += "Q" + x + " " + y + " " + (x + a) / 2 + " " + (y + b) / 2;
  }
  return path + "L" + points.at(-1).join(" ");
}

export function bounds(strokes) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const line of strokes)
    for (const [x, y] of line) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  return [left - 6, top - 6, right - left + 12, bottom - top + 12];
}

export function validOriginalInk(ink) {
  return (
    Array.isArray(ink) &&
    ink.length > 0 &&
    ink.every(
      (line) =>
        Array.isArray(line) &&
        line.length > 0 &&
        line.every(
          (point) =>
            Array.isArray(point) &&
            point.length === 2 &&
            point.every((n) => Number.isFinite(n) && Math.abs(n) <= 10000),
        ),
    )
  );
}
