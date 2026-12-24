import { Readability } from "@mozilla/readability";

const clean = (value) =>
  (value || "")
    .replace(/[\u00ad\u200b]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const domains = {
  "aeon.co": ["Aeon", "#article-content, .article-content"],
  "theconversation.com": [
    "The Conversation",
    "article .content-body, .entry-content[itemprop='articleBody']",
  ],
  "quantamagazine.org": [
    "Quanta Magazine",
    "#postBody .post__content.wysiwyg, #postBody .post__content__section, #postBody .post__content",
  ],
  "themarginalian.org": ["The Marginalian", ".post_content .entry_content"],
  "gatesnotes.com": [
    "Gates Notes",
    "[itemprop='articleBody'], .article-body, .article-content, .articleBody, #articleBody, .post-content, .article-text",
  ],
};
function metadata(doc) {
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(s.textContent);
      const item = [data]
        .flat()
        .flatMap((x) => x["@graph"] || x)
        .find((x) => /Article|BlogPosting|Reportage/.test(x["@type"]));
      if (item) return item;
    } catch {}
  }
  return {};
}
function paragraphs(roots) {
  const result = [];
  const visited = new WeakSet();
  const seen = new Set();
  for (const root of roots) {
    for (const el of root.querySelectorAll(
      "p, h2, h3, h4, li, blockquote, pre",
    )) {
      if (visited.has(el)) continue;
      visited.add(el);
      if (
        el.querySelector("p, li, blockquote, h2, h3, h4") ||
        el.closest("a, button")
      )
        continue;
      const t = clean(el.textContent);
      if (
        !t ||
        seen.has(t) ||
        /^(?:\d+\s*(?:min|minute)s?\s*(?:listen|read)$|read more:|sign up (?:for|to) |subscribe to |republish this |get quanta magazine |share this article|click here to |listen to this |follow us on |advertisement$)/i.test(
          t,
        )
      )
        continue;
      if (t.length > 60) seen.add(t);
      result.push(t);
    }
  }
  return result.join("\n\n");
}
// The RSS edition appends support and signup sections after the article.
export function marginalianText(root) {
  const end = [...root.querySelectorAll("h3")].find((h) =>
    /^(?:donating\s*=\s*loving|newsletter)$/i.test(clean(h.textContent)),
  );
  if (end) {
    for (let el = end; el && el !== root; el = el.parentElement) {
      while (el.nextSibling) el.nextSibling.remove();
    }
    end.remove();
  }
  root
    .querySelectorAll(
      "figure,figcaption,aside,.wp-caption,footer,form,script,style,iframe,.flipboard-keep",
    )
    .forEach((el) => el.remove());
  root.querySelectorAll("br").forEach((el) => el.replaceWith(" "));
  return paragraphs([root]);
}
export function extract(document, address) {
  const url = new URL(address);
  const site = domains[url.hostname.replace(/^www\./, "")];
  if (!site || !/^https?:$/.test(url.protocol)) return null;
  if (
    site[0] === "The Marginalian" &&
    !document.querySelector("body.single-post,.post_content h1.entry-title")
  )
    return null;
  if (
    /^\/(?:global|essays|books|videos|articles|home|latest)?\/?$/.test(
      url.pathname,
    )
  )
    return null;
  url.hash = "";
  for (const k of [...url.searchParams.keys()])
    if (/^(utm_|fbclid|gclid|ref$)/i.test(k)) url.searchParams.delete(k);
  const data = metadata(document);
  const meta = (name) =>
    document.querySelector(
      'meta[property="' + name + '"], meta[name="' + name + '"]',
    )?.content;
  const headline = [...document.querySelectorAll("h1")]
    .map((h) => clean(h.textContent))
    .filter(
      (t) =>
        t &&
        !/^(the website of bill gates|gates notes|the conversation|aeon|quanta magazine)$/i.test(
          t,
        ),
    );
  let title =
    (site[0] === "The Marginalian" &&
      (clean(
        document.querySelector(".post_content h1.entry-title")?.textContent,
      ) ||
        meta("og:title"))) ||
    headline[0] ||
    data.headline ||
    meta("og:title") ||
    document.title;
  let author =
    [data.author]
      .flat()
      .map((x) => (typeof x === "string" ? x : x?.name))
      .filter(Boolean)
      .join(", ") ||
    meta("author") ||
    document.querySelector(
      '[rel=author], a[href*="/authors/"], [itemprop="author"] [itemprop="name"]',
    )?.textContent;
  const doc = document.cloneNode(true);
  doc
    .querySelectorAll(
      'nav,footer,aside,script,noscript,style,template,iframe,figure,figcaption,form,button,dialog,svg,video,audio,canvas,[hidden],[aria-hidden=true],[role=navigation],[role=dialog],.pullquote,.pull-quote,.related,.related-articles,.article-related,.newsletter,.byline,.slot,.caption,.ad,.sidebar,.comments,#comments,.comment,.comments-section,[class*="newsletter"],[class*="social-share"],[class*="post__related"],[id*="Comments"],[id*="comment-"],[class*="comment-list"],[class*="comment-body"],[class*="commentText"],[class*="CommentText"]',
    )
    .forEach((e) => e.remove());
  doc.querySelectorAll("br").forEach((e) => e.replaceWith(" "));
  if (site[0] === "Gates Notes") {
    doc
      .querySelectorAll(
        '[id*="comments" i], [class*="comments" i], [class*="comment-" i], [class*="comment_" i], [id*="commentlist" i], [class*="commentitem" i], [class*="reply" i]',
      )
      .forEach((e) => {
        if (!e.querySelector("h1,article")) e.remove();
      });
  }
  let roots = [...doc.querySelectorAll(site[1])];
  if (site[0] === "Gates Notes") {
    const hs = [...doc.querySelectorAll("h1")].filter(
      (h) =>
        clean(h.textContent) &&
        !/website of bill gates|^gates notes$/i.test(clean(h.textContent)),
    );
    if (hs.length > 1) {
      const boundary = hs[1];
      while (boundary.nextSibling) boundary.nextSibling.remove();
      for (
        let p = boundary.parentElement;
        p && p !== doc.body;
        p = p.parentElement
      )
        while (p.nextSibling) p.nextSibling.remove();
      boundary.remove();
    }
    roots = roots.filter((r) => doc.contains(r));
    if (roots.length > 1)
      roots = [
        roots.find((r) => r.querySelectorAll("p").length > 2) || roots[0],
      ];
  }
  let text =
    site[0] === "The Marginalian" && roots.length
      ? marginalianText(roots[0])
      : paragraphs(roots);
  let fallback = false;
  if (text.length < 240) {
    fallback = true;
    const readable = new Readability(doc, {
      serializer: (node) => node,
      maxElemsToParse: 80000,
    }).parse();
    if (readable) {
      text = paragraphs([readable.content]) || clean(readable.textContent);
      author ||= readable.byline;
      title ||= readable.title;
    }
  }
  if (text.length < 200 || !title) return null;
  return {
    title: clean(title),
    author: clean(author).slice(0, 180),
    source: site[0],
    url: url.href,
    text,
    fallback,
  };
}
