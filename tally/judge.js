// What the answers add up to. No Cloudflare in here, so it can be tested with plain node.
export const ENOUGH = 20;      // first hearings before a recording is judged on its name
export const PASS = .6;        // named right less often than this, and it is out of the game
export const LIKES = 2;        // this many people like it: it goes to the toys. This many call it bad: it is out

// rows: one per person and recording, { player, recording, guess, opinion, seconds, owner }
export function judge(rows, names) {
  const result = {};
  for (const { recording, guess, opinion, seconds, owner } of rows) {
    const r = result[recording] ??= { right: 0, total: 0, guesses: {}, likes: 0, bads: 0, lengths: [], word: null };
    if (guess) { r.total++; r.guesses[guess] = (r.guesses[guess] || 0) + 1; if (guess === names[recording]) r.right++; }
    if (opinion === "like") { r.likes++; r.lengths.push(seconds); }
    if (opinion === "bad") r.bads++;
    if (owner && opinion) { r.word = opinion; if (opinion === "like") r.chosen = seconds; }      // the owner's word is final
  }
  for (const r of Object.values(result)) {
    r.judged = r.total >= ENOUGH;
    const unnamed = r.judged && r.right / r.total < PASS;
    const bad = r.word ? r.word === "bad" : r.bads >= LIKES && r.bads >= r.likes;
    r.out = unnamed || bad;
    r.liked = !r.out && (r.word === "like" || (r.likes >= LIKES && r.likes > r.bads));
    r.seconds = r.chosen ?? r.lengths.sort((a, b) => a - b)[r.lengths.length >> 1] ?? null;
    delete r.lengths; delete r.chosen; delete r.word;
  }
  return result;
}
