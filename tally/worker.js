// Counts which noises people name right, like, and can't stand. One row per browser and recording.
import { DurableObject } from "cloudflare:workers";
import recordings from "./recordings.json";
import { judge } from "./judge.js";

const NAMES = new Set(Object.values(recordings));
const ORIGINS = ["https://patrick-hanley.github.io", "http://127.0.0.1:8899"];

export class Tally extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS answers (player TEXT, recording TEXT, guess TEXT, opinion TEXT, seconds REAL, owner INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (player, recording)) WITHOUT ROWID`);
  }
  add(a) {   // the first guess stands; an opinion can be changed
    this.sql.exec(`INSERT INTO answers VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET guess = COALESCE(guess, excluded.guess),
      opinion = COALESCE(excluded.opinion, opinion), seconds = COALESCE(excluded.seconds, seconds), owner = excluded.owner`,
      a.player, a.recording, a.guess ?? null, a.opinion ?? null, a.seconds ?? null, a.owner ? 1 : 0, Date.now());
    this.stale = true;
  }
  results() {   // worked out at most every 10 seconds, however many people ask
    if (!this.kept || (this.stale && Date.now() - this.when > 1e4)) {
      const rows = this.sql.exec("SELECT * FROM answers").toArray();
      this.kept = { recordings: judge(rows, recordings), players: new Set(rows.map((r) => r.player)).size };
      this.when = Date.now(); this.stale = false;
    }
    return this.kept;
  }
  mine(player) {   // this browser is the owner's: so is everything it said. -> what the owner has heard, oldest first
    this.sql.exec("UPDATE answers SET owner = 1 WHERE player = ? AND owner = 0", player);
    this.stale = true;
    return this.sql.exec("SELECT recording FROM answers WHERE owner = 1 ORDER BY at").toArray().map((r) => r.recording);
  }
  players() {
    const rows = this.sql.exec("SELECT * FROM answers").toArray(), people = {};
    for (const r of rows) {
      const p = people[r.player] ??= { first: r.at, last: r.at, answers: 0, right: 0, likes: 0, bads: 0, owner: 0 };
      p.first = Math.min(p.first, r.at); p.last = Math.max(p.last, r.at); p.owner ||= r.owner;
      if (r.guess) { p.answers++; if (r.guess === recordings[r.recording]) p.right++; }
      if (r.opinion === "like") p.likes++; if (r.opinion === "bad") p.bads++;
    }
    return Object.values(people).sort((a, b) => b.last - a.last);
  }
}

function read(text) {   // -> an answer, or null if anything about it is wrong
  let a; try { a = JSON.parse(text); } catch { return null; }
  const { player, recording, guess, opinion, seconds } = a ?? {};
  if (typeof player !== "string" || !/^[0-9a-f]{32}$/.test(player) || typeof recording !== "string" || !Object.hasOwn(recordings, recording)) return null;
  if (guess === undefined && opinion === undefined) return null;
  if (guess !== undefined && !NAMES.has(guess)) return null;
  if (opinion !== undefined && !["like", "bad", ""].includes(opinion)) return null;
  if (opinion === "like" ? !(typeof seconds === "number" && seconds >= .5 && seconds <= 10) : seconds !== undefined) return null;
  return { player, recording, guess, opinion, seconds };
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url), tally = env.TALLY.get(env.TALLY.idFromName("answers"));
    const reply = (body, status = 200, more = {}) => new Response(body, { status, headers: { "Access-Control-Allow-Origin": "*", ...more } });
    const json = (value, more) => reply(JSON.stringify(value), 200, { "Content-Type": "application/json", ...more });
    if (request.method === "GET" && pathname === "/") return json(await tally.results(), { "Cache-Control": "max-age=10" });
    if (request.method !== "POST") return reply("", 404);
    if (!ORIGINS.includes(request.headers.get("Origin"))) return reply("", 403);
    const { success } = await env.LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "local" });      // the address is used here and never kept
    if (!success) return reply("", 429);
    const text = (await request.text()).slice(0, 400);
    const owner = (key) => Boolean(env.OWNER_KEY) && key === env.OWNER_KEY;
    if (pathname === "/players") return owner(text) ? json(await tally.players(), { "Cache-Control": "no-store" }) : reply("", 403);
    if (pathname === "/mine") {
      let a; try { a = JSON.parse(text); } catch { return reply("", 400); }
      if (!owner(a?.key)) return reply("", 403);
      return /^[0-9a-f]{32}$/.test(a.player) ? json(await tally.mine(a.player), { "Cache-Control": "no-store" }) : reply("", 400);
    }
    if (pathname !== "/answer") return reply("", 404);
    const answer = read(text);
    if (!answer) return reply("", 400);
    await tally.add({ ...answer, owner: owner(JSON.parse(text).key) });
    return reply(null, 204);
  },
};
