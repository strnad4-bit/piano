// Tiny helpers to build the page without a framework.

/** h("button", { class: "main", onclick: fn }, "Start", otherElement) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
export function fill(parent, ...children) {
  parent.replaceChildren(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
}
export const seconds = (ms) => (ms === null ? "–" : (ms / 1000).toFixed(1) + " s");
export const percent = (x) => (x === null ? "–" : Math.round(x * 100) + "%");
export const cap = (text) => text[0].toUpperCase() + text.slice(1);
export const plural = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
