import { matches } from "./metrics.js";
export function tier(item, filters) {
  if (!item.metrics) return 3;
  if (matches(item.metrics, { ...filters, flex: false })) return 0;
  if (matches(item.metrics, filters)) return 1;
  return 2;
}
function distance(item, f) {
  if (!item.metrics) return 5;
  return ["words", "grade"].reduce((sum, k) => {
    if (f[k] === "any") return sum;
    const val = item.metrics[k],
      target = f[k + "Limit"];
    return (
      sum +
      Math.max(0, (f[k] === "low" ? 1 : -1) * (val - target)) /
        (k === "words" ? Math.max(target, 250) : 4)
    );
  }, 0);
}
export function chooseSeven(items, f, seen) {
  const candidates = items.filter(
    (a) =>
      !seen.has(a.url) &&
      (f.flex || tier(a, f) === 0 || (f.words === "any" && f.grade === "any")),
  );
  const result = [],
    sources = {},
    sizes = {};
  const band = (a) =>
    !a.metrics
      ? "unknown"
      : a.metrics.words < 800
        ? "brief"
        : a.metrics.words <= 1500
          ? "middle"
          : "long";
  const cost = (a) =>
    tier(a, f) * 30 +
    Math.min(distance(a, f), 5) * 4 +
    (sources[a.source] || 0) * 2.6 +
    (sizes[band(a)] || 0) * 1.4 +
    (a.snapshot ? 2.5 : 0) +
    (a.read ? 4 : 0) +
    a.seed;
  while (candidates.length && result.length < 7) {
    candidates.sort((a, b) => cost(a) - cost(b));
    const item = candidates.shift();
    sources[item.source] = (sources[item.source] || 0) + 1;
    sizes[band(item)] = (sizes[band(item)] || 0) + 1;
    result.push(item);
  }
  return result;
}
