// Counts which noises people name right. It stores three things: a recording, what it was taken for, how many times.
import { DurableObject } from "cloudflare:workers";
import recordings from "./recordings.json";

const ENOUGH = 20;      // first hearings before a recording is judged
const PASS = .6;        // right less often than this, and it is out of the game
const NAMES = new Set(Object.values(recordings));
const ORIGINS = ["https://patrick-hanley.github.io", "http://127.0.0.1:8899"];

export class Tally extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS guesses (recording TEXT, guess TEXT, n INTEGER NOT NULL, PRIMARY KEY (recording, guess)) WITHOUT ROWID");
  }
  add(recording, guess) {
    this.ctx.storage.sql.exec("INSERT INTO guesses VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1", recording, guess);
  }
  all() { return this.ctx.storage.sql.exec("SELECT recording, guess, n FROM guesses").toArray(); }
}

export function judge(rows) {
  const result = {};
  for (const { recording, guess, n } of rows) {
    const r = result[recording] ??= { right: 0, total: 0, judged: false, out: false, guesses: {} };
    r.guesses[guess] = n; r.total += n;
    if (guess === recordings[recording]) r.right += n;
  }
  for (const r of Object.values(result)) { r.judged = r.total >= ENOUGH; r.out = r.judged && r.right / r.total < PASS; }
  return result;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), tally = env.TALLY.get(env.TALLY.idFromName("guesses"));
    const reply = (body, status = 200, more = {}) => new Response(body, { status, headers: { "Access-Control-Allow-Origin": "*", ...more } });
    if (request.method === "GET" && url.pathname === "/")
      return reply(JSON.stringify(judge(await tally.all())), 200, { "Content-Type": "application/json", "Cache-Control": "max-age=30" });
    if (request.method === "POST" && url.pathname === "/guess") {
      if (!ORIGINS.includes(request.headers.get("Origin"))) return reply("", 403);
      const { success } = await env.LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "local" });
      if (!success) return reply("", 429);
      const [recording, guess, extra] = (await request.text()).slice(0, 80).split(" ");
      if (!Object.hasOwn(recordings, recording) || !NAMES.has(guess) || extra !== undefined) return reply("", 400);
      await tally.add(recording, guess);
      return reply(null, 204);
    }
    return reply("", 404);
  },
};
