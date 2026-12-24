import { publisherMark } from "./marks.js";
import {
  getArticle,
  cleanUrl,
  publishers,
  scan,
  chooseSeven,
  tier,
} from "./discover.js";
import { exportPDF } from "./pdf.js";
import { analyze, matches, boundary } from "./metrics.js";
const $ = (id) => document.getElementById(id);
const ext = location.protocol === "chrome-extension:";
const store = ext
  ? chrome.storage.local
  : {
      async get() {
        const result = {};
        for (const k of Object.keys(localStorage))
          if (k.startsWith("readmark:"))
            result[k.slice(9)] = JSON.parse(localStorage.getItem(k));
        return result;
      },
      async set(values) {
        for (const [k, v] of Object.entries(values))
          localStorage.setItem("readmark:" + k, JSON.stringify(v));
      },
      async remove(k) {
        localStorage.removeItem("readmark:" + k);
      },
    };
const presets = {
  words: "any",
  grade: "any",
  wordsLimit: 900,
  gradeLimit: 9,
  sort: "new",
  flex: true,
};
let filters = { ...presets },
  library = [],
  selected,
  editing,
  timer,
  liveTimer,
  highlight,
  available = true;
const fmt = (n) => n.toLocaleString("en-US");
const el = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const urlOf = (value) => {
  try {
    const u = new URL(value);
    return ["https:", "http:"].includes(u.protocol) ? u : null;
  } catch {
    return null;
  }
};
function notice(msg) {
  $("alert").textContent = msg;
  $("alert").hidden = !msg;
}
function toast(msg) {
  clearTimeout(timer);
  $("toast").textContent = msg;
  $("toast").hidden = false;
  timer = setTimeout(() => ($("toast").hidden = true), 3000);
}
function score(item) {
  if (!item.metrics) item.metrics = analyze(item.text);
  return item.metrics;
}
function sync() {
  for (const key of Object.keys(presets))
    $(key)[key === "flex" ? "checked" : "value"] = filters[key];
}
function update() {
  for (const k of Object.keys(presets)) {
    const field = $(k);
    if (field.type === "number") {
      if (field.value && field.checkValidity())
        filters[k] = field.valueAsNumber;
    } else filters[k] = field.type === "checkbox" ? field.checked : field.value;
  }
  store
    .set({ preferences: filters })
    .catch(() => notice("Filter preferences could not be saved."));
  render();
  rerank();
}
function reset() {
  filters = { ...presets };
  sync();
  update();
}
function apply(mode) {
  $("words").value = $("grade").value = mode;
  update();
}
function render(force) {
  const search = $("search").value.trim().toLowerCase();
  let hits = library.filter(
    (a) =>
      matches(score(a), filters) &&
      [a.title, a.source, a.author, a.text]
        .join(" ")
        .toLowerCase()
        .includes(search),
  );
  const limits = [];
  if (filters.words !== "any")
    limits.push(
      (filters.words === "low" ? "Up to " : "Over ") +
        fmt(boundary("words", filters)) +
        " words",
    );
  if (filters.grade !== "any") {
    const g = boundary("grade", filters);
    limits.push(
      g < 0
        ? "All grades"
        : "Grade " + (filters.grade === "low" ? "≤ " : "> ") + fmt(g),
    );
  }
  $("range").textContent =
    limits.join(" · ") ||
    (filters.flex
      ? "15% leeway on length and one grade on difficulty."
      : "Exact cutoffs when filters are active.");
  const sorts = {
    new: (a, b) => b.saved - a.saved,
    words: (a, b) => score(a).words - score(b).words,
    grade: (a, b) => score(a).grade - score(b).grade,
    long: (a, b) => score(b).words - score(a).words,
    tough: (a, b) => score(b).grade - score(a).grade,
  };
  hits.sort(sorts[filters.sort]);
  const chosen =
    library.find((a) => a.id === force) ||
    library.find((a) => a.id === selected?.id) ||
    hits[0];
  const outside = chosen && !matches(score(chosen), filters);
  $("excluded").hidden = !outside;
  $("excluded").textContent = outside
    ? "This article falls outside your filters. You can still read or download it."
    : "";
  if (!chosen) desk = true;
  $("desk").hidden = !desk;
  $("choose").hidden = desk;
  $("count").textContent = library.length;
  const neutral = filters.words === "any" && filters.grade === "any";
  for (const [id, mode] of [
    ["any", "any"],
    ["brief", "low"],
    ["longer", "high"],
  ]) {
    $(id).setAttribute(
      "aria-pressed",
      String(filters.words === mode && filters.grade === mode),
    );
  }
  $("filterSummary").hidden = neutral;
  $("filterSummary").textContent =
    limits.join("  ·  ") + (filters.flex ? "  ·  Includes close matches" : "");
  $("custom").classList.toggle(
    "active",
    !neutral && filters.words !== filters.grade,
  );
  $("custom").title = $("range").textContent;
  $("library").querySelector(".sort").hidden = !library.length;
  $("savedfilters").hidden = !library.length;
  $("listclear").hidden = neutral;
  $("listfilter").textContent = neutral ? "Filters" : limits.join(" · ");
  $("alternative").hidden = library.length > 0;
  $("matching").textContent =
    hits.length + " saved " + (hits.length === 1 ? "match" : "matches");
  for (const [button, value] of [
    ["easy", "low"],
    ["hard", "high"],
  ])
    $(button).setAttribute(
      "aria-pressed",
      String(filters.words === value && filters.grade === value),
    );
  $("list").replaceChildren();
  if (!hits.length)
    $("list").append(
      el(
        "p",
        library.length
          ? "No matches. Try clearing your search or filters."
          : "Your list is empty. Create a PDF or add text to save your first article.",
      ),
    );
  for (const item of hits) {
    const b = el("button", ""),
      m = score(item);
    b.className = "story";
    b.setAttribute("aria-current", String(item === chosen));
    b.append(
      el("small", item.source),
      el("strong", item.title),
      el("small", fmt(m.words) + " words  ·  Grade " + m.grade.toFixed(1)),
    );
    if (matches(m, filters) && !matches(m, { ...filters, flex: false }))
      b.append(el("span", "Close match"));
    b.onclick = () => {
      $("library").close();
      desk = false;
      render(item.id);
      $("reader").scrollIntoView({ block: "start" });
    };
    $("list").append(b);
  }
  $("reader").hidden = desk || !chosen;
  if (desk) {
    document.title = "Ugar’s Chance · Choose a story";
    return;
  }
  document.title = chosen.title + " · Ugar’s Chance";
  if (chosen !== selected) {
    selected = chosen;
    if (chosen) read(chosen);
  }
}
function read(a) {
  const m = score(a);
  $("source").replaceChildren();
  if (urlOf(a.url)) {
    const link = el("a", a.source + " ↗");
    link.href = a.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    $("source").append(link);
  } else $("source").textContent = a.source;
  $("title").textContent = a.title;
  $("byline").textContent = a.author || "";
  $("length").textContent = fmt(m.words);
  $("time").textContent = m.minutes + " min";
  $("level").textContent = m.grade.toFixed(1);
  $("avg").textContent = m.avg;
  $("warning").hidden = !(a.fallback || m.words < 100);
  $("warning").textContent = [
    a.fallback
      ? "Automatic extraction used the general reader. Check the beginning and end, then use Edit to trim extra text."
      : "",
    m.words < 100 ? "Under 100 words. The grade may be unreliable." : "",
  ].join(" ");
  $("terms").replaceChildren();
  $("vocab").open = false;
  $("vocab").hidden = !m.study.length;
  highlight = "";
  for (const word of m.study) {
    const b = el("button", word);
    b.setAttribute("aria-pressed", "false");
    b.onclick = () => {
      highlight = highlight === word ? "" : word;
      for (const t of $("terms").children)
        t.setAttribute("aria-pressed", String(t.textContent === highlight));
      drawBody(a.text);
    };
    $("terms").append(b);
  }
  drawBody(a.text);
}
function drawBody(text) {
  $("body").replaceChildren();
  for (const line of text.split(/\n\s*\n/)) {
    const p = el("p", "");
    if (highlight) {
      const parts = line.split(new RegExp("\\b(" + highlight + ")\\b", "ig"));
      parts.forEach((s, i) => p.append(i % 2 ? el("mark", s) : s));
    } else p.textContent = line;
    $("body").append(p);
  }
}
function preview() {
  const text = $("content").value.trim();
  const m = analyze(text);
  $("live").textContent = m.words
    ? fmt(m.words) + " words · Grade " + m.grade.toFixed(1)
    : "";
}
function openEditor(item) {
  editing = item;
  $("formtitle").textContent = item ? "Edit article" : "Add text";
  $("headline").value = item?.title || "";
  $("url").value = item?.url || "";
  $("content").value = item?.text || "";
  $("content").setCustomValidity("");
  $("save").textContent = item ? "Save changes" : "Save article";
  $("editor").showModal();
  $("content").focus();
  preview();
}
async function save(item, stay = false) {
  const { metrics, ...raw } = item;
  let stored = available;
  try {
    await store.set({ [item.id]: raw });
  } catch {
    stored = false;
  }
  library = [item, ...library.filter((a) => a.id !== item.id)];
  desk = stay;
  render(item.id);
  notice(
    stored
      ? ""
      : "Storage is unavailable or full. This change is only in the current tab. Download a copy before leaving.",
  );
  if (!stay) $("reader").scrollIntoView({ block: "start" });
}
$("entry").onsubmit = async (e) => {
  e.preventDefault();
  const text = $("content").value.replace(/\r\n?/g, "\n").trim();
  if (!text || /^https?:\/\/\S+$/i.test(text)) {
    $("content").setCustomValidity(
      "Paste the article text here, not just a link.",
    );
    $("content").reportValidity();
    return;
  }
  const url = urlOf($("url").value.trim());
  const source = url?.hostname.replace(/^www\./, "") || "Pasted text";
  const same = editing && (editing.url || "") === (url?.href || "");
  const item = {
    id: editing?.id || "story:" + crypto.randomUUID(),
    saved: editing?.saved || Date.now(),
    text,
    url: url?.href || "",
    source: same ? editing.source : source,
    author: same ? editing.author : "",
    title:
      $("headline").value.trim() ||
      text.split(/\s+/).slice(0, 9).join(" ").slice(0, 120),
  };
  $("editor").close();
  await save(item);
};
$("content").oninput = () => {
  clearTimeout(liveTimer);
  $("content").setCustomValidity("");
  liveTimer = setTimeout(preview, 250);
};
$("import").onclick = () => $("file").click();
$("file").onchange = async () => {
  const file = $("file").files[0];
  if (!file) return;
  $("file").value = "";
  if (file.size > 750000) {
    alert("Choose a text file smaller than 750 KB.");
    return;
  }
  const data = await file.text();
  $("content").value = data;
  $("content").setCustomValidity("");
  if (!$("headline").value)
    $("headline").value = file.name.replace(/\.txt$/i, "");
  preview();
};
$("sample").onclick = () => {
  $("library").close();
  return save({
    id: "story:sample",
    source: "Ugar’s Chance sample",
    saved: Date.now(),
    title: "The library that lends out seeds",
    text: `At the back of a small town library, a wooden box sits between two shelves. Each drawer has a label. One says beans. Another says peas. The box used to hold cards that helped people find books. Now it holds seeds.

In March, readers can take home a packet for free. They write their name on a sheet and pick a spot to plant. A sunny windowsill will do for herbs. A few people share a garden near the school.

In autumn, the library holds a seed swap. People bring back dry seeds in paper bags. They tell each other which plants grew well and which ones the birds ate. This year, a girl brought in a tomato as big as her hand. She had grown it in an old paint bucket on the front steps.`,
  });
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(selected.text);
    toast("Article text copied");
  } catch {
    const range = document.createRange();
    range.selectNodeContents($("body"));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    toast("Text selected. Press ⌘C or Ctrl+C to copy.");
  }
};
$("download").onclick = () => {
  const a = selected;
  const file = new Blob(
    [[a.title, a.author, a.url, a.text].filter(Boolean).join("\n\n") + "\n"],
    { type: "text/plain;charset=utf-8" },
  );
  download(a, file, ".txt");
};
$("pdf").onclick = async () => {
  const item = selected;
  $("pdf").disabled = true;
  $("pdf").textContent = "Preparing…";
  try {
    await exportPDF(item, (file) => download(item, file, ".pdf"));
  } catch {
    toast("Use Print and choose Save as PDF.");
    window.print();
  } finally {
    $("pdf").disabled = false;
    $("pdf").textContent = "Download PDF";
  }
};
function download(a, file, suffix) {
  const link = el("a", "");
  link.href = URL.createObjectURL(file);
  link.download =
    (a.title
      .replace(/[\\/:*?"<>|\x00-\x1F]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 105) || "Article") + suffix;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
$("edit").onclick = () => openEditor(selected);
$("remove").onclick = () => {
  $("delname").textContent = selected.title;
  $("confirm").showModal();
};
$("delete").onclick = async () => {
  $("confirm").close();
  const id = selected.id;
  try {
    await store.remove(id);
  } catch {
    notice("Unable to delete from browser storage.");
    return;
  }
  library = library.filter((a) => a.id !== id);
  render();
  toast("Article deleted");
};
$("help").onclick = () => $("guide").showModal();
$("add").onclick = () => openEditor(null);
document
  .querySelectorAll(".close")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("easy").onclick = () => apply("low");
$("hard").onclick = () => apply("high");
$("reset").onclick = reset;
$("search").oninput = () => render();
for (const k of Object.keys(presets)) {
  $(k).onchange = () => {
    update();
    sync();
  };
  if (k.endsWith("Limit")) $(k).oninput = update;
}
async function start() {
  $("how").textContent =
    "Choose See 7 recommendations to check the publishers. Another 7 uses unseen stories from this set of sources. Changing the filters starts a new set. Choose PDF ↓ to download directly or Original ↗ to visit the publisher. Or paste a direct article link under Choose a story and select Create PDF. For live requests, run Start Ugar's Chance.command or use the Chrome extension. Some sites require opening the article in Chrome and clicking Ugar’s Chance.";
  let data = {};
  try {
    data = await store.get(null);
  } catch {
    available = false;
    notice(
      "Local storage is unavailable. Download your text before closing this tab.",
    );
  }
  library = Object.entries(data)
    .filter(([k]) => k.startsWith("story:"))
    .map(([, v]) => v);
  filters = { ...presets, ...data.preferences };
  sync();
  let hash = "";
  try {
    hash = decodeURIComponent(location.hash.slice(1));
  } catch {}
  if (hash === "noarticle")
    notice(
      "No article found. Open an individual article and wait for it to load, or choose Add text and paste the body.",
    );
  if (hash === "full")
    notice(
      "Could not save the article. Check your browser storage, or use Add text to paste and download it.",
    );
  desk = !hash.startsWith("story:");
  render(hash);
  // Keep open readers current when another tab adds or removes an article.
  const refresh = async () => {
    if (document.querySelector("dialog[open]")) return;
    try {
      const updated = await store.get(null);
      library = Object.entries(updated)
        .filter(([k]) => k.startsWith("story:"))
        .map(([, v]) => v);
      render(selected?.id);
    } catch {}
  };
  if (ext)
    chrome.storage.onChanged.addListener((changes, area) => {
      if (
        area === "local" &&
        Object.keys(changes).some((k) => k.startsWith("story:"))
      )
        refresh();
    });
  else
    window.addEventListener("storage", (e) => {
      if (e.key?.startsWith("readmark:story:")) refresh();
    });
}

let desk = true,
  pool = [],
  rounds = [],
  round = -1,
  scanning = false,
  busy = false;
const previousMetrics = new Map();
function showDesk() {
  desk = true;
  render();
  window.scrollTo({ top: 0, behavior: "instant" });
}
function feedback(msg, url) {
  $("linkmessage").hidden = !msg;
  $("linkmessage").textContent = msg;
  if (url) {
    const a = el("a", "Open the original ↗");
    a.href = url;
    a.target = "_blank";
    a.rel = "noreferrer";
    $("linkmessage").append(" ", a);
  }
}
async function loadLink(input, convert) {
  if (busy) return;
  busy = true;
  $("convert").disabled = true;
  const raw = input.trim();
  let url;
  feedback("Retrieving the selected article…");
  try {
    url = cleanUrl(raw);
    const existing = library.find((a) => a.url === url);
    const item = existing || (await getArticle(url));
    const a = existing || {
      ...item,
      id: "story:" + item.url,
      saved: Date.now(),
    };
    const same = library.find((x) => x.id === a.id);
    const use = same || a;
    feedback("");
    previousMetrics.set(url, score(use));
    for (const c of pool)
      if (c.url === url) {
        c.metrics = score(use);
        c.method = "Read in library";
        c.read = true;
      }
    const quick = convert === "quick";
    if (!same) await save(use, quick);
    else if (!quick) {
      desk = false;
      render(use.id);
      $("reader").scrollIntoView({ block: "start" });
    }
    if (quick) {
      await exportPDF(
        use,
        (file) => {
          download(use, file, ".pdf");
          toast("PDF ready");
        },
        () => {
          desk = false;
          render(use.id);
          window.print();
          desk = true;
          render();
        },
      );
    } else if (convert) await $("pdf").onclick();
    if (round >= 0) displayPicks();
    if (!quick) $("link").value = "";
  } catch (e) {
    const gates = url && new URL(url).hostname.endsWith("gatesnotes.com");
    let msg = url
      ? e.message
      : "Use an article link from Aeon, The Conversation, Quanta Magazine, The Marginalian or Gates Notes.";
    if (gates && !msg.includes("Start Ugar’s Chance"))
      msg =
        "Gates Notes did not return readable text. Open it in Chrome and click the Ugar’s Chance extension when the story loads.";
    feedback(msg, url);
    $("linkmessage").scrollIntoView({ block: "nearest" });
  } finally {
    busy = false;
    $("convert").disabled = false;
  }
}
function rerank() {
  if (!pool.length || scanning) return;
  rounds = [];
  round = -1;
  nextRound();
}
function nextRound() {
  if (round + 1 < rounds.length) {
    round++;
    displayPicks();
    return;
  }
  const seen = new Set(rounds.flat().map((a) => a.url));
  const picks = chooseSeven(pool, filters, seen);
  if (picks.length || !rounds.length) {
    rounds.push(picks);
    round++;
  }
  displayPicks();
}
function displayPicks() {
  const items = rounds[round] || [];
  const seen = new Set(rounds.flat().map((a) => a.url));
  const ahead = rounds[round + 1] || chooseSeven(pool, filters, seen);
  const label = ahead.length
    ? "Another " + ahead.length + " →"
    : "No more stories";
  $("suggest").textContent = ahead.length ? label : "Start over";
  $("suggest").disabled = false;
  $("suggest").onclick = () => {
    if (ahead.length) nextRound();
    else rerank();
    $("discover").scrollIntoView({ block: "start" });
  };
  $("more").textContent = label;
  $("more").hidden = !ahead.length;
  $("back").hidden = round <= 0;
  $("prompt").textContent = "Your recommendations";
  $("progress").textContent =
    "Set " +
    (round + 1) +
    " · " +
    items.length +
    " of " +
    pool.length +
    " stories";
  const extra = items.filter((i) => tier(i, filters) >= 2);
  $("subprompt").textContent = extra.length
    ? extra.length +
      (extra.length === 1
        ? " alternative outside your filters."
        : " alternatives outside your filters.")
    : "Selected for length, reading level and variety.";
  $("cards").replaceChildren();
  if (!items.length)
    $("cards").append(
      el(
        "p",
        "No stories fit these settings. Turn on close matches or reset the filters.",
      ),
    );
  for (const [i, a] of items.entries()) {
    const card = el("div", "");
    card.className = "pick";
    const pos = el("span", String(i + 1).padStart(2, "0"));
    pos.className = "position";
    const copy = el("div", "");
    card.dataset.source = String(
      publishers.findIndex((p) => p.name === a.source),
    );
    const line = [a.source, a.category, a.snapshot ? "Archived listing" : ""]
      .filter(Boolean)
      .join("  ·  ");
    const heading = el("h3", ""),
      link = el("a", a.title);
    link.href = a.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    heading.append(link);
    const m = a.metrics;
    const sub = el(
      "p",
      m
        ? "≈ " +
            fmt(m.words) +
            " words  ·  Grade " +
            m.grade.toFixed(1) +
            "  ·  " +
            m.minutes +
            " min"
        : "Length and grade available after opening",
    );
    sub.title = a.method || "Listing only";
    const grade = tier(a, filters);
    if (grade === 1 || grade === 2)
      sub.append(
        el("em", grade === 1 ? "  ·  Close match" : "  ·  Outside filters"),
      );
    copy.append(el("small", line), heading, sub);
    const original = el("a", "Original ↗");
    original.className = "original";
    original.href = a.url;
    original.target = "_blank";
    original.rel = "noopener noreferrer";
    original.setAttribute("aria-label", "Original · " + a.title);
    const actions = el("div", "");
    actions.className = "pick-actions";
    const pdf = el("button", "PDF ↓");
    pdf.className = "primary direct-pdf";
    pdf.setAttribute("aria-label", "Download PDF · " + a.title);
    pdf.onclick = async () => {
      if (busy) {
        toast("An article is already loading.");
        return;
      }
      pdf.disabled = true;
      pdf.textContent = "…";
      try {
        await loadLink(a.url, "quick");
      } finally {
        pdf.disabled = false;
        pdf.textContent = "PDF ↓";
      }
    };
    actions.append(original);
    actions.append(pdf);
    card.append(pos, copy, actions);
    $("cards").append(card);
  }
}
async function recommend() {
  if (scanning) return;
  scanning = true;
  $("suggest").disabled = true;
  $("suggest").textContent = "Finding stories…";
  $("picks").hidden = false;

  $("cards").replaceChildren();
  $("bottomnav").hidden = $("back").hidden = $("newscan").hidden = true;
  $("progress").textContent = "Checking four publishers…";
  $("reports").replaceChildren();
  $("prompt").textContent = "Looking for stories";
  $("subprompt").textContent = "Reading publisher feeds and listings…";
  const lists = await Promise.all(
    publishers.map(async (p) => ({ p, ...(await scan(p)) })),
  );
  const entries = new Map();
  for (const { p, status, entries: items } of lists) {
    $("reports").append(el("div", p.name + " · " + status));
    for (const item of items) {
      if (entries.has(item.url)) continue;
      const local = library.find((a) => a.url === item.url);
      item.metrics = local
        ? score(local)
        : previousMetrics.get(item.url) || item.metrics;
      item.read = !!local;
      item.seed = Math.random();
      entries.set(item.url, item);
    }
  }
  pool = [...entries.values()];
  $("newscan").hidden = $("bottomnav").hidden = false;
  scanning = false;
  if (lists.every((s) => s.archived))
    feedback(
      ext
        ? "Showing archived listings. Check your network and reload the extension."
        : "Using archived listings. Open Start Ugar's Chance.command to enable live recommendations and link downloads.",
    );
  else feedback("");
  if (!pool.length) {
    $("suggest").textContent = "Retry";
    $("suggest").disabled = false;
    $("progress").textContent = "No sources available.";
    return;
  }
  rerank();
  if (
    !document.querySelector("dialog[open]") &&
    desk &&
    $("discover").getBoundingClientRect().top > 0
  )
    $("discover").scrollIntoView({ block: "start" });
}
$("linkform").onsubmit = (e) => {
  e.preventDefault();
  loadLink($("link").value, true);
};
$("home").onclick = $("choose").onclick = showDesk;
$("saved").onclick = () => $("library").showModal();
$("listfilter").onclick = $("custom").onclick = () => $("options").showModal();
$("listclear").onclick = () => apply("any");
$("any").onclick = () => apply("any");
$("brief").onclick = () => apply("low");
$("longer").onclick = () => apply("high");
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (
      e.clientX < box.left ||
      e.clientX > box.right ||
      e.clientY < box.top ||
      e.clientY > box.bottom
    )
      dialog.close();
  });
}
const sourceNav = document.querySelector("nav.sources");
for (const publisher of publishers) {
  const link = el("a", "");
  const topics = {
    Aeon: "Philosophy & culture",
    "The Conversation": "News & research",
    "Quanta Magazine": "Science & mathematics",
    "The Marginalian": "Books & ideas",
  };
  link.append(
    publisherMark(publisher.name),
    el("strong", publisher.name),
    el("span", topics[publisher.name]),
  );
  link.setAttribute("aria-label", publisher.name + " (opens in a new tab)");
  link.href = publisher.home;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  sourceNav.append(link);
}
$("suggest").onclick = $("newscan").onclick = recommend;
$("more").onclick = () => {
  nextRound();
  $("discover").scrollIntoView({ block: "start" });
};
$("back").onclick = () => {
  if (round > 0) {
    round--;
    displayPicks();
  }
};
$("restart").onclick = () => {
  rerank();
  $("discover").scrollIntoView({ block: "start" });
};

start();
