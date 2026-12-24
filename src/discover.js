const key = __READMARK_LOCAL_KEY__;
import { analyze } from "./metrics.js";
import { extract } from "./extract.js";
import backup from "./scores.json";
export const publishers = [
  {
    name: "Aeon",
    home: "https://aeon.co/",
    article: /^\/(essays|ideas)\/[^/]+\/?$/,
  },
  {
    name: "The Conversation",
    home: "https://theconversation.com/global",
    article: /^\/[\w-]+-\d{4,}\/?$/,
  },
  {
    name: "Quanta Magazine",
    home: "https://www.quantamagazine.org/",
    article: /^\/[\w-]+-\d{8}\/?$/,
  },
  {
    name: "Gates Notes",
    home: "https://www.gatesnotes.com/home",
    article: /\/reader\/[^/]+\/?$/i,
  },
];
const base = location.protocol === "file:" ? "http://127.0.0.1:48321" : "";
const extension = location.protocol === "chrome-extension:";
const host = (url) => new URL(url).hostname.replace(/^www\./, "");
const sourceOf = (url) => publishers.find((p) => host(p.home) === host(url));
export function cleanUrl(input, baseUrl) {
  const value = input.trim();
  const u = new URL(
    !baseUrl && !/^https?:\/\//i.test(value) ? "https://" + value : value,
    baseUrl,
  );
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.port ||
    !sourceOf(u.href)
  )
    throw Error("Use an article link from one of the four publishers.");
  u.protocol = "https:";
  u.hash = "";
  for (const k of [...u.searchParams.keys()])
    if (/^(?:utm_|gclid|fbclid|ref$|WT\.)/i.test(k)) u.searchParams.delete(k);
  return u.href;
}
async function request(url) {
  let r;
  try {
    r = await fetch(extension ? url : base + "/fetch", {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(18000),
      ...(extension
        ? {}
        : {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Readmark": key },
            body: JSON.stringify({ url }),
          }),
    });
  } catch (e) {
    if (e.name === "TimeoutError") throw Error("Timed out");
    throw Error(
      extension
        ? "Could not reach publisher"
        : "Start Readmark.command on your Mac, then try again.",
    );
  }
  if (!r.ok) {
    const status = extension
      ? r.status
      : (await r.json().catch(() => ({}))).status;
    throw Error(
      status === 403
        ? "Access denied"
        : status === 429
          ? "Try again later"
          : status === 404
            ? "Page not found"
            : "Source unavailable",
    );
  }
  const response = extension
    ? { url: r.url, html: await r.text() }
    : await r.json();
  if (
    !sourceOf(response.url) ||
    host(response.url) !== host(url) ||
    response.html.length > 6500000
  )
    throw Error("Unexpected page");
  return response;
}
function inert(html) {
  // Parse untrusted markup in an inert document. Never insert it in the app.
  const doc = document.implementation.createHTMLDocument("");
  const template = doc.createElement("template");
  template.innerHTML = html;
  doc.body.replaceChildren(template.content);
  return doc;
}
export async function getArticle(input) {
  let url;
  try {
    url = cleanUrl(input);
  } catch {
    throw Error(
      "Paste an article URL from Aeon, The Conversation, Quanta Magazine or Gates Notes.",
    );
  }
  const src = sourceOf(url);
  if (
    /^\/(?:home|global|essays|books|latest|videos)?\/?$/.test(
      new URL(url).pathname,
    )
  )
    throw Error(
      "That is a section or homepage. Paste a specific article link.",
    );
  if (src.name !== "Gates Notes" && !src.article.test(new URL(url).pathname))
    throw Error("Please use a direct article link, not a category or listing.");
  const answer = await request(url);
  const doc = inert(answer.html);
  let article = extract(doc, answer.url);
  if (
    !article &&
    src.name === "Gates Notes" &&
    extension &&
    doc.getElementById("__NEXT_DATA__")
  )
    article = await renderGates(url);
  if (
    !article ||
    /^(Access Denied|Just a moment|Please wait|Robot Check|Page not found|Forbidden)/i.test(
      article.title,
    ) ||
    article.text.length < 300 ||
    article.text.length > 750000
  )
    throw Error("Could not find a complete article on this page.");
  if (article.source !== src.name)
    throw Error("The publisher redirected this link.");
  return article;
}
// This runs only after choosing a Gates Notes link in the Chrome extension.
// The site initially serves an empty page and loads its article in JavaScript.
async function renderGates(url) {
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    for (let i = 0; i < 15; i++) {
      await new Promise((done) => setTimeout(done, 850));
      const state = await chrome.tabs.get(tab.id);
      if (
        !state.url?.startsWith("https://www.gatesnotes.com/") ||
        state.status !== "complete"
      )
        continue;
      const target = { tabId: tab.id };
      const [{ result: ready }] = await chrome.scripting.executeScript({
        target,
        func: () =>
          !!document.querySelector("h1") &&
          document.querySelectorAll("p").length >= 4,
      });
      if (!ready) continue;
      await chrome.scripting.executeScript({ target, files: ["capture.js"] });
      const [{ result }] = await chrome.scripting.executeScript({
        target,
        func: () => globalThis.readmarkCapture(),
      });
      if (result) return result;
    }
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
  }
}
const canonical = (url) => new URL(url).pathname.replace(/\/$/, "");
function lookup(url) {
  return backup.find(
    (x) =>
      sourceOf(x.url) === sourceOf(url) && canonical(x.url) === canonical(url),
  );
}
const feeds = [
  "https://aeon.co/feed.rss",
  "https://theconversation.com/global/articles.atom",
  "https://www.quantamagazine.org/feed/",
  "https://www.gatesnotes.com/home",
];
const text = (node) => (node?.textContent || "").replace(/\s+/g, " ").trim();
function listFeed(xml, src) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const entries = [];
  for (const item of doc.querySelectorAll("entry,item")) {
    try {
      const link =
        item.querySelector('link[rel="alternate"]') ||
        item.querySelector("link");
      const url = cleanUrl(link.getAttribute("href") || text(link), src.home);
      if (sourceOf(url) !== src || !src.article.test(new URL(url).pathname))
        continue;
      const title = text(item.querySelector("title"));
      if (!title) continue;
      const saved = lookup(url);
      let metrics = saved?.metrics;
      let method = metrics ? "Previous count" : "";
      if (src.name === "The Conversation") {
        const html = item.querySelector("content")?.textContent || "";
        if (/<iframe/i.test(html) && /podcast|episode/i.test(html)) continue;
        const body = inert(html);
        body
          .querySelectorAll(
            "figure, aside, .fine-print, footer, script, style, iframe, form, .slot, figcaption, nav, .related",
          )
          .forEach((e) => e.remove());
        const prose = [...body.querySelectorAll("p, h2, h3, li")]
          .filter((e) => !e.querySelector("p,li"))
          .map(text)
          .filter((t) => t && !/^read more:/i.test(t))
          .join("\n\n");
        if (prose.length < 1350) continue;
        metrics = analyze(prose, true);
        method = "Feed estimate";
      }
      const category = text(item.querySelector("category"));
      entries.push({ title, url, source: src.name, metrics, method, category });
    } catch {}
  }
  return entries;
}
function gatesList(html, src) {
  const result = [];
  for (const node of inert(html).querySelectorAll('a[href*="/reader/"]')) {
    try {
      const url = cleanUrl(node.getAttribute("href"), src.home);
      if (sourceOf(url) !== src || !src.article.test(new URL(url).pathname))
        continue;
      const saved = lookup(url);
      const title =
        saved?.title ||
        text(node.querySelector("h2,h3")) ||
        text(node).slice(0, 140);
      if (title)
        result.push({
          url,
          title,
          source: src.name,
          metrics: saved?.metrics,
          method: "Previous count",
        });
    } catch {}
  }
  return result;
}
export async function scan(src) {
  let reason;
  try {
    const response = await request(feeds[publishers.indexOf(src)]);
    const entries =
      src.name === "Gates Notes"
        ? gatesList(response.html, src)
        : listFeed(response.html, src);
    if (entries.length) return { entries, status: entries.length + " titles" };
    reason =
      src.name === "Gates Notes" ? "JavaScript required" : "No usable entries";
  } catch (e) {
    reason = e.message;
  }
  const entries = backup
    .filter((a) => a.source === src.name)
    .map((a) => ({ ...a, snapshot: true, method: "Archived count" }));
  return {
    entries,
    status: reason + " · " + entries.length + " archived",
    archived: true,
  };
}

export { tier, chooseSeven } from "./ranking.js";
