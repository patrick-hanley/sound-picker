# Sound picker

**[Play "Who's That on My Bridge?"](https://patrick-hanley.github.io/sound-picker/)**: a hundred-year-old painting of a troll wakes up, roars, and makes you name ten noises. Turn your sound on.

[![A painted troll roaring, one eye glowing, with the words Who's that on my bridge?](docs/share.jpg)](https://patrick-hanley.github.io/sound-picker/)

There are two things in this repository:

- **The public game** in `docs/`, a static page on GitHub Pages. Every noise is one picked here, and every answer is a public-domain picture whose paint moves with its sound.
- **The picker** (the rest), a private tool that runs on your own computer, for choosing sound effects for the [Sentient Toys](https://github.com/patrick-hanley/sentient).

## The public game

- `docs/alive.js` is the WebGL shader that moves the paint; `docs/game.js` is the game and its sound. No libraries, no tracking.
- `site/pictures.json` pairs each noise with a picture: artist, year, source page, and the spot the sound comes from.
- `site/build.py` (needs `pillow` and `numpy`) makes `docs/art`, `docs/thumb`, `docs/snd` and `docs/deck.js` from that list, `library/`, and the original pictures in `site/art-src/`. The originals are not committed; each one's source page is in `pictures.json`.

Try it locally: `python3 -m http.server 8899` in this folder, then open http://127.0.0.1:8899/docs/

### Which noises people get

The game counts how often each recording is named right, and what it is mistaken for: [see the results](https://patrick-hanley.github.io/sound-picker/results.html). Only a browser's first hearing of a recording counts. Each noise rotates through all its kept recordings plus the one the toys play now (`site/toys.json`, `site/toy-sounds/`). After 20 answers, a recording named right less than 60% of the time leaves the game by itself; a picture leaves when all its recordings have. Both numbers are at the top of `tally/worker.js`.

The counter is a Cloudflare Worker that stores three things: a recording, what it was taken for, and how many times. Deploy it from `tally/` with `npx wrangler deploy` (again after `site/build.py` adds a recording). To try it locally, run `npx wrangler dev --port 8787` there and open the game on port 8899.

## The picker

It plays one candidate sound from Freesound, you pick what you think it is from four choices (a blind test of whether it is recognisable), or mark it Bad. After a guess you can drag a length slider, then Keep or Skip. A sound can have several kept recordings; sounds with no pick yet are offered first. Kept sounds are saved as a database another project can import.

### Run

    ~/.local/bin/uv venv --python 3.11 .venv
    ~/.local/bin/uv pip install numpy soundfile pytest
    .venv/bin/python server.py        # optional port argument, default 8765
    .venv/bin/python server.py 8765 0.0.0.0   # also reachable from other devices on the same network (no password)
    open http://127.0.0.1:8765

Keys: 1-4 answer, B bad, Space replay, K keep, S skip. Tests: `.venv/bin/pytest -q` (no network).

### Data files

- `sounds.json`: the wanted list, `name -> {label, query, seconds}`, plus an optional `stories` list (shown after the guess as "Heard in"). Add more from the page.
- `data/candidates.json`: `name -> {query, page, more, items}`. Freesound results are fetched a page at a time, only when every item of a name is judged (up to 5 pages). `python prefetch.py` fetches page 1 for every sound with no record yet.
- `library.json`: the database, one record per judged recording, keyed by Freesound id, with `verdict` of `keep`, `bad` or `skip`, the guess, length, and credit.
- `library/<name>-<id>.wav`: exists only for `keep` records. 16 kHz mono PCM16, exactly what you heard when you kept it.

`data/downloads/` holds cached source mp3s and is not committed.

## License

All sounds are CC0 from Freesound. Credits (title, author, URL) are in `library.json`. The pictures are out of copyright or have no known restrictions; credits are in `site/pictures.json` and on the page. The fonts, Grenze and Grenze Gotisch, are under the SIL Open Font License.
