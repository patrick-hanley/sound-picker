import { Stage } from "./alive.js";
import { deck, extra } from "./deck.js";
import { noises, kin, stories } from "./noises.js";
import { TALLY, heard, owner, readMine, readTally, remember, tell } from "./tally.js";
import { apply, artwork, bind, capital, count, lang, nodes, noise, onChange, picker, place as placeName, t } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const stageEl = $("stage"), paint = new Stage($("paint"));
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const ROUNDS = 10, PAINTED = 3;   // rounds with pictures to choose from; the rest have only names, as most noises were never painted

// Pictures that would be unfair side by side: one holds the other's animal, or the two noises are near twins.
const TWINS = [["rooster", "donkey", "dog", "hen", "cat"], ["sheep", "hen", "rooster", "goat"], ["troll", "goat", "monster_laugh", "dino_roar"], ["stream", "big_splash", "cauldron", "frog"],
  ["witch_cackle", "cat", "cauldron", "monster_laugh"], ["yawn", "snore_big", "ghost_moan"], ["applause", "trumpet"], ["clock", "trumpet"], ["wolf", "dog", "ghost_moan"], ["troll", "snore_big"]];
const label = (d) => noise(d.name, d.label);
const titleOf = (d) => artwork(d.name, d.title);      // a picture's title in the language chosen; the painter stays as named      // a noise's name in the language chosen
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const yearText = (y) => {      // "about 1862", "1827 to 1838", "1870s"
  const m = /^(about|before|by) (.+)$/.exec(y), r = /^(\d{4}) to (\d{4})$/.exec(y), s = /^(\d{4})s$/.exec(y);
  return m ? t(`year_${m[1]}`, { y: m[2] }) : r ? t("year_to", { a: r[1], b: r[2] }) : s ? t("year_s", { y: s[1] }) : y;
};
// Words that change while playing are bound to their place, so choosing another language redraws them.
let verdictFn = () => "", creditFn = () => [], nextKey = "next", shareKey = "share", farewellKey = "farewell_low";
const setVerdict = (fn) => { verdictFn = fn; bind($("verdict"), fn); };
const setCredit = (fn) => { creditFn = fn; bind($("credit"), fn, (e, v) => e.replaceChildren(...v)); };
const setNext = (key) => { nextKey = key; bind($("next"), () => t(key)); };
const setShare = (key) => { shareKey = key; bind($("share"), () => t(key)); };

const FEWEST = 14;   // pictures needed for a fair game, however many noises have failed
const everything = Object.entries(noises).map(([name, n]) => ({ name, ...n, ...deck.find((d) => d.name === name) }));
let told = "", story = null, pool = everything;   // a story or a place: only its noises, also at ?story=peter-and-the-wolf
const inPlace = () => lang === "en" ? story.title.replace(/^The /, "the ") : placeName(told, story.title);      // "from the Orchestra"
const pictures = everything.filter((d) => d.artist), unpainted = everything.filter((d) => !d.artist);
const byName = Object.fromEntries(everything.map((d) => [d.name, d]));
const KIN = [...kin, ...TWINS];
const best = (d) => { const r = d.recordings.find((x) => x.toy) || d.recordings.find((x) => x.kept) || d.recordings[0]; return { ...d, id: r.id, seconds: r.s }; };   // for showing off, not for testing

// ---- sound ------------------------------------------------------------------------------------------------
let ctx, out, playing = null;
const buffers = new Map();

function wake() {   // must run inside a tap
  if (ctx) { ctx.resume(); return; }
  if (navigator.audioSession) navigator.audioSession.type = "playback";   // iPhones: play even with the ring switch off
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
  ctx.resume();
}

function load(file) {   // the whole recording, longer than what is played
  if (!buffers.has(file)) {
    buffers.set(file, (async () => {
      const r = await fetch(`snd/${file}`);
      if (!r.ok) throw new Error(`no sound ${file}`);
      return ctx.decodeAudioData(await r.arrayBuffer());
    })().catch((e) => { buffers.delete(file); throw e; }));
    if (buffers.size > 24) buffers.delete(buffers.keys().next().value);
  }
  return buffers.get(file);
}

// The loudest stretch of that length, faded at both ends: the same cut the toys get (picker.py, cut).
function cut(whole, seconds) {
  const rate = whole.sampleRate, x = whole.getChannelData(0), n = Math.min(x.length, Math.round(seconds * rate));
  let sum = 0, best = 0, start = 0;
  for (let i = 0; i < n; i++) sum += x[i] * x[i];
  best = sum;
  for (let i = n; i < x.length; i++) { sum += x[i] * x[i] - x[i - n] * x[i - n]; if (sum > best) { best = sum; start = i - n + 1; } }
  const buffer = ctx.createBuffer(1, n, rate), y = buffer.getChannelData(0);
  y.set(x.subarray(start, start + n));
  const edge = Math.min(Math.round(.03 * rate), n >> 2), tail = Math.min(Math.floor(n / 3), rate);
  for (let i = 0; i < edge; i++) { y[i] *= i / edge; y[n - 1 - i] *= i / edge; }
  for (let i = 0; i < tail; i++) y[n - 1 - i] *= (i / tail) ** 2;
  let peak = 0;
  for (const v of y) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < n; i++) y[i] *= .7 / (peak || 1);
  return buffer;
}

function shape(buffer) {   // loudness: 60 values a second, 0 to 1
  const x = buffer.getChannelData(0), n = Math.floor(buffer.sampleRate / 60), loudness = new Float32Array(Math.ceil(x.length / n));
  let top = 1e-6;
  for (let i = 0; i < loudness.length; i++) {
    let s = 0; const end = Math.min(x.length, (i + 1) * n);
    for (let j = i * n; j < end; j++) s += x[j] * x[j];
    loudness[i] = Math.sqrt(s / n); top = Math.max(top, loudness[i]);
  }
  for (let i = 0, last = 0; i < loudness.length; i++) { const v = loudness[i] / top; last = v > last ? last + (v - last) * .55 : last + (v - last) * .16; loudness[i] = last; }
  return loudness;
}

async function play(what, { rate = 1, gain = 1, keep = false } = {}) {
  const d = typeof what === "object" && what;      // a noise to name; a word is one of the page's own sounds
  if (d && d === round && state !== "viewing" && state !== "ended") remember(d.id);      // his own roar at the end and the wall are not rounds
  const ticket = {};
  if (!keep) { stop(); playing = ticket; }
  let buffer;
  try { buffer = d ? cut(await load(`${d.id}.mp3`), d.seconds) : await load(`${what}.wav`); } catch { return 0; }
  if (!keep && playing !== ticket) return 0;   // something newer was asked for while this loaded
  const node = ctx.createBufferSource(), g = ctx.createGain();
  node.buffer = buffer; node.playbackRate.value = rate; g.gain.value = gain;
  node.connect(g).connect(out); node.start();
  if (!keep) Object.assign(ticket, { node, rate, loudness: shape(buffer), at: ctx.currentTime });
  return buffer.duration / rate;
}

function stop() { if (playing?.node) try { playing.node.stop(); } catch { /* it had already ended */ } playing = null; }

function level() {
  if (!playing?.loudness) return 0;
  return playing.loudness[Math.floor((ctx.currentTime - playing.at) * playing.rate * 60)] || 0;
}

// ---- paint ------------------------------------------------------------------------------------------------
const images = new Map();
function picture(src) {
  if (!images.has(src)) { const i = new Image(); i.src = src; images.set(src, i.decode().then(() => i, () => { images.delete(src); return null; })); }
  return images.get(src);
}

const wide = () => innerWidth > innerHeight;
const HILL = () => ({ troll: 1, src: [.503, .74], focus: [.52, wide() ? .25 : .5] });
const FACE = () => [.52, wide() ? .635 : .5];
const HIGH = () => wide() ? { focus: [.52, .8] } : { focus: [.55, .63], zoom: 1.35 };      // so his mouth clears the answers
const target = { night: 0, eye: 0, focus: null };   // what the troll is easing towards
let peek = 0;

async function showTroll() {
  const img = await picture("art/forest_troll.webp");
  if (!img) return;
  if (target.eye) $("still").src = img.src;
  paint.show(img, HILL());
}

async function showFace({ focus = FACE(), zoom = 1 } = {}) {   // awake and close up, as after the roar
  await showTroll();
  Object.assign(paint.p, { focus, zoom, night: 1, eye: 1 });
  Object.assign(target, { focus, night: 1, eye: 1 });
}

async function showPicture(d) {
  const img = await picture(`art/${d.name}.webp`);
  if (!img) return;
  $("still").src = img.src;
  target.focus = null;
  paint.show(img, { night: 0, focus: d.look, src: d.src, radius: d.radius, ...(calm.matches ? {} : { [d.fx]: 1 }) });
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const lvl = level(), p = paint.p, ease = (k) => 1 - Math.exp(-dt * k);
  stageEl.style.setProperty("--lvl", calm.matches ? 0 : lvl.toFixed(3));
  if (p.troll) {
    const awake = target.eye > 0;
    p.night += (target.night - p.night) * ease(1.5);
    p.eye += ((awake ? target.eye : peek) - p.eye) * ease(awake ? 11 : 5);
    if (target.focus) p.focus = p.focus.map((f, i) => f + (target.focus[i] - f) * (calm.matches ? 1 : ease(2.6)));
    p.jaw = awake && !calm.matches ? Math.min(1, lvl * 1.25) : 0;
    $("title").style.setProperty("--roar", lvl.toFixed(3));
    p.lvl = calm.matches || !awake ? 0 : lvl;
  } else if (p.flash) p.lvl += (lvl - p.lvl) * ease(4);   // lightning swells; it never strobes
  else p.lvl = calm.matches ? 0 : lvl;
  if (!document.hidden && stageEl.getBoundingClientRect().bottom > 0) paint.draw(now / 1000);
  requestAnimationFrame(frame);
}

// ---- the game ---------------------------------------------------------------------------------------------
const behind = [$("wall"), $("morning"), document.querySelector("footer")];
let state = "asleep", queue = [], dealt = new Set(), round = null, results = [], cameFrom = null;
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
function go(next) { state = next; stageEl.dataset.state = next; }
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

async function cross() {
  if (state !== "asleep") return;
  wake(); go("waking");
  load("roar.wav").catch(() => {}); load("creak.wav").catch(() => {});
  target.focus = FACE();
  await play("steps", { gain: .8 });
  await wait(1.1); play("creak", { gain: .9, keep: true });
  await wait(1.3); target.eye = .5;              // one eye, not pleased
  await wait(.9); await load("roar.wav").catch(() => {});
  target.eye = 1; target.night = 1; $("still").src = "art/forest_troll.webp";
  const rate = .9, t = await play("roar", { rate, gain: 1.25 });
  $("title").className = "one";
  await wait(2.45 / rate); $("title").className = "one two";
  await wait(Math.max(1.6, (t || 5) - 2.45 / rate - .9));
  deal();
  if (cameFrom) { cameFrom.state = "greeting"; return; }   // they wandered off to the wall while he was shouting
  go("greeting"); $("begin").focus({ preventScroll: true });
}

// Which recording stands for each noise, and which noises are still in. The ones people could not name, or could not stand, are out.
let tally = {}, live = pictures;
const said = {};      // recording -> what this person called it since the page opened; the counter's answer is older
const about = (r) => tally[r.id] || { right: 0, total: 0, likes: 0 };
// How badly the toys need this noise: 0 they have a recording somebody likes, 1 they have none, 2 they have none and are waiting for it.
function wanted(d) {
  const good = (r) => !about(r).out && said[r.id] !== "bad" && (r.kept || r.toy || about(r).liked || said[r.id] === "like");
  return d.recordings.some(good) ? 0 : d.first ? 2 : 1;
}
function cast() {
  const share = (r) => about(r).total ? about(r).right / about(r).total : 0;
  const need = (r) => (heard.has(r.id) ? 1e6 : 0)                // new to this person
    + (owner && r.kept ? 1e5 : 0)                                // the owner has already judged these
    + (about(r).likes === 1 ? -50 : 0)                           // one more like settles it
    + about(r).total;                                            // then the least tried
  for (const d of everything) {
    const standing = d.recordings.filter((r) => !about(r).out);
    const chosen = standing.length ? shuffle(standing).sort((a, b) => need(a) - need(b))[0] : [...d.recordings].sort((a, b) => share(b) - share(a))[0];
    Object.assign(d, { id: chosen.id, seconds: chosen.s, longest: chosen.max, by: chosen.author, known: share(chosen), need: need(chosen), out: !standing.length });
  }
  live = pictures.filter((d) => !d.out);
  if (live.length < FEWEST) live = [...live, ...pictures.filter((d) => d.out).sort((a, b) => b.known - a.known).slice(0, FEWEST - live.length)];
}

// Best first: noises with a recording this person has not heard, then those the toys need most, then the ones last heard longest ago.
function ranked(list) {
  const at = new Map([...heard].map((id, i) => [id, i]));
  const lately = new Map(list.map((d) => [d, Math.max(-1, ...d.recordings.map((r) => at.get(r.id) ?? -1))]));
  const old = (d) => d.need > 9e5 ? 2 : d.need > 9e4 ? 1 : 0;      // heard, already judged, new: see need() above
  const want = new Map(list.map((d) => [d, wanted(d)]));
  return shuffle(list).sort((a, b) => old(a) - old(b) || want.get(b) - want.get(a) || lately.get(a) - lately.get(b) || a.need - b.need);
}
function place(slug) {
  told = slug; story = stories[slug] || null;
  pool = story ? everything.filter((d) => story.names.includes(d.name)) : everything;
  bind($("dare"), () => story ? t("dare_from", { place: inPlace() }) : t("dare"));
  for (const b of $("places").children) b.setAttribute("aria-pressed", b.dataset.place === slug);
  const url = new URL(location); if (slug) url.searchParams.set("story", slug); else url.searchParams.delete("story");
  if (url.href !== location.href) history.replaceState(null, "", url);
}

function deal() {
  results = [];
  cast();
  const left = ranked(pool.filter((d) => !d.out));
  const seen = story ? [] : left.filter((d) => live.includes(d)).slice(0, PAINTED);      // a story has too few painted noises to promise any
  queue = shuffle([...seen, ...left.filter((d) => story || !d.artist).slice(0, ROUNDS - seen.length)]);
  const first = queue.findIndex((d) => d.artist && d.name !== "troll");      // open with a picture when there is one
  if (first > 0) queue.unshift(...queue.splice(first, 1));
  dealt = new Set(queue);
  needs();
  $("bridge").innerHTML = "<li></li>".repeat(queue.length);
  prepare(queue[0]);
}

function another(d) {   // a noise to take the place of one that was too bad to guess
  const fresh = (list) => list.filter((o) => !o.out && !dealt.has(o));
  const list = [fresh(pool.filter((o) => story || Boolean(o.artist) === Boolean(d.artist))), fresh(pool), fresh(everything), everything.filter((o) => !queue.includes(o))].find((l) => l.length);
  const [next] = ranked(list);
  dealt.add(next);
  return next;
}

function choices(d) {
  const alike = (a, b) => KIN.some((k) => k.includes(a.name) && k.includes(b.name));
  const chosen = [d];
  for (const o of shuffle(d.artist ? live : everything)) if (chosen.length < 4 && !chosen.some((c) => c === o || alike(c, o))) chosen.push(o);
  return shuffle(chosen);
}

function prepare(d) {
  if (!d) return;
  d.choices = choices(d);
  load(`${d.id}.mp3`).catch(() => {});
  if (d.artist) { picture(`art/${d.name}.webp`); d.choices.forEach((c) => picture(`thumb/${c.name}.webp`)); }
}

function listen() {
  round = queue[results.length];
  stop();
  $("bridge").children[results.length].className = "now";
  const tiles = $("tiles");
  tiles.className = "";
  const painted = Boolean(round.artist);
  stageEl.classList.toggle("unpainted", !painted);
  tiles.innerHTML = round.choices.map((c) => painted ? `<button data-name="${c.name}"><img src="thumb/${c.name}.webp" alt=""><span>${esc(capital(label(c)))}</span></button>`
    : `<button class="plank" data-name="${c.name}">${esc(capital(label(c)))}</button>`).join("");
  if (!painted) showFace(HIGH());
  void tiles.offsetWidth; tiles.className = "in";
  go("listening");
  $("live").textContent = t(painted ? "round_picture" : "round_words", { n: results.length + 1, m: queue.length });
  $(painted ? "eye" : "ear").focus({ preventScroll: true });
  const d = round;
  d.fresh = !heard.has(d.id); d.opinion = ""; d.begun = false;
  setTimeout(() => { if (state === "listening" && round === d) { d.begun = true; play(d); } }, 550);
  prepare(queue[results.length + 1]);
}

function answer(tile) {
  if (state !== "listening") return;
  const d = round, right = tile.dataset.name === d.name;
  results.push(right);
  if (d.fresh) tell(d.id, { guess: tile.dataset.name });
  $("bridge").children[results.length - 1].className = right ? "safe" : "gone";
  const key = right ? "right" : "wrong", i = Math.floor(Math.random() * count(key));
  reveal(d, () => t(right ? "verdict_right" : "verdict_wrong", { line: t(key, { i }), label: label(d) }));
}

function dud() {   // too bad to guess: no board is lost, and another noise takes its place
  if (state !== "listening" || !round.begun) return;      // a double tap on "Next noise" lands here before anything has played
  const d = round;
  judge("bad");
  queue[results.length] = another(d);
  prepare(queue[results.length]);
  reveal(d, () => t("verdict_dud", { label: label(d) }));
}

async function reveal(d, verdict) {      // verdict: a function that gives the words
  const from = $("tiles").querySelector(`[data-name="${d.name}"]`).getBoundingClientRect(), box = stageEl.getBoundingClientRect();
  go("revealed");
  setVerdict(verdict);
  credit(d); ask(d);
  setNext(results.length < queue.length ? "next" : "next_last");
  $("next").hidden = false;
  if (d.artist) {
    await showPicture(d);
    if (state !== "revealed" || round !== d) return;   // they were quicker than the picture
    open(from, box);
  }
  play(d);
  $("live").textContent = $("verdict").textContent;
  $("next").focus({ preventScroll: true });
}

// the picture grows out of the place it was sitting
function open(from, box) {
  if (calm.matches) return;
  const inset = `inset(${Math.max(0, from.top - box.top)}px ${Math.max(0, box.right - from.right)}px ${Math.max(0, box.bottom - from.bottom)}px ${Math.max(0, from.left - box.left)}px)`;
  for (const el of [$("paint"), $("still")]) el.animate([{ clipPath: inset }, { clipPath: "inset(0px 0px 0px 0px)" }], { duration: 750, easing: "cubic-bezier(.16,1,.3,1)" });
}

function credit(d) {
  setCredit(() => {
    if (!d.artist) return [t("recorded_by", { by: d.by })];
    const c = document.createElement("cite"); c.textContent = titleOf(d);
    return nodes(t("credit_painting", { artist: d.artist, year: yearText(d.year), cite: "{cite}" }), { cite: c });
  });
}

// ---- should the toys have this one, and how long? -----------------------------------------------------------
function ask(d) {
  $("length").max = d.longest; $("length").value = d.seconds;
  const key = state === "audition" ? "should_take" : wanted(d) ? "should_need" : "should";
  bind($("should"), () => t(key, { label: label(d) }));
  $("length").parentElement.hidden = d.longest < 1;
  vote(d);
}
function vote(d) {
  const take = $("takes").querySelector(`[data-id="${d.id}"]`);
  if (take) take.dataset.said = d.opinion;
  $("like").setAttribute("aria-pressed", d.opinion === "like"); $("bad").setAttribute("aria-pressed", d.opinion === "bad");
  $("seconds").textContent = t("secs", { n: d.seconds.toFixed(1) }); $("length").setAttribute("aria-valuetext", t("secs_aria", { n: d.seconds.toFixed(1) }));
  lock();
}
// Nobody goes on before saying whether they like the noise. Side by side, a word about one of the recordings is enough.
const undecided = () => Boolean(TALLY) && (state === "audition" ? !$("takes").querySelector('[data-said="like"], [data-said="bad"]') : state === "revealed" && !round.opinion);
function lock() { $("next").setAttribute("aria-disabled", undecided()); }
function nudge() {
  bind($("should"), () => t("first_judge")); $("live").textContent = t("first_judge");
  if (!calm.matches) for (const b of [$("like"), $("bad")]) b.animate([0, -6, 6, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 350 });
}
function judge(opinion) {
  const d = round;
  d.opinion = d.opinion === opinion ? "" : opinion;      // a second tap takes it back
  said[d.id] = d.opinion;
  tell(d.id, { opinion: d.opinion, ...(d.opinion === "like" && { seconds: d.seconds }) });
  vote(d);
}

// ---- helping the toys: a noise they have no good recording of, and all we have of it, side by side ------------
let waiting = [];
const takes = (d) => d.recordings.filter((r) => !about(r).out && said[r.id] !== "bad");
const lacking = () => ranked(pool.filter((d) => wanted(d) && takes(d).length));
function needs() {
  const n = lacking().length;
  for (const b of document.querySelectorAll(".needs")) { bind(b, () => t("needs", { n })); b.hidden = !TALLY || !n; }
}
function help() {
  waiting = lacking();
  audition();
}
async function audition() {
  const d = waiting.shift();
  if (!d) return menu();
  stop(); go("audition");
  const list = takes(d).sort((a, b) => heard.has(a.id) - heard.has(b.id)).slice(0, 6);
  $("takes").innerHTML = list.map((r, i) => `<button data-id="${r.id}" aria-pressed="false" aria-label="${esc(t("take_aria", { n: i + 1 }))}">${i + 1}</button>`).join("");
  setVerdict(() => t("verdict_need", { label: label(d)}));
  setNext(waiting.length ? "next_missing" : "next_bridge"); $("next").hidden = false;
  const hear = (r) => {
    round = { ...d, id: r.id, seconds: r.s, longest: r.max, by: r.author, opinion: said[r.id] || "" };
    for (const b of $("takes").children) b.setAttribute("aria-pressed", b.dataset.id === r.id);
    setCredit(() => [t("take_credit", { n: list.indexOf(r) + 1, m: list.length, by: r.author })]);
    ask(round); play(round);
  };
  $("takes").onclick = (e) => { const b = e.target.closest("button"); if (b) hear(list.find((r) => r.id === b.dataset.id)); };
  for (const r of list.slice(1)) load(`${r.id}.mp3`).catch(() => {});
  hear(list[0]);
  $("live").textContent = $("verdict").textContent;
  if (d.artist) await showPicture(d); else showFace(HIGH());
}
function menu() { stop(); deal(); showFace(); go("greeting"); $("places").querySelector("[aria-pressed=true]").focus({ preventScroll: true }); }

async function finish() {
  const n = results.filter(Boolean).length;
  stop(); await showFace();
  setShare("share");
  bind($("score"), () => t("of", { n, m: queue.length }));
  farewellKey = n === queue.length ? "farewell_all" : n >= 7 ? "farewell_high" : n >= 4 ? "farewell_mid" : "farewell_low";
  bind($("farewell"), () => t(farewellKey));
  const all = pool.flatMap((d) => d.recordings), known = all.filter((r) => heard.has(r.id)).length, from = () => story ? { place: inPlace() } : {};
  bind($("more"), () => known < all.length ? `${t(story ? "heard_some_from" : "heard_some", { known, all: all.length, ...from() })}${t("join")}${t(all.length - known >= ROUNDS ? "heard_new" : "heard_nearly")}` : t(story ? "heard_all_from" : "heard_all", from()));
  needs(); go("ended"); $("ended").focus({ preventScroll: true });
  play(best(byName.troll), { rate: .9 });
}

// The game's noises again, as one scene: the longest lies underneath, the others come and go from left to right.
async function film() {
  stop();
  const players = queue.filter((d) => d.opinion !== "bad"), rate = 44100;
  if (!players.length) return;
  const button = $("film"), words = $("farewell");
  button.disabled = true;
  const loaded = (await Promise.all(players.map((d) => load(`${d.id}.mp3`).then((b) => [d, b], () => null)))).filter(Boolean);
  button.disabled = false;
  if (state !== "ended" || !loaded.length) return;
  const under = loaded.reduce((a, b) => b[1].duration > a[1].duration ? b : a), scenes = [];
  let at = 1.2;
  for (const pair of loaded) if (pair !== under) { const s = Math.min(pair[0].seconds, 4.5); scenes.push({ d: pair[0], cut: cut(pair[1], s), at }); at += Math.max(.8, s * .6); }
  const length = Math.max(at + 2.5, Math.min(under[1].duration, 10)), studio = new OfflineAudioContext(2, Math.ceil(length * rate), rate);
  const add = (buffer, start, gain, pan, loop) => {
    const node = studio.createBufferSource(), g = studio.createGain(), p = studio.createStereoPanner();
    node.buffer = buffer; node.loop = loop; p.pan.value = pan; g.gain.value = gain;
    if (loop) { g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(gain, 1.2); g.gain.setValueAtTime(gain, length - 1.8); g.gain.linearRampToValueAtTime(0, length); }
    node.connect(g).connect(p).connect(studio.destination); node.start(start);
  };
  add(under[1], 0, .3, 0, true);
  scenes.forEach((s, i) => add(s.cut, s.at, .75, scenes.length > 1 ? (i % 2 ? .75 : -.75) * (.4 + .6 * i / (scenes.length - 1)) : 0, false));
  buffers.set("film.wav", studio.startRendering());
  await buffers.get("film.wav");
  if (state !== "ended") return;
  play("film");      // a moment later it is the ticket in `playing`
  const mine = playing, say = (text, when) => setTimeout(() => { if (playing === mine && state === "ended") words.textContent = text; }, when * 1000);
  say(t("verdict_wall", { label: label(under[0]) }), 0);
  for (const s of scenes) say(t("verdict_wall", { label: label(s.d) }), s.at);
  say(t(farewellKey), length);
}

async function share() {
  const n = results.filter(Boolean).length;
  const text = t("share_text", { n, m: queue.length, boards: results.map((r) => r ? "🟫" : "🕳️").join("") });
  const query = new URLSearchParams([...(story ? [["story", told]] : []), ...(lang !== "en" ? [["lang", lang]] : [])]).toString();
  const url = `https://patrick-hanley.github.io/sound-picker/${query && `?${query}`}`;
  try {
    if (navigator.share) return await navigator.share({ title: document.title, text, url });
    await navigator.clipboard.writeText(`${text}\n${url}`);
    setShare("share_copied");
  } catch (e) { if (e.name !== "AbortError") setShare("share_failed"); }
}

// ---- looking at one picture from the wall -------------------------------------------------------------------
async function view(d, tile) {
  d = best(d);
  wake();
  if (cameFrom) return;
  cameFrom = { state, round, tile, unpainted: stageEl.classList.contains("unpainted"), paint: { ...paint.p }, image: paint.image, verdict: verdictFn, credit: creditFn, next: nextKey };
  const from = tile.getBoundingClientRect();
  setVerdict(() => t("verdict_wall", { label: label(d) })); credit(d); setNext("next_wall");
  await showPicture(d);
  stageEl.classList.remove("unpainted"); stageEl.classList.add("open"); document.documentElement.style.overflow = "hidden";
  document.querySelector("main").style.paddingTop = "100svh";
  behind.forEach((e) => { e.inert = true; });
  round = d; go("viewing"); lock(); open(from, { top: 0, left: 0, right: innerWidth, bottom: innerHeight });
  play(round); $("next").focus({ preventScroll: true });
}

function leave() {
  const c = cameFrom; cameFrom = null; stop();
  behind.forEach((e) => { e.inert = false; });
  stageEl.classList.remove("open"); document.documentElement.style.overflow = ""; document.querySelector("main").style.paddingTop = "";
  setVerdict(c.verdict); setCredit(c.credit); setNext(c.next);
  if (c.image) { $("still").src = c.image.src; paint.show(c.image, c.paint); }
  stageEl.classList.toggle("unpainted", c.unpainted);
  round = c.round;
  go(c.state); lock(); c.tile.focus({ preventScroll: true });
}

// ---- wiring -----------------------------------------------------------------------------------------------
for (const kind of ["pointerup", "keydown"]) addEventListener(kind, () => { if (ctx && ctx.state !== "running") ctx.resume(); });   // after a phone call or a locked screen
$("cross").onclick = cross;
$("begin").onclick = listen;
$("eye").onclick = $("ear").onclick = () => play(round);
$("dud").onclick = dud;
$("like").onclick = () => judge("like");
$("bad").onclick = () => judge("bad");
$("length").oninput = (e) => { round.seconds = Number(e.target.value); vote(round); };
$("length").onchange = () => { play(round); if (round.opinion === "like") tell(round.id, { opinion: "like", seconds: round.seconds }); };
$("tiles").onclick = (e) => { const b = e.target.closest("button"); if (b) answer(b); };
$("next").onclick = () => undecided() ? nudge() : state === "viewing" ? leave() : state === "audition" ? audition() : results.length < queue.length ? listen() : finish();
$("again").onclick = () => play(round);
$("replay").onclick = () => { deal(); listen(); };
$("share").onclick = share;
$("film").onclick = film;
$("elsewhere").onclick = $("back").onclick = menu;
for (const b of document.querySelectorAll(".needs")) b.onclick = help;
$("paint").onclick = () => { if (["revealed", "viewing", "audition"].includes(state)) play(round); else if (state === "ended" || state === "greeting") play("roar", { rate: .9 }); };
addEventListener("keydown", (e) => {
  if (state === "viewing" && e.key === "Escape") leave();
  if (e.target.type !== "range" && state === "listening" && "1234".includes(e.key)) answer($("tiles").children[e.key - 1]);
  if (state === "audition" && e.target.type !== "range" && /^[1-6]$/.test(e.key)) $("takes").children[e.key - 1]?.click();
  if (state === "listening" && e.key === "b" && TALLY && !e.metaKey && !e.ctrlKey) dud();
});

const hang = () => { $("pictures").innerHTML = live.map((d) => `<button data-name="${d.name}" style="--r:${Math.min(1.7, Math.max(.7, d.ratio))}" aria-label="${esc(t("pic_aria", { label: label(d), title: titleOf(d).replace(/"/g, ""), artist: d.artist }))}"><img src="thumb/${d.name}.webp" alt="" loading="lazy"></button>`).join(""); };
cast(); hang();
$("places").append(...[["", { title: "Everywhere" }], ...Object.entries(stories)].map(([slug, s]) => {
  const b = document.createElement("button"); b.dataset.place = slug; bind(b, () => slug ? placeName(slug, s.title) : t("everywhere")); return b;
}));
const asked = new URLSearchParams(location.search).get("story") || "";
place(Object.hasOwn(stories, asked) ? asked : "");
$("places").onclick = (e) => { const b = e.target.closest("button"); if (b) { place(b.dataset.place); deal(); } };
readMine();
readTally().then((got) => { tally = got?.recordings || {}; if (state !== "asleep" || cameFrom) return; const n = live.length; cast(); if (live.length !== n) hang(); });
$("pictures").onclick = (e) => { const b = e.target.closest("button"); if (b) view(byName[b.dataset.name], b); };

for (const b of document.querySelectorAll("[data-play]")) b.onclick = async () => {
  wake();
  document.querySelectorAll("[data-play].on").forEach((o) => o.classList.remove("on"));
  b.classList.add("on");
  const seconds = await play(byName[b.dataset.play] ? best(byName[b.dataset.play]) : b.dataset.play);
  setTimeout(() => b.classList.remove("on"), seconds * 1000);
};

const link = (href, text) => { const a = document.createElement("a"); a.href = href; a.textContent = text; return a; };
const credits = () => {
  const crew = (list) => { const f = new DocumentFragment(); f.append(...list.flatMap((r, i) => [i ? t("comma") : "", link(r.url || `https://freesound.org/people/${r.author}/sounds/${r.id}/`, r.author)])); return f; };
  $("credits").replaceChildren(...everything.map((d) => {
    const li = document.createElement("li"), args = { label: label(d), people: "{people}" };
    if (d.artist) { const c = document.createElement("cite"); c.append(link(d.page, titleOf(d))); li.append(...nodes(t("credit_painted", { ...args, artist: d.artist, year: yearText(d.year), cite: "{cite}" }), { cite: c, people: crew(d.recordings) })); }
    else li.append(...nodes(t("credit_plain", args), { people: crew(d.recordings) }));
    return li;
  }));
  const list = new DocumentFragment();
  list.append(...Object.values(extra).flatMap((r, i) => [i ? t("comma") : "", link(r.url, t("credit_by", { title: r.title, author: r.author }))]));
  const more = document.createElement("li");
  more.append(...nodes(t("credit_also", { list: "{list}" }), { list }));
  $("credits").append(more);
};
document.querySelector("footer details").addEventListener("toggle", () => { credits(); onChange(credits); }, { once: true });
for (const e of document.querySelectorAll("[data-counted]:not(.needs)")) e.hidden = !TALLY;

// ---- languages: the page's own words, the picker, and what to redraw when another is chosen ----------------------------------------------------------
// The title is set in huge type: in another language each line is shrunk until it fits.
function fitTitle() {
  const spans = [...$("title").children];
  for (const s of spans) s.style.fontSize = "";
  if (lang === "en") return;
  const wide = innerWidth > innerHeight, room = wide ? [.3, .5] : [.9, .92];      // how much of the width each line may take: the same places the stylesheet puts them
  const ink = (s) => { const r = document.createRange(); r.selectNodeContents(s); return r.getBoundingClientRect().width; };      // the text's own width, whatever box it sits in
  spans.forEach((s, i) => { for (let n = 0; n < 40 && ink(s) > room[i] * innerWidth; n++) s.style.fontSize = `${parseFloat(getComputedStyle(s).fontSize) * .94}px`; });
}
const retile = () => { for (const b of $("tiles").children) (b.querySelector("span") || b).textContent = capital(label(byName[b.dataset.name])); };
apply();
stageEl.append(Object.assign(picker(), { className: "lang stage-lang" }));
document.querySelector("footer").append(picker());
fitTitle(); document.fonts?.ready.then(fitTitle); addEventListener("resize", fitTitle);
onChange(() => { fitTitle(); hang(); needs(); retile(); if (round && ["revealed", "audition"].includes(state)) vote(round); });

if (paint.ok) stageEl.classList.add("gl");
$("paint").addEventListener("webglcontextlost", () => stageEl.classList.remove("gl"));   // the plain picture is underneath
requestAnimationFrame(frame);
if ($("cross").dataset.early) cross();   // tapped before this file had arrived
await showTroll();
(async () => { while (state === "asleep") { await wait(3.5); if (state !== "asleep" || calm.matches) break; peek = .16; await wait(.5); peek = 0; } peek = 0; })();   // he is not as asleep as he looks
