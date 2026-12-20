import { deck } from "./deck.js";
import { noises } from "./noises.js";
import { readPlayers, readTally } from "./tally.js";
import { apply, bind, capital, lang, noise, onChange, picker, t } from "./i18n.js";

const painted = new Set(deck.map((d) => d.name));
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };

const tally = await readTally();
const all = Object.entries(noises).flatMap(([name, d]) => d.recordings.map((r) => ({ name, r, t: tally?.recordings[r.id] })));
const rows = all.filter((x) => x.t), tried = rows.reduce((n, x) => n + x.t.total, 0);
const words = (name) => noise(name, noises[name].label);      // the noise's name in the language now chosen
bind(document.getElementById("summary"), () => !tally ? t("no_count")
  : !rows.length ? t("nobody", { recordings: t("c_recording", { n: all.length }) })
  : t("summary", { players: t("c_player", { n: tally.players }), answers: t("c_answer", { n: tried }), liked: t("c_recording", { n: rows.filter((x) => x.t.liked).length }),
    out: rows.filter((x) => x.t.out).length, unheard: all.length - rows.length }));
bind(document.querySelector("title"), () => `${t("results_title")} · ${t("page_title")}`);

const share = (t) => t.total ? t.right / t.total : 1;
const rank = (t) => t.liked ? 0 : t.out ? 1 : t.likes + t.bads ? 2 : 3;      // liked, out, somebody has said something, only named
rows.sort((a, b) => rank(a.t) - rank(b.t) || share(a.t) - share(b.t) || b.t.total - a.t.total);
const sound = new Audio();
const row = ({ name, r, t: v }) => {
  const label = words(name);
  const [mistake, n] = Object.entries(v.guesses).filter(([g]) => g !== name).sort((a, b) => b[1] - a[1])[0] || [];
  const play = el("button", "", Object.assign(new Image(), { src: painted.has(name) ? `thumb/${name}.webp` : "art/eye.webp", alt: "", loading: "lazy" }));
  play.setAttribute("aria-label", t("play_aria", { label, author: r.author }));
  play.onclick = () => { sound.src = `snd/${r.id}.mp3`; sound.play(); };
  const bar = el("span", "bar", el("span")); bar.firstChild.style.width = `${Math.round(100 * (v.total ? share(v) : 0))}%`;
  const note = [v.total && t("right_of", { right: v.right, total: v.total }), mistake && noises[mistake] && t("taken_for", { label: words(mistake), times: t("times", { n }) }),
    v.likes && t("likes", { n: v.likes }), v.bads && t("bads", { n: v.bads }), v.liked && t("secs_long", { n: v.seconds.toFixed(1) }), (r.toy || r.kept) && t("on_toys")].filter(Boolean).join(t("comma"));
  return el("li", v.out ? "out" : "", play, el("div", "", el("strong", "", v.out ? t("is_out", { label }) : v.liked ? t("is_liked", { label }) : capital(label)), bar, el("small", "", t("row_note", { note, author: r.author }))), el("b", "", v.total ? `${Math.round(100 * share(v))}%` : ""));
};
const list = document.getElementById("list");
const draw = () => list.replaceChildren(...rows.map(row));
draw();

const players = await readPlayers();
if (players) {
  const when = (at) => new Date(at).toLocaleString(lang, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const numbered = [...players].sort((a, b) => a.first - b.first), body = document.querySelector("#players tbody");
  const table = () => body.replaceChildren(...players.map((p) => el("tr", "", ...[p.owner ? t("you") : t("number", { n: numbered.indexOf(p) + 1 }), when(p.first), when(p.last), t("of", { n: p.right, m: p.answers }), p.likes, p.bads].map((v) => el("td", "", String(v))))));
  table(); onChange(table);
  document.getElementById("players").hidden = false;
}

document.querySelector("main").append(el("p", "", picker()));
apply();
onChange(draw);
