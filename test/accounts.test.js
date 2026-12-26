import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";
import { verification, resend } from "../backend/verification.js";
import { myScript } from "../backend/recognition.js";

test("private SQLite libraries, durable sessions and stale sync", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ugar-test-"));
  const origin = "https://test.example.com";
  let server, base;
  const mail = new Map();
  const start = async () => {
    server = createApp(origin, undefined, {
      file: join(dir, "test.sqlite"),
      sendCode: async (email, code) => mail.set(email, code),
    });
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
  assert.equal((await post("register", credentials)).status, 400);
  const issue = async (email) => {
    const reply = await post("email-code", { email });
    assert.equal(reply.status, 200);
    assert.equal(reply.cookie, undefined);
    assert.deepEqual(Object.keys(reply.data), ["challenge"]);
    return { ...reply.data, code: mail.get(email) };
  };
  const proof = await issue("reader@example.org");
  assert.equal(
    (await post("email-code", { email: "READER@example.org" })).status,
    429,
  );
  const wrong = await post("register", {
    ...credentials,
    ...proof,
    code: "wrong",
  });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.cookie, undefined);
  const a = await post("register", { ...credentials, ...proof });
  assert.equal(
    (await post("register", { ...credentials, ...proof })).status,
    400,
  );
  assert.equal(a.status, 200);
  assert.match(a.header, /HttpOnly/);
  assert.match(a.header, /Secure/);
  const b = await post("register", {
    ...credentials,
    username: "reader2",
    ...(await issue("two@example.org")),
  });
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

test("mail challenges expire, lock after five misses, and never fall back to unverified signup", async () => {
  let now = 0,
    code;
  const service = verification(
    async (_, c) => {
      code = c;
    },
    () => {},
    () => now,
  );
  const issue = async () =>
    (await service.issue("me@example.org", "ip")).challenge;
  const first = await issue();
  for (let i = 0; i < 5; i++) assert.throws(() => service.check(first, "x"));
  assert.throws(() => service.check(first, code));
  const second = await issue();
  now += 600001;
  assert.throws(() => service.check(second, code));
  const third = await issue();
  const old = code;
  const fourth = await issue();
  assert.throws(() => service.check(third, old));
  assert.equal(service.check(fourth, code), "me@example.org");
  await assert.rejects(
    verification(null, () => {}).issue("me@example.org", "ip"),
    { status: 503 },
  );
  await assert.rejects(
    verification(
      async () => {
        throw Error("provider");
      },
      () => {},
    ).issue("me@example.org", "ip"),
    { status: 503 },
  );
  assert.equal(resend({}), null);
  let sent;
  await resend(
    { RESEND_API_KEY: "test", MAIL_FROM: "accounts@example.org" },
    async (url, options) => {
      assert.equal(url, "https://api.resend.com/emails");
      sent = JSON.parse(options.body);
      return new Response("{}");
    },
  )("me@example.org", "00002134");
  assert.deepEqual(sent.to, ["me@example.org"]);
  assert.match(sent.text, /00002134/);
});

test("Serve keeps progress separate by identity and rejects another reader's owner ID", async (t) => {
  const origin = "https://reader.example.ts.net:8443";
  const server = createApp(origin, undefined, { tailscale: true });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const call = async (login, path, data) =>
    fetch(base + path, {
      headers: {
        origin,
        "content-type": "application/json",
        ...(login ? { "tailscale-user-login": login } : {}),
      },
      method: data ? "POST" : "GET",
      body: JSON.stringify(data),
    });
  const session = async (login) =>
    (await (await call(login, "/api/session")).json()).user;
  const a = "reader1@example.org",
    b = "reader2@example.org";
  assert.equal((await call("", "/api/session")).status, 403);
  assert.equal((await call(a, "/api/login", {})).status, 403);
  assert.equal((await call(a, "/")).url, base + "/ugars-chance");
  const first = await session(a),
    second = await session(b);
  assert.notEqual(first.id, second.id);
  assert.equal(first.provider, "tailscale");
  const k = "place:story:sample";
  const value = { offset: 78, pen: true };
  const sync = (login, owner, edits = []) =>
    call(login, "/api/sync", { owner, since: 0, edits });
  assert.equal((await sync(a, first.id, [{ k, value, base: 0 }])).status, 200);
  assert.equal((await sync(b, first.id)).status, 401);
  assert.deepEqual((await (await sync(b, second.id)).json()).changes, []);
  const sameReader = await session(a);
  assert.equal(sameReader.id, first.id);
  assert.deepEqual(
    (await (await sync(a, sameReader.id)).json()).changes[0].value,
    value,
  );
});

test("public server ignores Tailscale identity headers", async (t) => {
  const server = createApp("https://reader.example.org", undefined, {
    sendCode: null,
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const res = await fetch(
    "http://127.0.0.1:" + server.address().port + "/api/session",
    { headers: { "tailscale-user-login": "reader@example.org" } },
  );
  assert.equal((await res.json()).user, null);
});
