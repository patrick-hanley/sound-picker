import { deck } from "./deck.js";
import { noises } from "./noises.js";
import { readPlayers, readTally } from "./tally.js";

const painted = new Set(deck.map((d) => d.name));
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const tally = await readTally();
const all = Object.entries(noises).flatMap(([name, d]) => d.recordings.map((r) => ({ name, label: d.label, r, t: tally?.recordings[r.id] })));
const rows = all.filter((x) => x.t), tried = rows.reduce((n, x) => n + x.t.total, 0);
document.getElementById("summary").textContent = !tally ? "The count can't be reached right now. Try again in a minute."
  : !rows.length ? `Nobody has answered yet. ${all.length} recordings are waiting.`
  : `${count(tally.players, "player")}, ${count(tried, "answer")}. ${count(rows.filter((x) => x.t.liked).length, "recording")} liked, ${rows.filter((x) => x.t.out).length} out, ${all.length - rows.length} not heard yet.`;

const share = (t) => t.total ? t.right / t.total : 1;
const rank = (t) => t.liked ? 0 : t.out ? 1 : t.likes + t.bads ? 2 : 3;      // liked, out, somebody has said something, only named
rows.sort((a, b) => rank(a.t) - rank(b.t) || share(a.t) - share(b.t) || b.t.total - a.t.total);
const sound = new Audio();
document.getElementById("list").append(...rows.map(({ name, label, r, t }) => {
  const [mistake, n] = Object.entries(t.guesses).filter(([g]) => g !== name).sort((a, b) => b[1] - a[1])[0] || [];
  const play = el("button", "", Object.assign(new Image(), { src: painted.has(name) ? `thumb/${name}.webp` : "art/eye.webp", alt: "", loading: "lazy" }));
  play.setAttribute("aria-label", `Play ${label}, recorded by ${r.author}`);
  play.onclick = () => { sound.src = `snd/${r.id}.mp3`; sound.play(); };
  const bar = el("span", "bar", el("span")); bar.firstChild.style.width = `${Math.round(100 * (t.total ? share(t) : 0))}%`;
  const note = [t.total && `${t.right} of ${t.total} right`, mistake && noises[mistake] && `taken for ${noises[mistake].label} ${n === 1 ? "once" : `${n} times`}`,
    t.likes && `${count(t.likes, "person likes", "people like")} it`, t.bads && `${count(t.bads, "person calls", "people call")} it bad`, t.liked && `${t.seconds.toFixed(1)} s long`, (r.toy || r.kept) && "on the toys now"].filter(Boolean).join(", ");
  return el("li", t.out ? "out" : "", play, el("div", "", el("strong", "", label[0].toUpperCase() + label.slice(1), t.out ? " is out" : t.liked ? " is liked" : ""), bar, el("small", "", `${note}. By ${r.author}.`)), el("b", "", t.total ? `${Math.round(100 * share(t))}%` : ""));
}));

const players = await readPlayers();
if (players) {
  const when = (at) => new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const numbered = [...players].sort((a, b) => a.first - b.first);
  document.querySelector("#players tbody").append(...players.map((p) => el("tr", "", ...[p.owner ? "You" : `Number ${numbered.indexOf(p) + 1}`, when(p.first), when(p.last), `${p.right} of ${p.answers}`, p.likes, p.bads].map((v) => el("td", "", String(v))))));
  document.getElementById("players").hidden = false;
}
