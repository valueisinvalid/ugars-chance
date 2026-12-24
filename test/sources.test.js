import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { publishers, sources } from "../src/publishers.js";

const read = (name) =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));

test("only the four active publishers supply live and archived suggestions", () => {
  assert.deepEqual(
    publishers.map((p) => p.name),
    ["Aeon", "The Conversation", "Quanta Magazine", "The Marginalian"],
  );
  assert(sources.some((p) => p.name === "Gates Notes" && !p.feed));
  const permissions = read("../static/Readmark/manifest.json").host_permissions;
  for (const publisher of publishers) {
    assert(permissions.includes(new URL(publisher.feed).origin + "/*"));
  }
  for (const item of read("../src/scores.json")) {
    const publisher = publishers.find((p) => p.name === item.source);
    assert(publisher, item.source);
    assert.equal(new URL(item.url).origin, new URL(publisher.home).origin);
  }
});

test("The Marginalian accepts dated essays and excludes archive and signup pages", () => {
  const { article } = publishers.find((p) => p.name === "The Marginalian");
  assert(article.test("/2026/12/23/love-enchantment/"));
  for (const path of ["/", "/2026/12/", "/newsletter/", "/feed/"])
    assert(!article.test(path));
});
