import { validOriginalInk } from "../src/annotations.js";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { myScript, validInk } from "./recognition.js";

const derive = promisify(scrypt);
const hash = (token) => createHash("sha256").update(token).digest("hex");
const lifetime = 30 * 86400;
const validKey = (k) =>
  typeof k === "string" &&
  k.length <= 3000 &&
  /^(?:lastRead|preferences|draft:new|(?:draft:|place:)?story:.+|note:.+)$/.test(
    k,
  );
function validRecord(k, v) {
  if (!validKey(k)) return false;
  if (v === null) return true;
  if (k === "lastRead") return typeof v === "string" && v.startsWith("story:");
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  if (k === "preferences")
    return (
      ["words", "grade"].every(
        (f) =>
          ["any", "low", "high"].includes(v[f]) &&
          Number.isFinite(v[f + "Limit"]),
      ) && ["new", "words", "grade", "long", "tough"].includes(v.sort)
    );
  if (k.startsWith("place:"))
    return v.offset === null || Number.isSafeInteger(v.offset);
  if (k.startsWith("note:"))
    return (
      v.id === k &&
      typeof v.article === "string" &&
      v.article.startsWith("story:") &&
      Number.isSafeInteger(v.offset) &&
      typeof v.word === "string" &&
      typeof v.excerpt === "string" &&
      typeof v.meaning === "string" &&
      v.meaning.length <= 180 &&
      (v.ink === undefined || validOriginalInk(v.ink)) &&
      validInk(v.strokes)
    );
  if (
    typeof v.text !== "string" ||
    v.text.length > 750000 ||
    typeof v.title !== "string" ||
    typeof (v.url ?? "") !== "string"
  )
    return false;
  return (
    k.startsWith("draft:") ||
    (v.id === k &&
      !v.metrics &&
      typeof v.source === "string" &&
      Number.isFinite(v.saved))
  );
}
function error(status, message) {
  throw Object.assign(Error(message), { status });
}
async function read(req, max) {
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) error(413, "Request too large.");
    parts.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString());
  } catch {
    error(400, "Invalid request.");
  }
}

export function accounts(
  origin,
  { file = ":memory:", recognize = myScript() } = {},
) {
  if (file !== ":memory:")
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=3000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,digest BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner TEXT REFERENCES users(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS records(rev INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT REFERENCES users(id) ON DELETE CASCADE,k TEXT NOT NULL,payload TEXT, UNIQUE(owner,k));
    CREATE INDEX IF NOT EXISTS changes ON records(owner,rev);
  `);
  const find = db.prepare("SELECT * FROM users WHERE name=?");
  const session = db.prepare(
    "SELECT id,name FROM users JOIN sessions ON owner=id WHERE token=? AND expires>?",
  );
  const previous = db.prepare(
    "SELECT rev,payload FROM records WHERE owner=? AND k=?",
  );
  const insert = db.prepare(
    "INSERT OR REPLACE INTO records(owner,k,payload) VALUES (?,?,?)",
  );
  const changes = db.prepare(
    "SELECT rev,k,payload FROM records WHERE owner=? AND rev>? ORDER BY rev",
  );
  const secure = origin.startsWith("https:");
  const cookie = secure ? "__Host-ugar" : "ugar";
  const setCookie = (res, value, age) =>
    res.setHeader(
      "Set-Cookie",
      cookie +
        "=" +
        value +
        "; HttpOnly; Path=/; SameSite=Lax; Max-Age=" +
        age +
        (secure ? "; Secure" : ""),
    );
  const attempts = new Map();
  let working = 0;
  function rate(key, max) {
    const now = Date.now();
    if (attempts.size > 5000)
      for (const [k, v] of attempts) if (v.end <= now) attempts.delete(k);
    if (!attempts.has(key) || attempts.get(key).end <= now)
      attempts.set(key, { n: 0, end: now + 60000 });
    if (++attempts.get(key).n > max)
      error(429, "Too many attempts. Please wait a minute.");
  }
  function sync(id, { since, edits }) {
    if (
      !Number.isSafeInteger(since) ||
      since < 0 ||
      !Array.isArray(edits) ||
      edits.length > 500
    )
      error(400, "Invalid sync request.");
    const conflicts = [];
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const { k, value, base } of edits) {
        if (!validRecord(k, value) || !Number.isSafeInteger(base) || base < 0)
          error(400, "Invalid record.");
        const old = previous.get(id, k);
        const json = value === null ? null : JSON.stringify(value);
        if ((old?.payload ?? null) === json) continue;
        // A stale device must not bring a deleted record back or erase newer edits.
        if ((old?.rev ?? 0) !== base) {
          conflicts.push(k);
          continue;
        }
        insert.run(id, k, json);
      }
      if (edits.length) {
        const usage = db
          .prepare(
            "SELECT count(*) AS n, sum(length(CAST(payload AS BLOB))+length(k)) AS bytes FROM records WHERE owner=?",
          )
          .get(id);
        if (usage.n > 50000 || usage.bytes > 50000000)
          error(413, "Library is full. Download a backup.");
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    const rows = changes.all(id, since);
    for (const k of conflicts) {
      const row = previous.get(id, k);
      if (row && row.rev <= since) rows.push({ ...row, k });
    }
    return {
      conflicts,
      changes: rows.map(({ rev, k, payload }) => ({
        rev,
        k,
        value: JSON.parse(payload),
      })),
    };
  }
  async function route(req, res) {
    const token = hash(
      (req.headers.cookie || "")
        .split(/;\s*/)
        .find((x) => x.startsWith(cookie + "="))
        ?.slice(cookie.length + 1) || "",
    );
    const user = session.get(token, Date.now());
    if (req.method === "GET" && req.url === "/api/session")
      return { user: user ?? null, recognition: !!recognize };
    if (
      req.method !== "POST" ||
      req.headers.origin !== origin ||
      req.headers["content-type"] !== "application/json"
    )
      error(403, "Check the site address.");
    if (["/api/login", "/api/register"].includes(req.url)) {
      const { username, password } = await read(req, 2048);
      const name =
        typeof username === "string" ? username.trim().toLowerCase() : "";
      if (
        !/^[a-z0-9_.-]{3,40}$/.test(name) ||
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 256
      )
        error(
          400,
          "Use a 3–40 character username and a password of at least 12 characters.",
        );
      rate("host:" + req.socket.remoteAddress, 40);
      rate("name:" + name, 10);
      if (working >= 2) error(429, "Please try again shortly.");
      const signingUp = req.url === "/api/register";
      const account = find.get(name);
      const salt = account?.salt ?? randomBytes(16).toString("hex");
      let digest;
      working++;
      try {
        digest = await derive(password, salt, 64, {
          N: 131072,
          r: 8,
          p: 1,
          maxmem: 160 * 1024 * 1024,
        });
      } finally {
        working--;
      }
      const id = account?.id ?? randomUUID();
      if (signingUp) {
        if (
          !db
            .prepare("INSERT OR IGNORE INTO users VALUES (?,?,?,?)")
            .run(id, name, salt, digest).changes
        )
          error(409, "Username already in use.");
      } else if (!account || !timingSafeEqual(account.digest, digest))
        error(401, "Incorrect username or password.");
      const secret = randomBytes(32).toString("hex");
      db.prepare("DELETE FROM sessions WHERE expires<=? OR token=?").run(
        Date.now(),
        token,
      );
      db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
        hash(secret),
        id,
        Date.now() + lifetime * 1000,
      );
      setCookie(res, secret, lifetime);
      return { user: { id, name } };
    }
    if (!user) error(401, "Please sign in again.");
    const data = await read(req, req.url === "/api/sync" ? 8000000 : 200000);
    if (data?.owner !== user.id) error(401, "Account changed. Please reload.");
    if (req.url === "/api/logout") {
      db.prepare("DELETE FROM sessions WHERE token=?").run(token);
      setCookie(res, "", 0);
      return { ok: true };
    }
    if (req.url === "/api/sync") {
      rate("sync:" + user.id, 360);
      return sync(user.id, data);
    }
    if (req.url === "/api/recognize" && recognize) {
      rate("ink:" + user.id, 30);
      if (!validInk(data.strokes) || !data.strokes.length)
        error(400, "Invalid ink.");
      try {
        return { text: await recognize(data.strokes) };
      } catch {
        error(502, "Handwriting service unavailable.");
      }
    }
    error(404, "Not available.");
  }
  return {
    async handle(req, res, reply) {
      try {
        reply(200, await route(req, res));
      } catch (e) {
        reply(e.status || 500, {
          error: e.status ? e.message : "Service unavailable.",
        });
      }
    },
    close() {
      db.close();
    },
  };
}
