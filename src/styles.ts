/** Leaf icon of the block (editor UI). */
export const ICON =
  '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19c0-8 5-13 15-14c0 9-4 15-12 15a5 5 0 0 1-3-1z"/><path d="M4 21c2-6 6-10 11-12"/></svg>';

/**
 * CSS of the badge (component `styles`: goes into the project CSS once).
 * Colours of the text and the border follow the page (`currentColor`).
 *
 * The inner elements are not GrapesJS components, and GrapesJS leaves
 * rules of unused single classes (`.gjs-co2__text{}`) out of the exported
 * CSS — so every inner rule is written under the badge's own class.
 */
export const BADGE_CSS = `
.gjs-co2{display:inline-flex;align-items:center;gap:8px;box-sizing:border-box;max-width:100%;padding:6px 14px 6px 10px;border:1px solid rgba(128,128,128,.4);border-radius:999px;color:inherit;font:inherit;font-size:14px;line-height:1.3;text-align:left;vertical-align:middle}
.gjs-co2 .gjs-co2__icon{flex:none;width:18px;height:18px;opacity:.55}
.gjs-co2 .gjs-co2__icon--green{color:#1a9850;opacity:1}
.gjs-co2 .gjs-co2__rating{flex:none;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:26px;height:22px;padding:0 7px;border-radius:999px;background-color:#7d848c;color:#fff;font-size:12px;font-weight:700;line-height:1}
.gjs-co2 .gjs-co2__rating:empty{display:none}
.gjs-co2 .gjs-co2__rating[data-co2-grade="A+"]{background-color:#007a48}
.gjs-co2 .gjs-co2__rating[data-co2-grade="A"]{background-color:#2c8a3c}
.gjs-co2 .gjs-co2__rating[data-co2-grade="B"]{background-color:#4f7f12}
.gjs-co2 .gjs-co2__rating[data-co2-grade="C"]{background-color:#f2c200;color:#1b1b1b}
.gjs-co2 .gjs-co2__rating[data-co2-grade="D"]{background-color:#f08c00;color:#1b1b1b}
.gjs-co2 .gjs-co2__rating[data-co2-grade="E"]{background-color:#d9480f}
.gjs-co2 .gjs-co2__rating[data-co2-grade="F"]{background-color:#c92a2a}
.gjs-co2 .gjs-co2__body{display:flex;flex-direction:column;min-width:0}
.gjs-co2 .gjs-co2__text{font-variant-numeric:tabular-nums}
.gjs-co2 .gjs-co2__details{display:none;font-size:12px;opacity:.7}
.gjs-co2.gjs-co2--card{gap:12px;padding:14px 18px 14px 14px;border-radius:14px;font-size:16px}
.gjs-co2.gjs-co2--card .gjs-co2__icon{width:28px;height:28px}
.gjs-co2.gjs-co2--card .gjs-co2__rating{min-width:34px;height:28px;font-size:14px}
.gjs-co2.gjs-co2--card .gjs-co2__text{font-weight:600}
.gjs-co2.gjs-co2--card .gjs-co2__details{display:block;margin-top:2px}
.gjs-co2.gjs-co2--no-rating .gjs-co2__rating,.gjs-co2.gjs-co2--no-icon .gjs-co2__icon{display:none}
`.trim();
