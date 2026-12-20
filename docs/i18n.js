// Every word the game shows comes from a table in lang/<xx>.js (written by site/i18n.py from site/i18n/<xx>.json). English is the fallback for anything missing.
import en from "./lang/en.js";

export const LANGS = [["en", "English"], ["es", "Español"], ["zh", "中文"], ["hi", "हिन्दी"], ["ar", "العربية"], ["fr", "Français"], ["pt", "Português"], ["bn", "বাংলা"],
  ["ru", "Русский"], ["ja", "日本語"], ["de", "Deutsch"], ["ko", "한국어"], ["id", "Bahasa Indonesia"], ["sw", "Kiswahili"], ["tr", "Türkçe"], ["vi", "Tiếng Việt"]];
const CODES = LANGS.map(([c]) => c), RTL = ["ar"];

const stored = (key) => { try { return localStorage[key]; } catch { return undefined; } };
const store = (key, value) => { try { localStorage[key] = value; } catch { /* private window */ } };
const known = (tag) => CODES.find((c) => String(tag || "").toLowerCase().split(/[-_]/)[0] === c);

// ?lang=xx, then the choice saved in this browser, then the browser's languages, then English
export function choose() {
  return known(new URLSearchParams(location.search).get("lang")) || known(stored("lang")) || [...(navigator.languages || []), navigator.language].map(known).find(Boolean) || "en";
}

export let lang = choose();
let table = en, plurals = new Intl.PluralRules("en");
const bound = new Map(), listeners = new Set();

async function open(code) {
  if (code === "en") return en;
  try { return (await import(`./lang/${code}.js`)).default; } catch { return null; }      // offline or a missing file: English
}
async function use(code) {
  const got = await open(code);
  lang = got ? code : "en"; table = got || en;
  plurals = new Intl.PluralRules(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = RTL.includes(lang) ? "rtl" : "ltr";
}
await use(lang);

const pick = (key) => table.ui?.[key] ?? en.ui[key];
export const capital = (s) => s ? s[0].toLocaleUpperCase(lang) + s.slice(1) : s;

// t("key", { n: 3, label: "..." }): {name} is replaced; {Name} is the same text with a capital letter. A key with _one/_other forms picks by the number n.
export function t(key, args = {}) {
  let value;
  if (args.n !== undefined && (en.ui[`${key}_other`] !== undefined)) {
    const cat = plurals.select(Number(args.n));
    value = table.ui?.[`${key}_${cat}`] ?? table.ui?.[`${key}_other`] ?? en.ui[`${key}_${cat}`] ?? en.ui[`${key}_other`];
  } else value = pick(key);
  if (Array.isArray(value)) value = value[(args.i ?? 0) % value.length];
  return String(value ?? key).replace(/\{(\w+)\}/g, (m, k) => k in args ? args[k] : /^[A-Z]/.test(k) && k.toLowerCase() in args ? capital(String(args[k.toLowerCase()])) : m);
}
export const count = (key) => { const v = pick(key); return Array.isArray(v) ? v.length : 1; };      // how many lines a key has

// a noise's name, a place's title
export const noise = (name, english) => table.noises?.[name] ?? english;
export const place = (slug, english) => table.places?.[slug] ?? english;
export const artwork = (name, english) => table.pictures?.[name] ?? english;

// Text with [a]..[/a] and [cite]..[/cite] and {slots}, as page nodes. slots: { a: {href, download}, name: node or text }.
export function nodes(text, slots = {}) {
  const root = [], stack = [{ el: null, kids: root }];
  for (const part of text.split(/(\[\/?(?:a|cite)\]|\{\w+\})/)) {
    const open = part.match(/^\[(a|cite)\]$/), close = part.match(/^\[\/(a|cite)\]$/), slot = part.match(/^\{(\w+)\}$/), top = stack.at(-1);
    if (open) { const el = document.createElement(open[1]); if (open[1] === "a") Object.assign(el, slots.a || {}); top.kids.push(el); stack.push({ el, kids: [] }); }
    else if (close && stack.length > 1) { const { el, kids } = stack.pop(); el.append(...kids); }
    else if (slot && slot[1] in slots) top.kids.push(slots[slot[1]]);
    else if (part) top.kids.push(part);
  }
  while (stack.length > 1) { const { el, kids } = stack.pop(); el.append(...kids); }
  return root;
}

// ---- the page's own words: <p data-t="key">, data-t-aria, data-t-alt, data-t-content (meta), data-href for a link inside --------------------------
function say(el, key) {
  const text = t(key);
  if (el.dataset.href !== undefined || /\[(a|cite)\]/.test(text)) el.replaceChildren(...nodes(text, { a: { href: el.dataset.href, ...(el.dataset.download !== undefined && { download: el.dataset.download }) } }));
  else el.textContent = text;
}
export function apply(root = document) {
  for (const el of root.querySelectorAll("[data-t]")) say(el, el.dataset.t);
  for (const [attr, set] of [["tAria", (e, v) => e.setAttribute("aria-label", v)], ["tAlt", (e, v) => e.setAttribute("alt", v)], ["tContent", (e, v) => e.setAttribute("content", v)]])
    for (const el of root.querySelectorAll(`[data-${attr.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}]`)) set(el, t(el.dataset[attr]));
  for (const [el, run] of bound) run(el);
}
// Words made while playing: bind(el, () => t(...)) shows them now and again when the language changes.
export function bind(el, fn, how = (e, v) => { e.textContent = v; }) {
  const run = (e) => how(e, fn());
  bound.set(el, run); run(el);
}
export const onChange = (fn) => listeners.add(fn);

export async function setLang(code) {
  await use(code);
  store("lang", code);
  const url = new URL(location); url.searchParams.set("lang", code);
  history.replaceState(null, "", url);
  apply();
  for (const fn of listeners) fn();
}

// ---- the picker: a globe, then each language in its own name, so nobody has to read to find theirs ----------------------------------------------------
const GLOBE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9.2"/><ellipse cx="12" cy="12" rx="4" ry="9.2"/><path d="M3 12h18M4.6 7.4h14.8M4.6 16.6h14.8"/></svg>';
export function picker() {
  const box = document.createElement("div"); box.className = "lang";
  const button = document.createElement("button"); button.type = "button"; button.className = "lang-button"; button.setAttribute("aria-expanded", "false"); button.setAttribute("aria-haspopup", "true");
  const list = document.createElement("ul"); list.className = "lang-list"; list.hidden = true;
  const name = document.createElement("span");
  button.insertAdjacentHTML("afterbegin", GLOBE); button.append(name);
  const show = () => { name.textContent = LANGS.find(([c]) => c === lang)[1]; name.lang = lang; button.setAttribute("aria-label", `${t("language")}: ${name.textContent}`); for (const b of list.querySelectorAll("button")) b.setAttribute("aria-current", b.lang === lang); };
  for (const [code, own] of LANGS) {
    const li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.lang = code; b.textContent = own;
    b.onclick = async () => { close(); await setLang(code); button.focus(); };
    li.append(b); list.append(li);
  }
  const close = () => { list.hidden = true; button.setAttribute("aria-expanded", "false"); };
  button.onclick = () => { list.hidden = !list.hidden; button.setAttribute("aria-expanded", String(!list.hidden)); if (!list.hidden) list.querySelector("[aria-current=true]")?.focus(); };
  addEventListener("pointerdown", (e) => { if (!box.contains(e.target)) close(); });
  box.addEventListener("keydown", (e) => { if (e.key === "Escape" && !list.hidden) { close(); button.focus(); e.stopPropagation(); } });
  onChange(show); show();
  box.append(button, list);
  return box;
}

document.documentElement.classList.remove("pending");
