import { readerZoom } from "./zoom.js";
import { directInk, fitInk, spaceInk } from "./direct.js";
import { tokens, context, relocate, sentenceAt } from "./annotations.js";
import { handwriting, penPad, preview } from "./ink.js";

const $ = (id) => document.getElementById(id);
const body = $("body"),
  editor = $("annotation"),
  input = $("meaning");
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function normalized(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ı", "i");
}

export function createStudy({
  store,
  library,
  open,
  notice,
  toast,
  recognize,
}) {
  const notes = new Map(),
    progress = new Map();
  let article,
    active,
    focusWord,
    pen = false,
    last,
    scrollTimer,
    frame;
  let words = [],
    byOffset = new Map();
  const currentNotes = (id) =>
    [...notes.values()].filter((n) => n.article === id);
  const pad = penPad($("paper"), $("undo"), $("clearInk"), (strokes) => {
    active.strokes = strokes;
    delete active.ink;
    if (active.recognized) input.value = "";
    delete active.recognized;
    persist();
  });

  function noteFor(node) {
    const offset = Number(node.dataset.offset),
      word = node.firstChild.data;
    const existing = currentNotes(article.id).find((n) => n.offset === offset);
    return (
      existing || {
        id: "note:" + crypto.randomUUID(),
        article: article.id,
        offset,
        word,
        excerpt: context(article.text, offset, word),
        meaning: "",
        strokes: [],
      }
    );
  }
  function storeInk(note) {
    const empty = !note.strokes.length && !note.meaning;
    if (empty) notes.delete(note.id);
    else notes.set(note.id, note);
    const result = empty
      ? store.remove(note.id)
      : store.set({ [note.id]: note });
    result.catch(() =>
      notice("Could not save ink. Back up the library before leaving."),
    );
    if (article) count();
  }
  async function transcribe(note) {
    if (!recognize || !note.strokes.length || note.meaning) return;
    try {
      const text = await recognize(note.strokes);
      if (!text || notes.get(note.id) !== note || active?.id === note.id)
        return;
      const updated = {
        ...note,
        meaning: text,
        recognized: true,
        updated: Date.now(),
      };
      storeInk(updated);
      if (article?.id === note.article) decorate(updated);
    } catch {
      toast("Could not read the handwriting. Ink saved.");
    }
  }
  const direct = directInk(body, $("inkBack"), {
    save(node, line) {
      const before = noteFor(node);
      const ink = [...(before.ink || []), line];
      const note = {
        ...before,
        ink,
        strokes: fitInk(ink),
        meaning: before.recognized ? "" : before.meaning,
        recognized: false,
        updated: Date.now(),
      };
      storeInk(note);
      savePlace();
      return { before, note };
    },
    commit(note) {
      decorate(note);
      transcribe(note);
    },
    restore({ before, note }) {
      if (
        notes.get(note.id)?.updated !== note.updated &&
        notes.get(note.id)?.strokes !== note.strokes
      )
        return;
      storeInk(before);
      if (!direct.busy) decorate(before);
    },
  });

  const zoom = readerZoom(body, {
    drawing: () => direct.drawing,
    onMove: position,
    onTap(node) {
      if (pen && direct.canTap) select(node, true);
    },
  });

  function load(data, replace = false) {
    if (replace) {
      notes.clear();
      progress.clear();
    }
    for (const [k, v] of Object.entries(data)) {
      if (k.startsWith("note:")) notes.set(k, v);
      if (k.startsWith("place:")) progress.set(k.slice(6), v);
    }
    if (data.lastRead) last = data.lastRead;
  }

  function remote(keys, data) {
    for (const k of keys) {
      const value = data[k];
      if (k === "lastRead") last = value;
      if (k.startsWith("place:")) {
        if (value) progress.set(k.slice(6), value);
        else progress.delete(k.slice(6));
      }
      if (!k.startsWith("note:")) continue;
      const before = notes.get(k);
      notes.delete(k);
      if (before && article?.id === before.article) decorate(before);
      if (value) {
        notes.set(k, value);
        if (article?.id === value.article) decorate(value);
      }
    }
    if (article) count();
    if ($("wordsPanel").open) list();
  }

  let savedY;
  function savePlace() {
    clearTimeout(scrollTimer);
    scrollTimer = null;
    if (!article || $("reader").hidden) return;
    savedY = window.scrollY;
    // Use a word near the top of the viewport so reflow and rotation are safe.
    let low = 0,
      high = words.length - 1;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (words[mid].getBoundingClientRect().bottom < 90) low = mid + 1;
      else high = mid;
    }
    const place = {
      offset:
        active?.offset ?? (low ? Number(words[low].dataset.offset) : null),
      editing: !!active,
      pen,
    };
    progress.set(article.id, place);
    last = article.id;
    store
      .set({ ["place:" + last]: place, lastRead: last })
      .catch(() => notice("Could not save your reading position."));
  }

  function restore() {
    const place = progress.get(article.id);
    const word = byOffset.get(place?.offset);
    mode(place?.pen ?? pen);
    if (word) {
      word.scrollIntoView({ block: place.editing ? "center" : "start" });
      if (place.editing) select(word, pen, false);
    } else window.scrollTo(0, 0);
    savePlace();
  }

  function leave(save = true) {
    if (!article) return;
    direct.reset();
    if (save && (scrollTimer || active || savedY !== window.scrollY))
      savePlace();
    close();
    article = null;
    clearTimeout(scrollTimer);
  }

  function draw(item) {
    article = item;
    words = [];
    byOffset = new Map();
    const content = document.createDocumentFragment();
    for (const part of item.text.matchAll(/[^\n]+(?:\n(?!\n)[^\n]+)*/g)) {
      const p = element("p", "");
      let cursor = 0;
      for (const match of part[0].matchAll(tokens)) {
        const at = match.index + part.index;
        const node = element("span", match[0]);
        node.className = "token";
        node.dataset.offset = at;
        node.setAttribute("role", "button");
        node.tabIndex = words.length ? -1 : 0;
        p.append(part[0].slice(cursor, match.index), node);
        cursor = match.index + match[0].length;
        words.push(node);
        byOffset.set(at, node);
      }
      p.append(part[0].slice(cursor));
      content.append(p);
    }
    focusWord = words[0];
    body.replaceChildren(content);
    for (const note of currentNotes(item.id)) decorate(note);
    count();
  }

  function decorate(note) {
    const node = byOffset.get(note.offset);
    if (!node || node.firstChild.data !== note.word) return;
    node.querySelector(".gloss")?.remove();
    node.querySelector(".originalInk")?.remove();
    if (!notes.has(note.id)) return spaceInk(node);
    const label = element("span", "");
    label.className = "gloss";
    label.lang = "tr";
    if (note.ink?.length) {
      const original = handwriting(note.ink);
      original.classList.add("originalInk");
      original.removeAttribute("viewBox");
      node.append(original);
      label.classList.add("pinned");
      if (note.meaning && !note.recognized) label.classList.add("manual");
    }
    if (note.strokes.length) label.append(preview(note));
    if (note.meaning) label.append(element("span", note.meaning));
    node.append(label);
    spaceInk(node);
  }
  function count() {
    $("articleNotes").querySelector("b").textContent = currentNotes(
      article.id,
    ).length;
  }
  function mode(value) {
    direct.finish();
    pen = value;
    body.classList.toggle("freehand", pen);
    zoom.layout();
    if (!pen)
      for (const gap of body.querySelectorAll(".inkGap"))
        gap.replaceWith(gap.firstChild);
    else
      for (const svg of body.querySelectorAll(".originalInk"))
        spaceInk(svg.parentElement);
    $("inkBack").hidden = !pen;
    $("typeMode").setAttribute("aria-pressed", String(!pen));
    $("penMode").setAttribute("aria-pressed", String(pen));
    $("switchMode").textContent = pen ? "Type" : "Pen";
    $("pad").hidden = !pen;
    $("noteFooter").querySelector("span").textContent = pen
      ? "Auto-save on"
      : "Shift + Enter · Next word";
    $("studyHint").textContent = pen
      ? "Write above a word. Pinch to zoom or swipe left for more room at the end of a line."
      : "Select a word to add its Turkish meaning. Notes save automatically.";
    input.placeholder = pen
      ? "Türkçe karşılığı (isteğe bağlı)"
      : "Türkçe karşılığı";
  }

  function persist() {
    const note = active;
    note.meaning = input.value.trim();
    note.updated = Date.now();
    const empty = !(note.meaning || note.strokes.length);
    if (empty) notes.delete(note.id);
    else notes.set(note.id, note);
    $("removeNote").hidden = empty;
    $("noteStatus").textContent = "Saving…";
    const task = empty ? store.remove(note.id) : store.set({ [note.id]: note });
    task
      .then(() => {
        if (active === note) $("noteStatus").textContent = "Saved";
      })
      .catch(() => {
        if (active === note) $("noteStatus").textContent = "Save failed";
        notice(
          "Note could not be saved. Browser storage may be full. Keep this tab open.",
        );
      });
    count();
  }

  function position() {
    if (!active) return;
    const box = focusWord.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop || 0;
    const bottom = top + (viewport?.height || innerHeight);
    editor.style.maxHeight = Math.max(100, bottom - top - 12) + "px";
    const width = editor.offsetWidth,
      height = editor.offsetHeight;
    const x = Math.max(
      8,
      Math.min(innerWidth - width - 8, box.left + box.width / 2 - width / 2),
    );
    const y =
      box.bottom + height + 16 <= bottom || box.top - height < top + 12
        ? box.bottom + 10
        : box.top - height - 10;
    editor.style.left = x + "px";
    editor.style.top =
      Math.max(top + 6, Math.min(bottom - height - 6, y)) + "px";
  }
  function aim(node) {
    focusWord.tabIndex = -1;
    focusWord = node;
    node.tabIndex = 0;
  }
  function select(node, usePen, focus = true) {
    close();
    aim(node);
    active = { ...noteFor(node) };
    const existing = notes.has(active.id);
    node.classList.add("active");
    $("term").textContent = active.word;
    $("noteStatus").textContent = existing ? "Saved" : "";
    $("removeNote").hidden = !existing;
    input.value = active.meaning;
    pad.reset(active.strokes);
    mode(usePen);
    editor.hidden = false;
    position();
    if (focus && !pen) {
      input.focus({ preventScroll: true });
      input.select();
    } else node.focus({ preventScroll: true });
    savePlace();
  }
  function close(returnFocus = false) {
    if (!active) return;
    pad.finish();
    decorate(active);
    if (notes.get(active.id) === active) transcribe(active);
    focusWord.classList.remove("active");
    editor.hidden = true;
    active = null;
    if (returnFocus) focusWord.focus({ preventScroll: true });
  }

  $("typeMode").onclick = () => {
    mode(false);
    savePlace();
  };
  $("penMode").onclick = () => {
    mode(true);
    savePlace();
  };
  $("switchMode").onclick = () => {
    mode(!pen);
    position();
    if (!pen) input.focus({ preventScroll: true });
    savePlace();
  };
  $("visibility").onclick = () => {
    const hidden = body.classList.toggle("quiz");
    const button = $("visibility");
    button.title = hidden ? "Show translations" : "Hide translations";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(!hidden));
  };
  input.oninput = () => {
    delete active.recognized;
    persist();
  };
  input.onkeydown = (event) => {
    if (event.key !== "Enter" || !event.shiftKey || event.isComposing) return;
    event.preventDefault();
    const next = words[words.indexOf(focusWord) + 1];
    if (!next) {
      close(true);
      savePlace();
      return;
    }
    select(next, false);
    next.scrollIntoView({ block: "nearest" });
    position();
  };
  editor.onsubmit = (event) => {
    event.preventDefault();
    close(true);
    savePlace();
  };
  $("removeNote").onclick = () => {
    input.value = "";
    active.strokes = [];
    persist();
    close(true);
    savePlace();
  };
  let pointer;
  body.onpointerdown = (e) => {
    pointer = e.pointerType;
  };
  body.onclick = (e) => {
    const node = e.target.closest(".token");
    if (!node || !getSelection().isCollapsed) return;
    select(node, pen || pointer === "pen");
  };
  body.onkeydown = (e) => {
    const node = e.target.closest(".token");
    if (!node) return;
    if (["Enter", " "].includes(e.key)) {
      e.preventDefault();
      select(node, pen);
    } else if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      close();
      const next =
        words[words.indexOf(node) + (e.key === "ArrowLeft" ? -1 : 1)];
      if (next) {
        aim(next);
        next.focus();
      }
    }
  };
  document.addEventListener("pointerdown", (e) => {
    if (
      !active ||
      editor.contains(e.target) ||
      e.target.closest(".token,#zoomControls")
    )
      return;
    close();
    savePlace();
  });
  document.addEventListener("keydown", (e) => {
    if (active && e.key === "Escape") {
      close(true);
      savePlace();
    }
  });
  function scroll() {
    if (!article) return;
    if (active && !frame)
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!active) return;
        const rect = focusWord.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > innerHeight) close();
        else position();
      });
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(savePlace, 250);
  }
  window.addEventListener("scroll", scroll, { passive: true });
  window.addEventListener("resize", scroll);
  window.visualViewport?.addEventListener("resize", position);
  window.visualViewport?.addEventListener("scroll", position);
  function flush() {
    direct.finish();
    pad.finish();
    if (scrollTimer || active || savedY !== window.scrollY) savePlace();
  }
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flush();
  });

  function list() {
    const query = normalized($("wordSearch").value.trim());
    const stories = new Map(library().map((item) => [item.id, item]));
    const rows = document.createDocumentFragment();
    let total = 0;
    for (const note of [...notes.values()].sort(
      (a, b) => b.updated - a.updated,
    )) {
      const item = stories.get(note.article);
      if (
        !item ||
        ($("wordScope").value === "story" && item.id !== article?.id)
      )
        continue;
      // Recompute from the article so older, truncated excerpts are fixed too.
      const sentence = sentenceAt(item.text, note.offset);
      const excerpt = sentence?.text || note.excerpt;
      if (
        !normalized(
          [note.word, note.meaning, item.title, item.source, excerpt].join(" "),
        ).includes(query)
      )
        continue;
      total++;
      const row = element("button", "");
      row.className = "story wordRow";
      const pair = element("strong", note.word);
      if (note.meaning) pair.append(element("span", note.meaning));
      if (note.strokes.length) pair.append(preview(note));
      const line = element("small", "");
      line.className = "sentence";
      if (
        sentence &&
        excerpt.slice(sentence.index, sentence.index + note.word.length) ===
          note.word
      )
        line.append(
          excerpt.slice(0, sentence.index),
          element("mark", note.word),
          excerpt.slice(sentence.index + note.word.length),
        );
      else line.textContent = excerpt;
      row.append(pair, line);
      if (note.offset < 0)
        row.append(element("small", "Original passage edited"));
      row.onclick = () => {
        $("wordsPanel").close();
        open(item);
        const target = byOffset.get(note.offset);
        if (target) {
          close();
          aim(target);
          target.scrollIntoView({ block: "center" });
          target.focus({ preventScroll: true });
          savePlace();
        } else
          toast(
            "This passage was edited. The original excerpt is in My words.",
          );
      };
      const entry = element("div", "");
      entry.className = "wordEntry";
      const external = /^https?:\/\//i.test(item.url || "");
      const link = element(external ? "a" : "button", "Article");
      link.className = "articleLink";
      link.title = item.title + " · " + item.source;
      if (external) {
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      } else link.onclick = row.onclick;
      entry.append(row, link);
      rows.append(entry);
    }
    $("wordCount").textContent = total + (total === 1 ? " note" : " notes");
    if (!total)
      rows.append(
        element(
          "p",
          query
            ? "No matching words."
            : "Select a word in a story and type or draw its meaning. Your notes will appear here.",
        ),
      );
    $("wordList").replaceChildren(rows);
  }
  function showNotes(scope) {
    $("wordSearch").value = "";
    $("wordScope").value = scope;
    $("wordScope").hidden = !article;
    list();
    $("wordsPanel").showModal();
  }
  $("wordSearch").oninput = $("wordScope").onchange = list;
  $("notebook").onclick = () => showNotes("all");
  $("articleNotes").onclick = () => showNotes("story");

  function edited(item, text) {
    const changed = relocate(currentNotes(item.id), item.text, text);
    return Object.fromEntries(changed.map((n) => [n.id, n]));
  }
  async function remove(id) {
    const items = currentNotes(id);
    await Promise.all(
      [...items.map((n) => n.id), "place:" + id].map((k) => store.remove(k)),
    );
    items.forEach((n) => notes.delete(n.id));
    progress.delete(id);
  }
  function highlight(term) {
    for (const node of words)
      node.classList.toggle(
        "match",
        node.firstChild.data.toLowerCase() === term,
      );
  }
  return {
    get busy() {
      return !!active || direct.busy;
    },
    draw,
    remote,
    load,
    leave,
    restore,
    remove,
    edited,
    highlight,
    currentNotes,
    get last() {
      return last;
    },
    place: (id) => progress.get(id),
  };
}
