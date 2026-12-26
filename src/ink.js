import { bounds, pathData } from "./annotations.js";

function path(points) {
  const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
  line.setAttribute("d", pathData(points));
  return line;
}

export function handwriting(strokes) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("ink");
  svg.setAttribute("viewBox", bounds(strokes).join(" "));
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Handwritten translation");
  svg.append(...strokes.map(path));
  return svg;
}

// Use the same path data and pen width as the live overlay. The pad copy
// has rounded coordinates and a different scale for recognition.
export function preview(note) {
  if (!note.ink?.length) return handwriting(note.strokes);
  const svg = handwriting(note.ink);
  svg.classList.add("inkPreview");
  svg.style.width = svg.viewBox.baseVal.width + "px";
  return svg;
}

export function penPad(svg, undo, clear, changed) {
  let strokes = [],
    active,
    frame;
  function update() {
    undo.disabled = clear.disabled = !strokes.length;
    changed(strokes);
  }
  function reset(lines) {
    finish();
    strokes = lines.slice();
    svg.replaceChildren(...strokes.map(path));
    undo.disabled = clear.disabled = !strokes.length;
  }
  function draw() {
    frame = null;
    active.line.setAttribute("d", pathData(active.points));
  }
  function add(event) {
    const { box, points } = active;
    const x = Math.max(
      0,
      Math.min(480, Math.round(((event.clientX - box.left) * 480) / box.width)),
    );
    const y = Math.max(
      0,
      Math.min(144, Math.round(((event.clientY - box.top) * 144) / box.height)),
    );
    const last = points.at(-1);
    if (!last || x !== last[0] || y !== last[1]) points.push([x, y]);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function finish(event) {
    if (!active || (event && active.id !== event.pointerId)) return;
    if (event?.type === "pointerup") add(event);
    cancelAnimationFrame(frame);
    draw();
    strokes.push(active.points);
    active = null;
    update();
  }
  svg.onpointerdown = (e) => {
    if (active || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    active = { id: e.pointerId, box: svg.getBoundingClientRect(), points: [] };
    add(e);
    active.line = path(active.points);
    svg.append(active.line);
  };
  svg.onpointermove = (e) => {
    if (active?.id !== e.pointerId) return;
    const moves = e.getCoalescedEvents?.();
    for (const move of moves?.length ? moves : [e]) add(move);
  };
  svg.onpointerup = svg.onpointercancel = svg.onlostpointercapture = finish;
  undo.onclick = () => {
    reset(strokes.slice(0, -1));
    update();
  };
  clear.onclick = () => {
    reset([]);
    update();
  };
  return { reset, finish };
}
