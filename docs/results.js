import { deck } from "./deck.js";
import { TALLY, readTally } from "./tally.js";

const label = Object.fromEntries(deck.map((d) => [d.name, d.label]));
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };

const response = TALLY && await fetch(TALLY).catch(() => null);
const tally = response?.ok ? await response.json() : null;
const rows = deck.flatMap((d) => d.recordings.map((r) => ({ d, r, t: tally?.[r.id] || { right: 0, total: 0, guesses: {} } })));
const answers = rows.reduce((n, x) => n + x.t.total, 0), out = rows.filter((x) => x.t.out).length;
document.getElementById("summary").textContent = !tally ? "The count can't be reached right now. Try again in a minute."
  : `${answers} ${answers === 1 ? "answer" : "answers"} so far on ${rows.length} recordings. ${out ? `${out} ${out === 1 ? "is" : "are"} out.` : "None are out yet."}`;

const rank = (x) => x.t.out ? 3 : x.t.judged ? 2 : x.t.total ? 1 : 0;   // out, then judged, then still counting, then untried
rows.sort((a, b) => rank(b) - rank(a) || (b.t.total > 0) - (a.t.total > 0) || a.t.right / a.t.total - b.t.right / b.t.total || b.t.total - a.t.total);
if (tally) document.getElementById("list").append(...rows.map(({ d, r, t }) => {
  const share = t.total ? Math.round(100 * t.right / t.total) : 0;
  const [mistake, n] = Object.entries(t.guesses).filter(([g]) => g !== d.name).sort((a, b) => b[1] - a[1])[0] || [];
  const play = el("button", "", Object.assign(new Image(), { src: `thumb/${d.name}.webp`, alt: "", loading: "lazy" }));
  play.setAttribute("aria-label", `Play ${d.label}, recorded by ${r.author}`);
  const sound = new Audio(); play.onclick = () => { sound.src = `snd/${d.name}-${r.id}.wav`; sound.play(); };
  const bar = el("span", "bar", el("span")); bar.firstChild.style.width = `${share}%`;
  const note = [t.total ? `${t.right} of ${t.total} right${t.judged ? "" : " so far"}` : "No answers yet", mistake && `taken for ${label[mistake]} ${n === 1 ? "once" : `${n} times`}`, r.toy && "on the toys now"].filter(Boolean).join(", ");
  return el("li", t.out ? "out" : "", play, el("div", "", el("strong", "", d.label[0].toUpperCase() + d.label.slice(1), t.out ? " is out" : ""), bar, el("small", "", `${note}. By ${r.author}.`)), el("b", "", t.total ? `${share}%` : ""));
}));
