import { test } from "node:test";
import assert from "node:assert/strict";
import {
  tokens,
  relocate,
  context,
  sentenceAt,
  bounds,
  pathData,
} from "../src/annotations.js";
import { restoreBackup } from "../src/backup.js";

test("word anchors preserve punctuation, accents and repeated occurrences", () => {
  const text = "I’m reading café menus.\n\nA well-known café.";
  const matches = [...text.matchAll(tokens)];
  assert.deepEqual(
    matches.map((m) => m[0]),
    ["I’m", "reading", "café", "menus", "A", "well-known", "café"],
  );
  const offset = matches.at(-1).index;
  const note = { offset, word: "café", excerpt: context(text, offset, "café") };
  assert.equal(note.excerpt, "A well-known café.");
  const prefix = "🎲 New. ";
  assert.equal(
    relocate([note], text, prefix + text)[0].offset,
    offset + prefix.length,
  );
  assert.equal(relocate([note], text, text.slice(0, offset))[0].offset, -1);
  assert.equal(
    relocate([note], text, text.replace("café.", "caféteria."))[0].offset,
    -1,
  );
});
test("stroke geometry keeps dots and crops empty space", () => {
  const points = [
    [9, 14],
    [20, 40],
    [90, 30],
  ];
  assert.deepEqual(bounds([points]), [3, 8, 93, 38]);
  assert.deepEqual(
    bounds([
      [
        [-12.5, -9],
        [-8, -3.25],
      ],
    ]),
    [-18.5, -15, 16.5, 17.75],
  );
  assert.equal(pathData([[9, 9]]), "M9 9L9 9");
  assert.match(pathData(points), /^M9 14Q.*L90 30$/);
});
test("backup import remaps IDs and validates notes", () => {
  const data = {
    format: "ugars-chance-1",
    stories: [
      {
        story: {
          id: "story:original",
          title: "A",
          source: "Test",
          text: "A seed.",
        },
        notes: [
          {
            word: "seed",
            offset: 2,
            meaning: "tohum",
            excerpt: "A seed.",
            strokes: [[[3, 4]]],
          },
        ],
        place: { offset: 2, editing: true },
        current: true,
      },
    ],
  };
  const records = restoreBackup(data);
  const note = Object.values(records).find((v) => v.id?.startsWith("note:"));
  assert.notEqual(records.lastRead, "story:original");
  assert.equal(note.article, records.lastRead);
  assert.equal(records["place:" + records.lastRead].offset, 2);
  data.stories[0].notes[0].strokes = [[[540, 14]]];
  assert.throws(() => restoreBackup(data));
});

test("notebook shows exactly the containing sentence and highlights the selected occurrence", () => {
  const sample =
    "At the back of a small town library, a wooden box sits between two shelves. Each drawer has a label. One says beans.";
  assert.equal(
    context(sample, sample.indexOf("between"), "between"),
    sample.split(". ")[0] + ".",
  );
  const text =
    "Start. Dr. Reed found a seed and planted that seed. What happened?";
  const { text: sentence, index } = sentenceAt(text, text.lastIndexOf("seed"));
  assert.equal(sentence, "Dr. Reed found a seed and planted that seed.");
  assert.equal(index, sentence.lastIndexOf("seed"));
  assert.equal(sentenceAt(text, text.indexOf("What")).text, "What happened?");
});
