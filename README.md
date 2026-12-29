# Sound picker

**[Play "Who's That on My Bridge?"](https://patrick-hanley.github.io/sound-picker/)**: a hundred-year-old painting of a troll wakes up, roars, and makes you name ten noises. Turn your sound on.

[![A painted troll roaring, one eye glowing, with the words Who's that on my bridge?](docs/share.jpg)](https://patrick-hanley.github.io/sound-picker/)

There are two things in this repository:

- **The public game** in `docs/`, a static page on GitHub Pages. Every noise is one picked here, and every answer is a public-domain picture whose paint moves with its sound.
- **The picker** (the rest), a private tool that runs on your own computer, for choosing sound effects for the [Sentient Toys](https://github.com/patrick-hanley/sentient).

## The public game

- `docs/alive.js` is the WebGL shader that moves the paint; `docs/game.js` is the game and its sound. No libraries, no tracking.
- `site/pictures.json` pairs each noise with a picture: artist, year, source page, and the spot the sound comes from.
- `site/build.py` (needs `pillow` and `numpy`) makes `docs/art`, `docs/thumb` and `docs/deck.js` from that list and the original pictures in `site/art-src/`. The originals are not committed; each one's source page is in `pictures.json`.
- `site/sounds.py` makes `docs/snd/*.mp3` and `docs/noises.js`: for each of the 556 noises, every kept recording, the one the toys started with, and three nobody has settled yet (five for a story with its own game). Three rounds of a game have pictures; in the rest the troll makes the noise himself and the answers are words. In a story's game it depends on the story. `site/kin.json` lists noises too alike to be offered against each other.

Before a game you choose where its noises come from: everywhere, a story or a place (the ocean, the office, the orchestra). Each has its own address, such as [`?story=peter-and-the-wolf`](https://patrick-hanley.github.io/sound-picker/?story=peter-and-the-wolf). Anything named under `stories` in `sounds.json` gets one when it has ten noises or more. After a game, "Hear the film" mixes its noises into one short scene.

### Languages

The game speaks 16 languages: English, Spanish, Chinese (Simplified), Hindi, Arabic, French, Portuguese, Bengali, Russian, Japanese, German, Korean, Indonesian, Swahili, Turkish and Vietnamese. It picks one from `?lang=xx`, else the choice saved in the browser, else the browser's languages, else English; the globe at the top of the game, and in the footer, changes it, and the page's language and direction (`dir="rtl"` for Arabic) follow.

- `site/i18n/<xx>.json` is the one table for a language: `ui` (every word on the page, from `en.json`), `places` (the menu of places), `pictures` (titles of the paintings; painters keep their names) and `noises` (the answers, by name from `sounds.json`). A missing entry falls back to English. Never edit `docs/lang/` or the words in `docs/*.html` without the table: `python3 site/i18n.py` checks every table (same `{placeholders}`, plural forms the language needs, no unknown keys), writes `docs/lang/<xx>.js` and prints what each language has. The tests check that the English in the pages is the English in the table.
- A new noise needs its name in each table, or it shows in English. The tables are machine-made and have not been read by native speakers.
- The painted fonts hold western European letters only, so Russian, Turkish, Vietnamese and every other script use the reader's own fonts (`docs/style.css`, last section).

### Frog and Toad

A story of 73 noises for the Frog and Toad books: a knock at the door and a big snore, a letter in the letterbox, seeds, a watering can and a fiddle for the garden, a cookie jar, a hawk, a snake and an avalanche, a sled on the snow, a rake in dry leaves, a kite, chattering teeth by the fire. 57 were here already and are shared with other places; 16 are new (a toad, a plop in the pond, an envelope, a seed packet, a watering can, a sled, a hawk, a dragonfly, a raccoon, a cookie jar, a shiver, bed covers, a ladder, a robin, steps on a porch, a clock being wound). Its game is at `?story=frog-and-toad`. The new recordings were chosen by title and no one has listened to them; "shiver", "sled" and "porch_steps" have only one or two each.

### Likes carry themselves on

`site/sync_likes.py` runs every two minutes on Patrick's Mac (launchd, `com.sound-picker.sync`). When the counter has likes or bad marks that have not been carried on, and nobody has answered for ten minutes, it settles them here, redeploys the counter, publishes the game, imports the kept recordings into the toys' repo and republishes Storybook Ears. Tests run before every push. `site/sync_likes.py status` says what it knows; `now` does it without waiting. Its log is `~/Library/Logs/sound-picker-sync.log`. Putting sounds on the toys themselves is still done by hand.

### My Neighbor Totoro

A story of 91 noises for reading Totoro: rain on an umbrella at the bus stop, a big snore and a roar, soot sprites scurrying, an acorn dropping, an ocarina in the tree at night, cicadas, frogs, a hand pump, a bath, an old truck and a bus pulling up. 76 were here already and are shared with other places; 15 are new (rain on an umbrella, an umbrella opening, an acorn, an ocarina, little feet scurrying, a spinning top, a bus, a sliding door, wind in the trees, husking corn, a crunchy bite of cucumber, an old truck, sandals, a bucket of water, dialling an old telephone). Its game is at `?story=my-neighbor-totoro`. None of the film's music is here: it is under copyright, and every recording in the game is CC0. The new recordings were chosen by title and no one has listened to them.

### Around the World

A place of 57 noises a child in another part of the world hears: instruments (djembe, mbira, tabla, bansuri, erhu, guzheng, koto, taiko, shamisen, gamelan, oud, darbuka, ney, charango, berimbau, alphorn, balalaika, and the sitar, didgeridoo, steel drum, kalimba and others already here), animals (kookaburra, howler monkeys, hyena, camel, yak, llama, peacock, cicadas, gecko, hippo, water buffalo) and everyday sounds (monsoon rain, a tuk-tuk, a street market, a fishing boat, wooden clogs, a hand pump, a mortar and pestle, a wok, a kite). It is the story "Around the World" in `sounds.json`, so it has its own game at `?story=around-the-world`. Nothing religious and nothing that mocks a people: `site/sounds.py` drops recordings whose titles mention prayer, worship, temples and the like (`RELIGIOUS`), and an `"avoid"` pattern on a noise in `sounds.json` drops titles that are plainly something else. No one has listened to these recordings: the game's own blind test and likes decide which stay, as for every other noise. Still wanted, with nothing yet found on Freesound under CC0: kora, angklung, a rickshaw bell.

Try it locally: `python3 -m http.server 8899` in this folder, then open http://127.0.0.1:8899/docs/

### What players decide

A player who can't make a noise out can call it a "Bad sound" before guessing: it does not count and another takes its place. After each answer they can say "I like it" or "It's bad", and drag the length (up to 10 s). [See the results](https://patrick-hanley.github.io/sound-picker/results.html).

- **Liked:** two people like a recording and fewer call it bad, or the owner likes it.
- **Out:** two people call it bad and no more than that like it, or the owner calls it bad, or fewer than 60% of its first 20 listeners can name it.
- The numbers are at the top of `tally/judge.js`.

A person is a browser: a random number kept in it. Names and addresses are not stored. The same browser gets recordings it has not heard before, until it has heard them all. Noises the toys have no liked recording of come first (`site/first.json` names the most urgent), then those it heard longest ago. "Help the toys" plays the recordings of one missing noise side by side. All of the owner's browsers count as one. The owner opens the game once with `?me=<key>` to be recognised; that browser also sees a list of players on the results page.

To move on: run `.venv/bin/python site/sounds.py` (liked recordings join `library.json`, settled ones make room for new ones), deploy the counter again, push, then run `tools/import_sounds.py` in the [toys' repository](https://github.com/patrick-hanley/sentient).

The counter is a Cloudflare Worker. Deploy it from `tally/` with `npx wrangler deploy`, and set the owner's key with `npx wrangler secret put OWNER_KEY`. To try it locally, run `npx wrangler dev --port 8787` there and open the game on port 8899. Tests: `node --test tally/*.test.js`.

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
