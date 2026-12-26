import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";
import { myScript } from "../backend/recognition.js";

test("private SQLite libraries, durable sessions and stale sync", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ugar-test-"));
  const origin = "https://test.example.com";
  let server, base;
  const start = async () => {
    server = createApp(origin, undefined, { file: join(dir, "test.sqlite") });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    base = "http://127.0.0.1:" + server.address().port;
  };
  await start();
  t.after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const post = async (path, body, cookie = "", from = origin) => {
    const res = await fetch(base + "/api/" + path, {
      method: "POST",
      headers: { "content-type": "application/json", origin: from, cookie },
      body: JSON.stringify(body),
    });
    const header = res.headers.get("set-cookie");
    return {
      status: res.status,
      data: await res.json(),
      cookie: header?.split(";")[0],
      header,
    };
  };
  const credentials = { username: "reader", password: "test password 123456" };
  assert.equal(
    (await post("register", credentials, "", "https://other.example.com"))
      .status,
    403,
  );
  const a = await post("register", credentials);
  assert.equal(a.status, 200);
  assert.match(a.header, /HttpOnly/);
  assert.match(a.header, /Secure/);
  const b = await post("register", { ...credentials, username: "reader2" });
  const owner = a.data.user.id;
  const sync = (edits, cookie = a.cookie, id = owner) =>
    post("sync", { owner: id, since: 0, edits }, cookie);
  const k = "draft:new";
  const value = { title: "Private", text: "A draft", url: "" };
  const first = await sync([{ k, base: 0, value }]);
  assert.equal(first.data.changes[0].value.text, "A draft");
  assert.equal((await sync([], b.cookie)).status, 401);
  assert.deepEqual((await sync([], b.cookie, b.data.user.id)).data.changes, []);
  server.close();
  await once(server, "close");
  await start();
  const persisted = await sync([]);
  assert.equal(persisted.data.changes[0].value.title, "Private");
  const rev = first.data.changes[0].rev;
  assert.equal(
    (await sync([{ k, base: rev, value: null }])).data.changes[0].value,
    null,
  );
  const stale = await sync([{ k, base: rev, value }]);
  assert.deepEqual(stale.data.conflicts, [k]);
  assert.equal(stale.data.changes[0].value, null);
  assert.equal((await post("logout", { owner }, a.cookie)).status, 200);
  assert.equal((await sync([])).status, 401);
  assert.equal(
    (await post("login", { ...credentials, password: "wrong password!" }))
      .status,
    401,
  );
});

test("MyScript transport is opt-in and sends Turkish ink only", async () => {
  assert.equal(myScript({}), null);
  const recognize = myScript(
    { MYSCRIPT_APPLICATION_KEY: "test", MYSCRIPT_HMAC_KEY: "other" },
    async (url, options) => {
      assert.equal(new URL(url).hostname, "cloud.myscript.com");
      const data = JSON.parse(options.body);
      assert.equal(data.configuration.lang, "tr_TR");
      assert.deepEqual(data.strokeGroups[0].strokes, [
        { x: [1, 2], y: [3, 4] },
      ]);
      assert.equal(options.headers.accept, "text/plain");
      return new Response(" çiçek\n");
    },
  );
  assert.equal(
    await recognize([
      [
        [1, 3],
        [2, 4],
      ],
    ]),
    "çiçek",
  );
});
