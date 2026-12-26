// Offsets use the same UTF-16 indices as String.slice and RegExp.matchAll.
export const tokens = /[\p{L}\p{M}]+(?:[’'‐-][\p{L}\p{M}]+)*|\d+(?:[.,]\d+)*/gu;

export function context(text, offset, word) {
  const left = text.slice(Math.max(0, offset - 65), offset);
  const right = text.slice(offset + word.length, offset + word.length + 65);
  return (
    left.slice(left.lastIndexOf("\n") + 1) +
    word +
    right.split("\n")[0]
  ).trim();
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
  let left = 480,
    right = 0,
    top = 144,
    bottom = 0;
  for (const line of strokes)
    for (const [x, y] of line) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  return [left - 6, top - 6, right - left + 12, bottom - top + 12];
}
