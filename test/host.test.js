import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp, publisherURL } from "../server.js";
import { publishers } from "../src/publishers.js";
import { readFileSync } from "node:fs";

test("host accepts supported feeds and article links only", () => {
  for (const p of publishers) assert.equal(publisherURL(p.feed).href, p.feed);
  for (const s of JSON.parse(readFileSync("src/scores.json")))
    assert.equal(publisherURL(s.url).origin, new URL(s.url).origin);
  for (const value of [
    "https://example.org",
    "http://aeon.co/feed.rss",
    "https://aeon.co/contact",
  ])
    assert.throws(() => publisherURL(value));
});

test("hosted reader and publisher service use the configured origin", async (t) => {
  const origin = "https://reader.example.org";
  let requests = 0;
  const server = createApp(origin, async (url) => {
    requests++;
    return { url: url.href, html: "<feed/>" };
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const get = (path) => fetch(base + path);
  const post = (source) =>
    fetch(base + "/fetch", {
      method: "POST",
      headers: { origin: source, "Content-Type": "application/json" },
      body: JSON.stringify({ url: publishers[0].feed }),
    });
  assert.equal((await get("/status")).status, 200);
  assert.equal((await get("/reader_server.py")).status, 404);
  assert.match(await (await get("/")).text(), /id="annotation"/);
  const js = await (await get("/reader.js")).text();
  const key = readFileSync("dist/Readmark/reader_server.py", "utf8").match(
    /KEY = "([^"]+)"/,
  )[1];
  assert(!js.includes(key));
  assert.equal((await post("https://other.example.org")).status, 403);
  assert.equal((await post(origin)).status, 200);
  assert.equal((await (await post(origin)).json()).html, "<feed/>");
  assert.equal(requests, 1);
});
