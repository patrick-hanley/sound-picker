import { Stage } from "./alive.js";
import { deck, extra } from "./deck.js";
import { count, readTally } from "./tally.js";

const $ = (id) => document.getElementById(id);
const stageEl = $("stage"), paint = new Stage($("paint"));
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const ROUNDS = 10;

// Pictures that would be unfair side by side: one holds the other's animal, or the two noises are near twins.
const TWINS = [["rooster", "donkey", "dog", "hen", "cat"], ["sheep", "hen", "rooster", "goat"], ["troll", "goat", "monster_laugh", "dino_roar"], ["stream", "big_splash", "cauldron", "frog"],
  ["witch_cackle", "cat", "cauldron", "monster_laugh"], ["yawn", "snore_big", "ghost_moan"], ["applause", "trumpet"], ["clock", "trumpet"], ["wolf", "dog", "ghost_moan"], ["troll", "snore_big"]];
const RIGHT = ["Hmph.", "Lucky.", "Grr. Yes.", "You have ears, then.", "Fine.", "Who told you?", "Hmm. Correct."];
const WRONG = ["Ha!", "Wrong!", "No, no, no.", "One board fewer.", "Hee hee. No."];

const FEWEST = 14;   // pictures needed for a fair game, however many noises have failed
const byName = Object.fromEntries(deck.map((d) => [d.name, d]));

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

function load(name) {   // -> { buffer, loudness: 60 values a second, 0 to 1 }
  if (!buffers.has(name)) buffers.set(name, (async () => {
    const r = await fetch(`snd/${name}.wav`);
    if (!r.ok) throw new Error(`no sound ${name}`);
    const buffer = await ctx.decodeAudioData(await r.arrayBuffer());
    const x = buffer.getChannelData(0), n = Math.round(buffer.sampleRate / 60), loudness = new Float32Array(Math.ceil(x.length / n));
    let top = 1e-4;
    for (let i = 0; i < loudness.length; i++) {
      let s = 0; const end = Math.min(x.length, (i + 1) * n);
      for (let j = i * n; j < end; j++) s += x[j] * x[j];
      loudness[i] = Math.sqrt(s / n); top = Math.max(top, loudness[i]);
    }
    for (let i = 0, last = 0; i < loudness.length; i++) { const v = loudness[i] / top; last = v > last ? last + (v - last) * .55 : last + (v - last) * .16; loudness[i] = last; }
    return { buffer, loudness };
  })().catch((e) => { buffers.delete(name); throw e; }));
  return buffers.get(name);
}

// Recordings this browser has already played: only a first hearing is a fair test of a noise.
const heard = new Set((() => { try { return JSON.parse(localStorage.heard || "[]"); } catch { return []; } })());
function remember(name) { heard.add(name); try { localStorage.heard = JSON.stringify([...heard]); } catch { /* private window */ } }

async function play(name, { rate = 1, gain = 1, keep = false } = {}) {
  if (byName[name]) name = byName[name].snd;
  remember(name);
  const ticket = {};
  if (!keep) { stop(); playing = ticket; }
  let s;
  try { s = await load(name); } catch { return 0; }
  if (!keep && playing !== ticket) return 0;   // something newer was asked for while this loaded
  const node = ctx.createBufferSource(), g = ctx.createGain();
  node.buffer = s.buffer; node.playbackRate.value = rate; g.gain.value = gain;
  node.connect(g).connect(out); node.start();
  if (!keep) Object.assign(ticket, { node, rate, loudness: s.loudness, at: ctx.currentTime });
  return s.buffer.duration / rate;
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
const target = { night: 0, eye: 0, focus: null };   // what the troll is easing towards
let peek = 0;

async function showTroll() {
  const img = await picture("art/forest_troll.webp");
  if (!img) return;
  if (target.eye) $("still").src = img.src;
  paint.show(img, HILL());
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
let state = "asleep", queue = [], round = null, results = [], cameFrom = null;
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
function go(next) { state = next; stageEl.dataset.state = next; }
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const capital = (s) => s[0].toUpperCase() + s.slice(1);

async function cross() {
  if (state !== "asleep") return;
  wake(); go("waking");
  load("roar"); load("creak");
  target.focus = FACE();
  await play("steps", { gain: .8 });
  await wait(1.1); play("creak", { gain: .9, keep: true });
  await wait(1.3); target.eye = .5;              // one eye, not pleased
  await wait(.9); await load("roar").catch(() => {});
  target.eye = 1; target.night = 1; $("still").src = "art/forest_troll.webp";
  const rate = .9, t = await play("roar", { rate, gain: 1.25 });
  $("title").className = "one";
  await wait(2.45 / rate); $("title").className = "one two";
  await wait(Math.max(1.6, (t || 5) - 2.45 / rate - .9));
  deal();
  if (cameFrom) { cameFrom.state = "greeting"; return; }   // they wandered off to the wall while he was shouting
  go("greeting"); $("begin").focus({ preventScroll: true });
}

// Which recording stands for each picture, and which pictures are still in. Noises people could not name are out.
let tally = {}, live = deck;
function cast() {
  const share = (r) => tally[r.id] ? tally[r.id].right / tally[r.id].total : 0;
  const best = (d) => Math.max(...d.recordings.map(share));
  for (const d of deck) {
    const standing = d.recordings.filter((r) => !tally[r.id]?.out);
    const need = (r) => (heard.has(`${d.name}-${r.id}`) ? 1e6 : 0) + (tally[r.id]?.total || 0);   // new to this person, then least tried
    const chosen = standing.length ? shuffle(standing).sort((a, b) => need(a) - need(b))[0] : [...d.recordings].sort((a, b) => share(b) - share(a))[0];
    d.snd = `${d.name}-${chosen.id}`; d.id = chosen.id; d.out = !standing.length;
  }
  live = deck.filter((d) => !d.out);
  if (live.length < FEWEST) live = [...live, ...deck.filter((d) => d.out).sort((a, b) => best(b) - best(a)).slice(0, FEWEST - live.length)];
}

function deal() {
  results = [];
  cast();
  queue = shuffle(shuffle(live).sort((a, b) => heard.has(a.snd) - heard.has(b.snd)).slice(0, ROUNDS));
  if (queue[0].name === "troll") queue.reverse();
  $("bridge").innerHTML = "<li></li>".repeat(ROUNDS);
  prepare(queue[0]);
}

function choices(d) {
  const unfair = new Set(TWINS.filter((t) => t.includes(d.name)).flat());
  const others = shuffle(live.filter((o) => o !== d && !unfair.has(o.name)));
  const chosen = [];
  for (const o of others) if (chosen.length < 3 && !chosen.some((c) => TWINS.some((t) => t.includes(c.name) && t.includes(o.name)))) chosen.push(o);
  return shuffle([d, ...chosen]);
}

function prepare(d) {
  if (!d) return;
  d.choices = choices(d);
  load(d.snd).catch(() => {}); picture(`art/${d.name}.webp`); d.choices.forEach((c) => picture(`thumb/${c.name}.webp`));
}

function listen() {
  round = queue[results.length];
  stop();
  $("bridge").children[results.length].className = "now";
  const tiles = $("tiles");
  tiles.className = "";
  tiles.innerHTML = round.choices.map((c) => `<button data-name="${c.name}"><img src="thumb/${c.name}.webp" alt=""><span>${capital(c.label)}</span></button>`).join("");
  void tiles.offsetWidth; tiles.className = "in";
  go("listening");
  $("live").textContent = `Noise ${results.length + 1} of ${ROUNDS}. Which picture made it?`;
  $("eye").focus({ preventScroll: true });
  const d = round;
  d.fresh = !heard.has(d.snd);
  setTimeout(() => state === "listening" && round === d && play(d.name), 550);
  prepare(queue[results.length + 1]);
}

async function answer(tile) {
  if (state !== "listening") return;
  const d = round, right = tile.dataset.name === d.name, from = $("tiles").querySelector(`[data-name="${d.name}"]`).getBoundingClientRect(), box = stageEl.getBoundingClientRect();
  go("revealed");
  results.push(right);
  if (d.fresh) count(d.id, tile.dataset.name);
  $("bridge").children[results.length - 1].className = right ? "safe" : "gone";
  $("verdict").textContent = `${pick(right ? RIGHT : WRONG)} ${right ? capital(d.label) : `That was ${d.label}`}.`;
  credit(d);
  $("next").textContent = results.length < ROUNDS ? "Next noise" : "Off the bridge";
  $("next").hidden = false;
  await showPicture(d);
  if (state !== "revealed" || round !== d) return;   // they were quicker than the picture
  open(from, box);
  play(d.name);
  $("live").textContent = $("verdict").textContent;
  $("next").focus({ preventScroll: true });
}

// the picture grows out of the place it was sitting
function open(from, box) {
  if (calm.matches) return;
  const inset = `inset(${Math.max(0, from.top - box.top)}px ${Math.max(0, box.right - from.right)}px ${Math.max(0, box.bottom - from.bottom)}px ${Math.max(0, from.left - box.left)}px)`;
  for (const el of [$("paint"), $("still")]) el.animate([{ clipPath: inset }, { clipPath: "inset(0px 0px 0px 0px)" }], { duration: 750, easing: "cubic-bezier(.16,1,.3,1)" });
}

function credit(d) { $("credit").innerHTML = ""; const c = document.createElement("cite"); c.textContent = d.title; $("credit").append(c, `, ${d.artist}, ${d.year}`); }

async function finish() {
  const n = results.filter(Boolean).length;
  stop(); target.eye = 1; await showTroll();
  $("share").textContent = "Dare a friend";
  paint.p.focus = FACE(); paint.p.night = 1; paint.p.eye = 1; target.focus = FACE(); target.eye = 1; target.night = 1;
  $("score").textContent = `${n} of ${ROUNDS}`;
  $("farewell").textContent = n === ROUNDS ? "Nobody gets all ten. Run along, before I change my mind." : n >= 7 ? "Oh, all right. Over you go." : n >= 4 ? "Mind the holes." : "I'll wait for your bigger brother.";
  go("ended"); $("ended").focus({ preventScroll: true });
  play("troll", { rate: .9 });
}

async function share() {
  const n = results.filter(Boolean).length;
  const text = `I got ${n} of ${ROUNDS} past the troll.\n${results.map((r) => r ? "🟫" : "🕳️").join("")}\nTurn your sound on.`;
  const url = "https://patrick-hanley.github.io/sound-picker/";
  try {
    if (navigator.share) return await navigator.share({ title: document.title, text, url });
    await navigator.clipboard.writeText(`${text}\n${url}`);
    $("share").textContent = "Copied. Go and paste it";
  } catch (e) { if (e.name !== "AbortError") $("share").textContent = "Could not copy. Share this page's address"; }
}

// ---- looking at one picture from the wall -------------------------------------------------------------------
async function view(d, tile) {
  wake();
  if (cameFrom) return;
  cameFrom = { state, tile, paint: { ...paint.p }, image: paint.image, verdict: $("verdict").textContent, credit: $("credit").innerHTML, next: $("next").textContent };
  const from = tile.getBoundingClientRect();
  $("verdict").textContent = `${capital(d.label)}.`; credit(d); $("next").textContent = "Back to the wall";
  await showPicture(d);
  stageEl.classList.add("open"); document.documentElement.style.overflow = "hidden";
  document.querySelector("main").style.paddingTop = "100svh";
  behind.forEach((e) => { e.inert = true; });
  go("viewing"); open(from, { top: 0, left: 0, right: innerWidth, bottom: innerHeight });
  play(d.name); round = d; $("next").focus({ preventScroll: true });
}

function leave() {
  const c = cameFrom; cameFrom = null; stop();
  behind.forEach((e) => { e.inert = false; });
  stageEl.classList.remove("open"); document.documentElement.style.overflow = ""; document.querySelector("main").style.paddingTop = "";
  $("verdict").textContent = c.verdict; $("credit").innerHTML = c.credit; $("next").textContent = c.next;
  if (c.image) { $("still").src = c.image.src; paint.show(c.image, c.paint); }
  round = queue[results.length - (c.state === "revealed" ? 1 : 0)] || null;
  go(c.state); c.tile.focus({ preventScroll: true });
}

// ---- wiring -----------------------------------------------------------------------------------------------
for (const kind of ["pointerup", "keydown"]) addEventListener(kind, () => { if (ctx && ctx.state !== "running") ctx.resume(); });   // after a phone call or a locked screen
$("cross").onclick = cross;
$("begin").onclick = listen;
$("eye").onclick = () => play(round.name);
$("tiles").onclick = (e) => { const b = e.target.closest("button"); if (b) answer(b); };
$("next").onclick = () => state === "viewing" ? leave() : results.length < ROUNDS ? listen() : finish();
$("again").onclick = () => play(round.name);
$("replay").onclick = () => { deal(); listen(); };
$("share").onclick = share;
$("paint").onclick = () => { if (state === "revealed" || state === "viewing") play(round.name); else if (state === "ended" || state === "greeting") play("roar", { rate: .9 }); };
addEventListener("keydown", (e) => {
  if (state === "viewing" && e.key === "Escape") leave();
  if (state === "listening" && "1234".includes(e.key)) answer($("tiles").children[e.key - 1]);
});

const hang = () => { $("pictures").innerHTML = live.map((d) => `<button data-name="${d.name}" style="--r:${Math.min(1.7, Math.max(.7, d.ratio))}" aria-label="${capital(d.label)}. ${d.title.replace(/"/g, "")}, ${d.artist}"><img src="thumb/${d.name}.webp" alt="" loading="lazy"></button>`).join(""); };
cast(); hang();
readTally().then((t) => { tally = t; if (state !== "asleep" || cameFrom) return; const n = live.length; cast(); if (live.length !== n) hang(); });
$("pictures").onclick = (e) => { const b = e.target.closest("button"); if (b) view(byName[b.dataset.name], b); };

for (const b of document.querySelectorAll("[data-play]")) b.onclick = async () => {
  wake();
  document.querySelectorAll("[data-play].on").forEach((o) => o.classList.remove("on"));
  b.classList.add("on");
  const t = await play(b.dataset.play);
  setTimeout(() => b.classList.remove("on"), t * 1000);
};

const link = (href, text) => { const a = document.createElement("a"); a.href = href; a.textContent = text; return a; };
for (const d of deck) {
  const li = document.createElement("li"), c = document.createElement("cite"); c.append(link(d.page, d.title));
  li.append(`${capital(d.label)}: `, c, `, ${d.artist}, ${d.year}. Recorded by `, ...d.recordings.flatMap((r, i) => [i ? ", " : "", link(r.url, r.author)]), ".");
  $("credits").append(li);
}
const more = document.createElement("li");
more.append("Also heard: ", ...Object.values(extra).flatMap((r, i) => [i ? ", " : "", link(r.url, `${r.title} by ${r.author}`)]), ".");
$("credits").append(more);

if (paint.ok) stageEl.classList.add("gl");
$("paint").addEventListener("webglcontextlost", () => stageEl.classList.remove("gl"));   // the plain picture is underneath
requestAnimationFrame(frame);
if ($("cross").dataset.early) cross();   // tapped before this file had arrived
await showTroll();
(async () => { while (state === "asleep") { await wait(3.5); if (state !== "asleep" || calm.matches) break; peek = .16; await wait(.5); peek = 0; } peek = 0; })();   // he is not as asleep as he looks
