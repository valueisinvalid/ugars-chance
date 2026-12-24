// Small inline drawings for the four publisher links. All geometry is local.
const star = (x, y, r) =>
  `<path transform="translate(${x} ${y}) scale(${r / 10})" stroke="none" fill="currentColor" d="M0-11 Q1-1 10 0 Q1 1 0 11 Q-1 1-10 0 Q-1-1 0-11Z"/>`;
const repeat = (n, draw) =>
  Array.from({ length: n }, (_, i) => draw(i)).join("");
const drawings = {
  Aeon: `
    <g transform="rotate(-12 60 55)">
      ${repeat(15, (i) => {
        const a = (i - 7) * 0.185,
          x = Math.sin(a),
          y = -Math.cos(a),
          d = i % 2 ? 7 : 12;
        return `<path d="M${60 + 47 * x} ${55 + 34 * y} l${x * d} ${y * d}"/>`;
      })}
      <path d="M10 55Q60 1 110 55Q60 107 10 55Z"/>
      <path d="M10 55 Q55 -5 110 55 Q60 7 10 55Z" fill="currentColor"/>
      <circle cx="60" cy="55" r="24"/>
      ${repeat(24, (i) => `<path transform="rotate(${15 * i} 60 55)" d="M60 34v5" stroke-width="1.2"/>`)}
      <circle cx="60" cy="55" r="14" fill="currentColor"/>
      <circle cx="65" cy="50" r="4" fill="var(--tint)" stroke="none"/>
      ${repeat(9, (i) => {
        const a = (i - 4) * 0.28;
        return `<path d="M${60 + 44 * Math.sin(a)} ${54 + 31 * Math.cos(a)} l${6 * Math.sin(a)} ${7 * Math.cos(a)}"/>`;
      })}
    </g>${star(104, 20, 8)}${star(18, 91, 6)}`,
  "The Conversation": `
    <g transform="rotate(9 76 63)">
      <path d="M71 32Q113 31 112 60Q112 77 97 84L100 98L81 88Q40 92 38 61Q36 33 71 32Z" fill="currentColor"/>
      <path d="M74 54h25M70 62h28M66 70h25" stroke="var(--tint)" stroke-width="2.6"/>
    </g>
    <g transform="rotate(-10 47 46)">
      <path d="M48 15C-1 15 1 54 20 65L14 79L36 71C68 77 88 61 88 44Q87 15 48 15Z" fill="var(--tint)"/>
      ${repeat(3, (i) => `<circle cx="${31 + 16 * i}" cy="44" r="3.2" fill="currentColor"/>`)}
    </g><path d="M83 20l5-11M93 26l10-8M99 34l12-2"/>${star(24, 92, 6)}`,
  "Quanta Magazine": `
    <g transform="rotate(-24 60 52)">
    ${repeat(7, (i) => `<ellipse cx="60" cy="52" rx="51" ry="19" transform="rotate(${(i * 180) / 7} 60 52)" stroke-width="1.7"/>`)}
    <circle cx="60" cy="52" r="9" fill="currentColor"/><circle cx="111" cy="52" r="5" fill="currentColor"/><circle cx="25" cy="84" r="4.5" fill="currentColor"/>
    </g>${star(105, 88, 8)}${star(16, 14, 6)}`,
  "The Marginalian": `
    <g transform="rotate(-9 60 62)">
    <path d="M9 32L57 50L109 28L109 83L60 98L9 84Z" fill="currentColor"/>
    <path d="M13 32Q36 29 60 48Q75 30 106 28V79Q86 78 60 94Q36 80 13 80Z" fill="var(--tint)"/>
    <path d="M17 26Q41 26 60 48Q76 27 102 22V75Q81 73 60 94Q39 75 17 75Z" fill="var(--tint)"/>
    <path d="M23 19Q49 25 60 48Q71 27 95 15V69Q75 76 60 94Q49 75 23 69Z" fill="var(--tint)"/>
    <path d="M60 48V94"/>
    ${repeat(5, (i) => `<path stroke-width="1.5" d="M30 ${32 + i * 7}q12 5 22 16M68 ${48 + i * 7}Q75 ${39 + i * 7} 88 ${30 + i * 7}"/>`)}
    </g>${star(60, 14, 10)}${star(107, 12, 5)}`,
};
export function publisherMark(name) {
  const wrapper = document.createElement("span");
  wrapper.className = "mark";
  wrapper.setAttribute("aria-hidden", "true");
  wrapper.innerHTML = `<svg viewBox="0 0 120 106" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${drawings[name] || ""}</svg>`;
  return wrapper;
}
