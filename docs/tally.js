// Anonymous counts of which noises people can name. The counter is in tally/.
const LIVE = "";
export const TALLY = location.hostname === "127.0.0.1" ? "http://127.0.0.1:8787" : LIVE;

export function count(recording, guess) {   // fire and forget: the game never waits for it
  if (!TALLY || (navigator.webdriver && TALLY === LIVE)) return;   // test robots would spoil the numbers
  navigator.sendBeacon?.(`${TALLY}/guess`, `${recording} ${guess}`);
}

export async function readTally() {   // -> { recording id: { right, total, judged, out, guesses: { name: n } } }
  if (!TALLY) return {};
  try { return await (await fetch(TALLY, { signal: AbortSignal.timeout(4000) })).json(); } catch { return {}; }
}
