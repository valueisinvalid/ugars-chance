// Hosted version. The extension and offline HTML use their own transports.
import { accounts } from "./backend/accounts.js";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { sources } from "./src/publishers.js";

const limit = 6500000;
const types = {
  "index.html": "text/html; charset=utf-8",
  "reader.css": "text/css",
  "reader.js": "text/javascript",
  "pdf.js": "text/javascript",
  "icon32.png": "image/png",
  "icon128.png": "image/png",
  "LICENSES.txt": "text/plain; charset=utf-8",
};

export function publisherURL(raw) {
  if (
    typeof raw !== "string" ||
    raw.length > 2400 ||
    !raw.startsWith("https://")
  )
    throw Error();
  const url = new URL(raw);
  const host = url.hostname.replace(/^www\./, "");
  const publisher = sources.find(
    (p) => new URL(p.home).hostname.replace(/^www\./, "") === host,
  );
  if (
    !publisher ||
    url.username ||
    url.password ||
    url.port ||
    (url.href !== publisher.feed &&
      publisher.article &&
      !publisher.article.test(url.pathname))
  )
    throw Error();
  url.hash = "";
  return url;
}

async function retrieve(url) {
  const signal = AbortSignal.timeout(14000);
  for (let redirects = 0; redirects <= 3; redirects++) {
    const response = await fetch(url, {
      signal,
      redirect: "manual",
      headers: {
        "user-agent": "UgarsChance/3.0 (reading library)",
        accept:
          "text/html,application/xhtml+xml,application/rss+xml,application/atom+xml,application/xml",
      },
    });
    const type = response.headers
      .get("content-type")
      ?.split(";")[0]
      .trim()
      .toLowerCase();
    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.has("location")
    ) {
      await response.body?.cancel();
      url = publisherURL(new URL(response.headers.get("location"), url).href);
      continue;
    }
    if (
      !response.ok ||
      ![
        "text/html",
        "application/xhtml+xml",
        "application/rss+xml",
        "application/atom+xml",
        "text/xml",
        "application/xml",
      ].includes(type)
    ) {
      await response.body?.cancel();
      throw Object.assign(Error(), {
        status: response.ok ? 502 : response.status,
      });
    }
    const chunks = [];
    let size = 0;
    for await (const bytes of response.body) {
      size += bytes.length;
      if (size > limit) throw Error();
      chunks.push(bytes);
    }
    return { url: url.href, html: Buffer.concat(chunks).toString("utf8") };
  }
  throw Error();
}

export function createApp(origin, getPage = retrieve, options) {
  const api = accounts(origin, options);
  const assets = new Map(
    Object.entries(types).map(([name, type]) => [
      "/" + name,
      {
        type,
        body: readFileSync(new URL("./dist/web/" + name, import.meta.url)),
      },
    ]),
  );
  let active = 0,
    requests = 0,
    reset = 0;
  const feeds = new Map();
  const server = createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    async (req, res) => {
      function reply(code, payload, type = "application/json; charset=utf-8") {
        const data = Buffer.isBuffer(payload)
          ? payload
          : Buffer.from(JSON.stringify(payload));
        res.writeHead(code, {
          "Content-Type": type,
          "Content-Length": data.length,
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "DENY",
          "Referrer-Policy": "no-referrer",
          "Cache-Control": type.startsWith("application/json")
            ? "no-store"
            : "no-cache",
          "Content-Security-Policy":
            "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; font-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        });
        res.end(data);
      }
      if (req.url.startsWith("/api/")) return api.handle(req, res, reply);
      if (["HEAD", "GET"].includes(req.method)) {
        const path = req.url.split("?")[0];
        if (path === "/status") return reply(200, { ok: true });
        if (path === "/ugars-chance/" || (path === "/" && options?.tailscale)) {
          res.writeHead(302, {
            Location: "/ugars-chance",
            "Cache-Control": "no-store",
          });
          return res.end();
        }
        const asset = assets.get(
          path === "/" || path === "/ugars-chance" ? "/index.html" : path,
        );
        return asset ? reply(200, asset.body, asset.type) : reply(404, {});
      }
      if (req.method !== "POST" || req.url !== "/fetch") return reply(404, {});
      if (
        req.headers.origin !== origin ||
        req.headers["content-type"] !== "application/json"
      )
        return reply(403, {});
      if (Date.now() > reset) {
        reset = Date.now() + 60000;
        requests = 0;
      }
      if (++requests > 180 || active >= 12) return reply(429, { status: 429 });
      if (!(
        Number(req.headers["content-length"]) > 0 &&
        Number(req.headers["content-length"]) < 4096
      ))
        return reply(413, {});
      let url;
      try {
        let body = "";
        req.setEncoding("utf8");
        for await (const chunk of req) body += chunk;
        url = publisherURL(JSON.parse(body).url);
      } catch {
        return reply(400, { status: "unsupported" });
      }
      if (active >= 12) return reply(429, { status: 429 });
      active++;
      try {
        const cached = feeds.get(url.href);
        if (cached?.expires > Date.now()) return reply(200, cached.page);
        const page = await getPage(url);
        if (sources.some((p) => p.feed === url.href))
          feeds.set(url.href, { page, expires: Date.now() + 900000 });
        reply(200, page);
      } catch (e) {
        reply(502, { status: e.status || "unavailable" });
      } finally {
        active--;
      }
    },
  );
  server.on("close", api.close);
  return server;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.PORT || 3000);
  const origin = new URL(
    process.env.PUBLIC_ORIGIN || "http://localhost:" + port,
  );
  if (
    origin.protocol !== "https:" &&
    !["127.0.0.1", "localhost"].includes(origin.hostname)
  )
    throw Error("Use an HTTPS PUBLIC_ORIGIN for the hosted site.");
  const tailscale = process.env.TAILSCALE_AUTH === "1";
  const socket = tailscale && process.env.SERVE_SOCKET;
  if (
    tailscale &&
    ((!socket && process.env.HOST !== "127.0.0.1") ||
      (socket && !socket.startsWith("/")) ||
      origin.protocol !== "https:" ||
      !origin.hostname.endsWith(".ts.net"))
  )
    throw Error(
      "Tailscale identity requires a private socket or loopback and an HTTPS ts.net origin.",
    );
  const server = createApp(origin.origin, retrieve, {
    tailscale,
    file: process.env.DATABASE_PATH || "data/library.sqlite",
  });
  if (socket) server.listen(socket);
  else server.listen(port, process.env.HOST || "0.0.0.0");
  server.on("listening", () =>
    console.log("Ugar’s Chance listening for " + origin.origin),
  );
}
