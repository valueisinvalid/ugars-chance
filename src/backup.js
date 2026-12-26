import { tokens, validOriginalInk } from "./annotations.js";

// Only accept known fields. Imported stories get fresh IDs, so a restore
// cannot overwrite a newer local edit, even if both devices share a backup.
function check(condition) {
  if (!condition) throw Error("Invalid reading backup");
}
function string(value, max) {
  check(typeof value === "string" && value.length <= max);
  return value;
}
function draft(value) {
  return {
    title: string(value.title, 500),
    url: string(value.url, 2000),
    text: string(value.text, 750000),
  };
}
function noteData(note, article, words) {
  const word = string(note.word, 750000);
  const offset = note.offset;
  check(offset === -1 || words.get(offset) === word);
  check(Array.isArray(note.strokes));
  for (const stroke of note.strokes) {
    check(Array.isArray(stroke) && stroke.length);
    for (const pos of stroke) {
      check(
        Array.isArray(pos) &&
          pos.length === 2 &&
          pos.every(
            (n, i) => Number.isInteger(n) && n >= 0 && n <= (i ? 144 : 480),
          ),
      );
    }
  }
  return {
    article,
    word,
    offset,
    id: "note:" + crypto.randomUUID(),
    strokes: note.strokes,
    ...(validOriginalInk(note.ink)
      ? { ink: note.ink, recognized: !!note.recognized }
      : {}),
    meaning: string(note.meaning, 180),
    excerpt: string(note.excerpt, 750150),
    updated: Number.isFinite(note.updated) ? note.updated : Date.now(),
  };
}
export function restoreBackup(data) {
  check(data?.format === "ugars-chance-1" && Array.isArray(data.stories));
  const records = {};
  if (data.draft) records["draft:new"] = draft(data.draft);
  for (const { story, notes, place, pending, current } of data.stories) {
    const id = "story:" + crypto.randomUUID();
    const text = string(story.text, 750000);
    const url = string(story.url || "", 2400);
    check(text.trim() && (!url || /^https?:\/\//i.test(url)));
    records[id] = {
      id,
      text,
      url,
      title: string(story.title, 10000),
      source: string(story.source, 500),
      author: string(story.author || "", 1000),
      saved: Date.now(),
      fallback: !!story.fallback,
    };
    const words = new Map(
      Array.from(text.matchAll(tokens), (m) => [m.index, m[0]]),
    );
    check(Array.isArray(notes));
    for (const note of notes) {
      const n = noteData(note, id, words);
      records[n.id] = n;
    }
    if (place)
      records["place:" + id] = {
        offset: words.has(place.offset) ? place.offset : null,
        editing: !!place.editing,
        pen: !!place.pen,
      };
    if (pending) records["draft:" + id] = draft(pending);
    if (current) records.lastRead = id;
  }
  return records;
}
