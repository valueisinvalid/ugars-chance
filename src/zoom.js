// The unscaled text column owns line breaks and ink coordinates. Only its
// outer viewport changes with magnification.
export function readerZoom(body, { drawing, onMove, onTap }) {
  const view = document.getElementById("pageView"),
    sheet = document.getElementById("pageExtent");
  const minus = document.getElementById("zoomOut"),
    plus = document.getElementById("zoomIn"),
    reset = document.getElementById("zoomReset");
  const fingers = new Map();
  let scale = 1,
    gesture,
    drag,
    velocity = 0,
    momentum = 0,
    lastMove = 0,
    blockClick = false;
  const clamp = (n) => Math.max(0.75, Math.min(3, n));
  function layout() {
    const width = view.clientWidth;
    if (!width) return;
    body.style.width = width + "px";
    body.style.transform = "scale(" + scale + ")";
    // A pannable margin gives the last word room without rewrapping the line.
    const room = body.classList.contains("freehand") ? 240 : 0;
    body.style.setProperty("--ink-margin", room + "px");
    sheet.style.width = (width + room) * scale + "px";
    sheet.style.marginLeft = Math.max(0, (width * (1 - scale)) / 2) + "px";
    sheet.style.height = Math.ceil(body.offsetHeight * scale) + "px";
    minus.disabled = scale <= 0.75;
    plus.disabled = scale >= 3;
    reset.textContent = Math.round(scale * 100) + "%";
    view.classList.toggle("enlarged", scale > 1);
  }
  const observer = new ResizeObserver(layout);
  observer.observe(body);
  observer.observe(view);
  function anchor(x, y) {
    const box = body.getBoundingClientRect();
    return { x: (x - box.left) / scale, y: (y - box.top) / scale };
  }
  function place(next, point, x, y) {
    scale = clamp(next);
    layout();
    const box = body.getBoundingClientRect();
    view.scrollLeft += box.left + point.x * scale - x;
    window.scrollBy(0, box.top + point.y * scale - y);
    onMove();
  }
  function buttonZoom(next) {
    if (drawing()) return;
    const box = view.getBoundingClientRect();
    const focused = body
      .querySelector(".active,.writingHere")
      ?.getBoundingClientRect();
    const x = focused
      ? focused.left + focused.width / 2
      : box.left + box.width / 2;
    const y = focused
      ? focused.bottom - 14 * scale
      : Math.min(box.bottom, Math.max(box.top, innerHeight / 2));
    place(next, anchor(x, y), x, y);
  }
  const step = (direction) =>
    buttonZoom((Math.round(scale * 4) + direction) / 4);
  minus.onclick = () => step(-1);
  plus.onclick = () => step(1);
  reset.onclick = () => {
    buttonZoom(1);
    view.scrollLeft = 0;
  };
  view.addEventListener(
    "wheel",
    (e) => {
      if (!(e.ctrlKey || e.metaKey) || drawing()) return;
      e.preventDefault();
      place(
        scale * Math.exp(-e.deltaY * 0.008),
        anchor(e.clientX, e.clientY),
        e.clientX,
        e.clientY,
      );
    },
    { passive: false },
  );
  document.addEventListener("keydown", (e) => {
    if (
      !view.clientWidth ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      document.querySelector("dialog[open]") ||
      e.target.closest("input,select,textarea")
    )
      return;
    if (e.key === "+" || e.key === "=") step(1);
    if (e.key === "-") step(-1);
    if (e.key === "0") reset.click();
  });
  function pair() {
    const [a, b] = fingers.values();
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }
  function coast() {
    if (Math.abs(velocity) < 0.4 || drawing()) return;
    window.scrollBy(0, velocity);
    velocity *= 0.91;
    momentum = requestAnimationFrame(coast);
  }
  view.addEventListener(
    "pointerdown",
    (e) => {
      cancelAnimationFrame(momentum);
      if (!fingers.size) blockClick = false;
      if (
        e.pointerType === "mouse" &&
        (scale > 1 || body.classList.contains("freehand")) &&
        (e.button === 1 ||
          (e.button === 0 && !body.classList.contains("freehand")))
      ) {
        drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
        if (e.button === 1) e.preventDefault();
        return;
      }
      if (e.pointerType !== "touch" || drawing()) return;
      velocity = 0;
      fingers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        token: e.target.closest(".token"),
      });
      if (fingers.size === 2) {
        const { x, y, d } = pair();
        gesture = { anchor: anchor(x, y), scale, d };
        blockClick = true;
      }
    },
    true,
  );
  view.addEventListener(
    "pointermove",
    (e) => {
      if (drawing()) return;
      const mouse = drag?.id === e.pointerId;
      const start = mouse ? drag : fingers.get(e.pointerId);
      if (!start) return;
      const dx = start.x - e.clientX,
        dy = start.y - e.clientY;
      if (!blockClick && Math.hypot(dx, dy) < 5) return;
      blockClick = true;
      if (mouse && !view.hasPointerCapture(e.pointerId))
        view.setPointerCapture(e.pointerId);
      start.x = e.clientX;
      start.y = e.clientY;
      if (gesture && fingers.size >= 2) {
        const { x, y, d } = pair();
        place((gesture.scale * d) / gesture.d, gesture.anchor, x, y);
      } else {
        view.scrollLeft += dx;
        window.scrollBy(0, dy);
        const now = performance.now();
        velocity =
          velocity * 0.5 +
          Math.max(-36, Math.min(36, (dy * 16) / Math.max(8, now - lastMove))) *
            0.5;
        lastMove = now;
      }
    },
    true,
  );
  function end(e) {
    if (drag?.id === e.pointerId) drag = null;
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    fingers.delete(e.pointerId);
    // Some browsers suppress the compatibility click following a pan.
    if (
      e.type === "pointerup" &&
      !blockClick &&
      finger.token &&
      Math.hypot(finger.x - e.clientX, finger.y - e.clientY) < 5
    )
      onTap(finger.token);
    if (fingers.size < 2) gesture = null;
    if (!fingers.size && blockClick && performance.now() - lastMove < 60)
      coast();
  }
  view.addEventListener("pointerup", end, true);
  view.addEventListener("pointercancel", end, true);
  view.addEventListener(
    "click",
    (e) => {
      if (blockClick && e.detail) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  view.addEventListener("scroll", onMove, { passive: true });
  return { layout };
}
