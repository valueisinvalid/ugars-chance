import { pathData } from "./annotations.js";

// Grow the separating space, never the word under the pen. The browser
// discards that space at a line break, so wrapped lines stay flush left.
function spaceAfter(word) {
  if (!word?.classList?.contains("token")) return;
  let gap = word.nextSibling;
  if (!gap || !/[ \t]/.test(gap.textContent) || gap.textContent.includes("\n"))
    return;
  const next = gap.nextSibling;
  if (!next?.classList?.contains("token")) return;
  let right = -Infinity;
  for (const svg of word.querySelectorAll(".originalInk, .writing")) {
    const box = svg.getBBox();
    right = Math.max(right, box.x + box.width);
  }
  const left = next.querySelector(".originalInk")?.getBBox().x ?? 0;
  const extra = Math.max(
    0,
    Math.ceil(right - word.offsetWidth - Math.min(0, left) + 2),
  );
  if (gap.nodeType === Node.TEXT_NODE) {
    if (!extra) return;
    const span = document.createElement("span");
    gap.replaceWith(span);
    span.className = "inkGap";
    span.append(gap);
    gap = span;
  }
  if (!extra) gap.replaceWith(gap.firstChild);
  else gap.style.setProperty("--extra", extra + "px");
}

export function spaceInk(word) {
  if (!word.closest(".freehand")) return;
  spaceAfter(word.previousSibling?.previousSibling);
  spaceAfter(word);
}

// The large writing pad and recognition service expect a 480 × 144 grid.
export function fitInk(lines) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const line of lines)
    for (const [x, y] of line) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  const scale = Math.min(4, 456 / (right - left), 120 / (bottom - top));
  return lines.map((line) =>
    line.map(([x, y]) => [
      Math.round(12 + (x - left) * scale),
      Math.round(12 + (y - top) * scale),
    ]),
  );
}

export function directInk(body, undo, { save, commit, restore }) {
  const ns = "http://www.w3.org/2000/svg";
  const overlay = document.createElementNS(ns, "svg");
  overlay.classList.add("ink", "writing");
  overlay.setAttribute("aria-hidden", "true");
  let group,
    stroke,
    timer,
    frame,
    stopTouch = 0;
  const history = [];
  function target(e) {
    const token = e.target.closest(".token");
    if (token) return token;
    const p = e.target.closest("p");
    if (!p) return;
    // Spaces and punctuation can be the first point of a handwritten word.
    let nearest,
      distance = Infinity;
    for (const node of p.querySelectorAll(".token")) {
      const box = node.getBoundingClientRect();
      if (e.clientY < box.top || e.clientY > box.bottom) continue;
      const d = Math.max(box.left - e.clientX, e.clientX - box.right, 0);
      if (d < distance) {
        distance = d;
        nearest = node;
      }
    }
    return nearest;
  }
  function finish() {
    clearTimeout(timer);
    if (!group) return;
    if (stroke) end();
    clearTimeout(timer);
    const { token, note } = group;
    group = null;
    token.classList.remove("writingHere");
    overlay.remove();
    overlay.replaceChildren();
    if (note) commit(note);
  }
  function reset() {
    finish();
    history.length = 0;
    undo.disabled = true;
  }
  function draw() {
    frame = null;
    stroke.path.setAttribute("d", pathData(stroke.points));
    spaceAfter(group.token);
  }
  function point(e) {
    // Whole CSS pixels produce stair steps when writing while zoomed in.
    const x =
        Math.round(((e.clientX - stroke.rect.left) * 64) / stroke.scale) / 64,
      y = Math.round(((e.clientY - stroke.rect.top) * 64) / stroke.scale) / 64;
    if (
      stroke.points.length === 1 &&
      Math.hypot(x - stroke.points[0][0], y - stroke.points[0][1]) > 180
    )
      return;
    const prev = stroke.points.at(-1);
    if (!prev || prev[0] !== x || prev[1] !== y) stroke.points.push([x, y]);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function start(e) {
    if (
      !body.classList.contains("freehand") ||
      !e.isPrimary ||
      stroke ||
      e.button !== 0
    )
      return;
    if (e.pointerType === "touch") return;
    if (e.pointerType === "pen") stopTouch = Date.now() + 500;
    const node = target(e);
    if (!node) return;
    e.preventDefault();
    body.setPointerCapture(e.pointerId);
    const box = body.getBoundingClientRect();
    const scale = box.width / body.offsetWidth;
    const x = (e.clientX - box.left) / scale,
      y = (e.clientY - box.top) / scale;
    if (
      group &&
      ((node !== group.token &&
        e.target.closest(".token") &&
        (x > group.right + 6 || x < group.left - 6)) ||
        Math.abs(y - group.y) > 47 ||
        x < group.left - 22 ||
        x > group.right + 40)
    )
      finish();
    clearTimeout(timer);
    if (!group) {
      group = { token: node, lines: [], left: x, right: x, y };
      node.classList.add("writingHere");
      // Keep the same coordinate system for live and saved strokes.
      node.append(overlay);
    }
    const path = document.createElementNS(ns, "path");
    overlay.append(path);
    stroke = {
      id: e.pointerId,
      started: e.timeStamp,
      scale,
      points: [],
      path,
      rect: group.token.getBoundingClientRect(),
    };
    point(e);
  }
  function move(e) {
    if (stroke?.id !== e.pointerId) return;
    const points = e.getCoalescedEvents?.();
    // Some browser shells batch hover positions from before the tip landed.
    for (const sample of points || []) {
      if (
        sample.timeStamp >= stroke.started &&
        sample.buttons === 1 &&
        Math.hypot(sample.clientX - e.clientX, sample.clientY - e.clientY) < 120
      )
        point(sample);
    }
    if (e.buttons === 1) point(e);
  }
  function end(e) {
    if (!stroke || (e && stroke.id !== e.pointerId)) return;
    if (e?.pointerType === "pen") stopTouch = Date.now() + 500;
    if (e?.type === "pointerup") point(e);
    cancelAnimationFrame(frame);
    draw();
    const { points } = stroke;
    stroke = null;
    group.lines.push(points);
    const origin =
      (group.token.getBoundingClientRect().left -
        body.getBoundingClientRect().left) /
      (body.getBoundingClientRect().width / body.offsetWidth);
    for (const [x] of points) {
      group.left = Math.min(group.left, origin + x);
      group.right = Math.max(group.right, origin + x);
    }
    const result = save(group.token, points);
    group.note = result.note;
    history.push({ ...result, group });
    if (history.length > 40) history.shift();
    undo.disabled = false;
    timer = setTimeout(finish, 1150);
  }
  undo.onclick = () => {
    const previous = history.pop();
    if (!previous) return;
    if (group === previous.group) {
      group.lines.pop();
      overlay.lastChild.remove();
      group.note = group.lines.length ? previous.before : null;
      if (!group.lines.length) finish();
    }
    restore(previous);
    if (group) spaceAfter(group.token);
    undo.disabled = !history.length;
  };
  body.addEventListener("pointerdown", start);
  body.addEventListener("pointermove", move);
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    body.addEventListener(event, end);
  body.addEventListener(
    "click",
    (event) => {
      if (!body.classList.contains("freehand") || !event.detail) return;
      event.stopImmediatePropagation();
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (
        group &&
        !body.contains(e.target) &&
        !undo.contains(e.target) &&
        !e.target.closest("#zoomControls")
      )
        finish();
    },
    true,
  );
  return {
    finish,
    reset,
    get drawing() {
      return !!stroke;
    },
    get canTap() {
      return !stroke && Date.now() > stopTouch;
    },
    get busy() {
      return !!group;
    },
  };
}
