// Counts which noises people can name and like. The counter is in tally/.
const LIVE = "https://whos-that-tally.troll-bridge.workers.dev";
export const TALLY = location.hostname === "127.0.0.1" ? "http://127.0.0.1:8787" : LIVE;

const stored = (key) => { try { return localStorage[key]; } catch { return undefined; } };
const store = (key, value) => { try { localStorage[key] = value; } catch { /* private window */ } };

const asked = new URLSearchParams(location.search).get("me");      // the owner's own link, once per browser
if (asked) { store("owner", asked); const url = new URL(location); url.searchParams.delete("me"); history.replaceState(null, "", url); }
export const owner = asked || stored("owner");

// a random number for this browser, so one person counts once
const player = stored("player") || [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
if (TALLY) store("player", player);

// Recordings this browser has already played: they are not played again while there are new ones.
export const heard = new Set((() => { try { return JSON.parse(stored("heard") || "[]").map((s) => s.split("-").pop()); } catch { return []; } })());
export function remember(id) { heard.add(id); store("heard", JSON.stringify([...heard])); }

export function tell(recording, what) {   // what: { guess } or { opinion, seconds }. The game never waits for it
  if (!TALLY || (navigator.webdriver && TALLY === LIVE)) return;      // test robots would spoil the numbers
  navigator.sendBeacon?.(`${TALLY}/answer`, JSON.stringify({ player, recording, ...what, ...(owner && { key: owner }) }));
}

export async function readTally() {   // -> { players, recordings: { id: { right, total, judged, guesses, likes, bads, liked, out, seconds } } }
  if (!TALLY) return null;
  try { return await (await fetch(TALLY, { signal: AbortSignal.timeout(4000) })).json(); } catch { return null; }
}

export async function readPlayers() {
  if (!TALLY || !owner) return null;
  const r = await fetch(`${TALLY}/players`, { method: "POST", body: owner }).catch(() => null);
  return r?.ok ? r.json() : null;
}
