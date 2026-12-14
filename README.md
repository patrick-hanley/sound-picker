# Sound picker

A small local guessing game for choosing sound effects. It plays one candidate sound from Freesound, you pick what you think it is from four choices (a blind test of whether it is recognisable), or mark it Bad. After a guess you can drag a length slider, then Keep or Skip. A sound can have several kept recordings; sounds with no pick yet are offered first. Kept sounds are saved as a database another project can import.

## Run

    ~/.local/bin/uv venv --python 3.11 .venv
    ~/.local/bin/uv pip install numpy soundfile pytest
    .venv/bin/python server.py        # optional port argument, default 8765
    .venv/bin/python server.py 8765 0.0.0.0   # also reachable from other devices on the same network (no password)
    open http://127.0.0.1:8765

Keys: 1-4 answer, B bad, Space replay, K keep, S skip. Tests: `.venv/bin/pytest -q` (no network).

## Data files

- `sounds.json`: the wanted list, `name -> {label, query, seconds}`, plus an optional `stories` list (shown after the guess as "Heard in"). Add more from the page.
- `data/candidates.json`: `name -> {query, page, more, items}`. Freesound results are fetched a page at a time, only when every item of a name is judged (up to 5 pages). `python prefetch.py` fetches page 1 for every sound with no record yet.
- `library.json`: the database, one record per judged recording, keyed by Freesound id, with `verdict` of `keep`, `bad` or `skip`, the guess, length, and credit.
- `library/<name>-<id>.wav`: exists only for `keep` records. 16 kHz mono PCM16, exactly what you heard when you kept it.

`data/downloads/` holds cached source mp3s and is not committed.

## License

All sounds are CC0 from Freesound. Credits (title, author, URL) are in `library.json`.
