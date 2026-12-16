"""Sound picker logic: search Freesound, prepare clips, choose the next recording, keep the database.

No HTTP server in here. Callers (server.py) validate request values; this module trusts its inputs.
Downloaded bytes are untrusted: they are only ever decoded as audio.
"""
from __future__ import annotations

import html
import io
import json
import os
import random
import re
import tempfile
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 16000
UA = {"User-Agent": "Mozilla/5.0 (sound-picker)"}
VERDICTS = ("keep", "bad", "skip")
MIN_S, MAX_S = 0.5, 10.0
MAX_PAGES = 5
MAX_SOURCE_S = 90   # longest recording taken as a candidate; ambient sounds (waves, forest) are rarely shorter than 30 s
SEARCH_PAUSE_S = 0.5


# ---- Freesound ---------------------------------------------------------------------------------

def search(query: str, page: int = 1) -> list[dict]:
    """One page of CC0 results from the Freesound search page, most downloaded first."""
    url = "https://freesound.org/search/?" + urllib.parse.urlencode(
        {"q": query, "f": 'license:"Creative Commons 0"', "s": "Downloads", "page": page})
    page = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read().decode("utf8", "replace")
    out = []
    for block in re.findall(r'<div\s+class="bw-player"(.*?)>', page, re.S):
        a = dict(re.findall(r'data-([a-z0-9-]+)="([^"]*)"', block))
        if "mp3" in a and "sound-id" in a:
            out.append({"id": a["sound-id"], "title": html.unescape(a.get("title", "")),
                        "author": html.unescape(a.get("username", "")),
                        "duration": float(a.get("duration") or 0),
                        "downloads": int(a.get("num-downloads") or 0),
                        "mp3": a["mp3"].replace("-lq.mp3", "-hq.mp3")})
    return out


def download(url: str) -> bytes:
    host = urllib.parse.urlparse(url)
    if host.scheme != "https" or not (host.hostname or "").endswith("freesound.org"):
        raise ValueError(f"refusing to download from {url!r}")
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()


# ---- audio -------------------------------------------------------------------------------------

def clamp_seconds(seconds: float) -> float:
    return min(MAX_S, max(MIN_S, float(seconds)))


def decode(raw: bytes) -> np.ndarray:
    """Any recording as 16 kHz mono float."""
    x, sr = sf.read(io.BytesIO(raw), dtype="float32", always_2d=True)
    x = x.mean(axis=1)
    if sr != SR:
        n = int(round(len(x) * SR / sr))
        x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)
    return x


def loudest(x: np.ndarray, seconds: float) -> int:
    """Where the loudest stretch of `seconds` starts."""
    keep = int(round(seconds * SR))
    if len(x) <= keep:
        return 0
    energy = np.concatenate([[0.0], np.cumsum(x.astype(np.float64) ** 2)])   # running sum: fast on long recordings
    return int(np.argmax(energy[keep:] - energy[:-keep]))


def excerpt(raw: bytes, seconds: float) -> np.ndarray:
    """Up to MAX_S around the loudest `seconds`, uncut: what the public game's length slider can reach."""
    x, most = decode(raw), int(MAX_S * SR)
    if len(x) > most:
        spare = most - int(round(seconds * SR))
        start = min(max(0, loudest(x, seconds) - spare // 4), len(x) - most)
        x = x[start:start + most]
    return x


def prepare(raw: bytes, seconds: float) -> np.ndarray:
    return cut(decode(raw), seconds)


def cut(x: np.ndarray, seconds: float) -> np.ndarray:
    """PCM16: the loudest window of `seconds`, edge fades, a long fade-out, peak 0.7. docs/game.js does the same."""
    start = loudest(x, seconds)
    x = x[start:start + int(round(seconds * SR))].copy()
    fade = min(int(0.03 * SR), len(x) // 4)
    if fade:
        ramp = np.linspace(0, 1, fade, dtype=np.float32)
        x[:fade] *= ramp
        x[-fade:] *= ramp[::-1]
    n = min(len(x) // 3, SR)   # a gentle fade over the last third (at most 1 s)
    if n:
        x[-n:] *= np.linspace(1, 0, n, dtype=np.float32) ** 2
    peak = float(np.abs(x).max()) or 1.0
    return (x * (0.7 / peak) * 32767).astype("<i2")


def wav_bytes(pcm: np.ndarray) -> bytes:
    buf = io.BytesIO()
    sf.write(buf, pcm, SR, format="WAV", subtype="PCM_16")
    return buf.getvalue()


# ---- choices -----------------------------------------------------------------------------------

def make_choices(answer: str, sounds: dict, rng: random.Random | None = None) -> list[dict]:
    """Four shuffled choices: the answer and three other wanted sounds with different labels."""
    rng = rng or random
    others, seen = [], {sounds[answer]["label"]}
    pool = [n for n in sounds if n != answer]
    rng.shuffle(pool)
    for n in pool:
        if sounds[n]["label"] not in seen:
            seen.add(sounds[n]["label"])
            others.append(n)
        if len(others) == 3:
            break
    names = [answer, *others]
    rng.shuffle(names)
    return [{"name": n, "label": sounds[n]["label"]} for n in names]


def slug(label: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")


def _write_atomic(path: Path, data: bytes) -> None:
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.name + ".")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    except BaseException:
        os.unlink(tmp)
        raise


# ---- the picker --------------------------------------------------------------------------------

class Picker:
    def __init__(self, root: Path, search_fn=search, download_fn=download, sleep=time.sleep, rng=None):
        self.root = Path(root)
        self.search_fn, self.download_fn, self.sleep = search_fn, download_fn, sleep
        self.rng = rng or random.Random()
        self.sounds_path = self.root / "sounds.json"
        self.cands_path = self.root / "data" / "candidates.json"
        self.lib_path = self.root / "library.json"
        self.dl_dir = self.root / "data" / "downloads"
        self.wav_dir = self.root / "library"
        self._last_search = 0.0
        self._fetch_lock = threading.Lock()   # one search-and-save of candidates.json at a time
        self._lock = threading.Lock()   # one writer of library.json / sounds.json at a time
        for d in (self.cands_path.parent, self.dl_dir, self.wav_dir):
            d.mkdir(parents=True, exist_ok=True)

    # data files
    def _load(self, path: Path) -> dict:
        return json.loads(path.read_text()) if path.exists() else {}

    def _save(self, path: Path, data: dict) -> None:
        _write_atomic(path, (json.dumps(data, indent=1, ensure_ascii=False) + "\n").encode())

    def sounds(self) -> dict:
        return self._load(self.sounds_path)

    def library_records(self) -> dict:
        return self._load(self.lib_path)

    def wav_path(self, name: str, id: str) -> Path:
        return self.wav_dir / f"{name}-{id}.wav"

    # candidates: {name: {"query", "page" (pages fetched, 0 = none), "more", "items"}}
    def fetch_more(self, name: str) -> int:
        """Fetch the next page of results for a name and append the new items. Returns how many were added.

        A changed query in sounds.json starts again at page 1 and keeps the existing items.
        A failed search raises and leaves the record unchanged."""
        with self._fetch_lock:
            query = self.sounds()[name]["query"]
            cache = self._load(self.cands_path)
            rec = cache.get(name) or {"query": query, "page": 0, "more": True, "items": []}
            if rec["query"] != query:
                rec = {"query": query, "page": 0, "more": True, "items": rec["items"]}
            if not rec["more"]:
                return 0
            wait = SEARCH_PAUSE_S - (time.monotonic() - self._last_search)
            if wait > 0:
                self.sleep(wait)
            try:
                raw = self.search_fn(query, rec["page"] + 1)
            finally:
                self._last_search = time.monotonic()
            taken = {c["id"] for r in cache.values() for c in r["items"]}
            new = []
            for r in raw:
                if 0.5 <= r["duration"] <= MAX_SOURCE_S and r["id"] not in taken:
                    taken.add(r["id"])
                    new.append(r)
            rec["items"] = [*rec["items"], *new]
            rec["page"] += 1
            rec["more"] = bool(raw) and rec["page"] < MAX_PAGES
            cache[name] = rec
            self._save(self.cands_path, cache)
            return len(new)

    def find_candidate(self, id: str) -> tuple[str, dict] | None:
        """The first (name, candidate) with this id in the cache."""
        for name, rec in self._load(self.cands_path).items():
            for c in rec["items"]:
                if c["id"] == id:
                    return name, c
        return None

    def _first_unjudged(self, name: str, lib: dict) -> dict | None:
        """The name's first unjudged item, fetching further pages while there is none and more exist."""
        while True:
            rec = self._load(self.cands_path).get(name)
            more = rec is None or rec["more"] or rec["query"] != self.sounds()[name]["query"]
            for c in rec["items"] if rec else []:
                if c["id"] not in lib:
                    return c
            if not more:
                return None
            self.fetch_more(name)

    # next
    def _left(self, sounds: dict, lib: dict) -> int:
        kept = {r["name"] for r in lib.values() if r["verdict"] == "keep"}
        return sum(1 for n in sounds if n not in kept)

    def next(self, only: str | None = None) -> dict:
        sounds, lib = self.sounds(), self.library_records()
        kept = {r["name"] for r in lib.values() if r["verdict"] == "keep"}
        names = [n for n in sounds if only is None or n == only]
        self.rng.shuffle(names)
        names.sort(key=lambda n: n in kept)   # sounds with no pick yet come first; a sound can have several picks
        for name in names:
            try:
                c = self._first_unjudged(name, lib)
            except Exception:  # noqa: BLE001 - a failed search just means try another name
                continue
            if c:
                return {"id": c["id"], "answer": name, "choices": make_choices(name, sounds, self.rng),
                        "seconds": min(sounds[name]["seconds"], c["duration"], MAX_S),
                        "max_seconds": min(MAX_S, c["duration"]),
                        "title": c["title"], "author": c["author"], "left": self._left(sounds, lib),
                        "stories": sounds[name].get("stories", [])}
        return {"done": True}

    # audio
    def source(self, id: str) -> bytes:
        path = self.dl_dir / f"{id}.mp3"
        if not path.exists():
            _name, cand = self.find_candidate(id)
            _write_atomic(path, self.download_fn(cand["mp3"]))
        return path.read_bytes()

    def warm(self) -> int:
        """Download the first unjudged recording of every sound, so a round starts without waiting. Returns how many it fetched."""
        sounds, lib = self.sounds(), self.library_records()
        cands = self._load(self.cands_path)
        fetched = 0
        for name in sounds:
            first = next((c for c in cands.get(name, {}).get("items", []) if c["id"] not in lib), None)
            if first and not (self.dl_dir / f"{first['id']}.mp3").exists():
                try:
                    self.source(first["id"])
                    fetched += 1
                except Exception:  # noqa: BLE001 - a failed download is retried on the next pass or when the clip is asked for
                    pass
        return fetched

    def clip(self, id: str, seconds: float) -> bytes:
        return wav_bytes(prepare(self.source(id), clamp_seconds(seconds)))

    # rating: the single operation that writes or deletes the wav
    def rate(self, id: str, verdict: str, guess: str | None, seconds: float) -> None:
        with self._lock:
            self._rate(id, verdict, guess, seconds)

    def _rate(self, id: str, verdict: str, guess: str | None, seconds: float) -> None:
        name, cand = self.find_candidate(id)
        sounds = self.sounds()
        seconds = clamp_seconds(seconds)
        wav = self.wav_path(name, id)
        if verdict == "keep":
            _write_atomic(wav, wav_bytes(prepare(self.source(id), seconds)))
        elif wav.exists():
            wav.unlink()
        lib = self.library_records()
        lib[id] = {"name": name, "verdict": verdict, "guess": guess, "seconds": seconds,
                   "desc": sounds[name]["label"], "query": sounds[name]["query"],
                   "title": cand["title"], "author": cand["author"], "license": "CC0 1.0",
                   "url": f"https://freesound.org/people/{cand['author']}/sounds/{id}/",
                   "at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
        self._save(self.lib_path, lib)

    def library(self) -> dict:
        sounds, lib = self.sounds(), self.library_records()
        kept = sorted(((i, r) for i, r in lib.items() if r["verdict"] == "keep"), key=lambda p: p[1]["at"], reverse=True)
        return {"kept": [{"id": i, **r} for i, r in kept], "wanted": len(sounds),
                "with_keep": len({r["name"] for _i, r in kept}), "judged": len(lib)}

    def add_sound(self, label: str, query: str | None) -> str:
        with self._lock:
            return self._add_sound(label, query)

    def _add_sound(self, label: str, query: str | None) -> str:
        sounds = self.sounds()
        label = label.strip()
        name = slug(label)
        if not name or name in sounds:
            raise ValueError("empty or duplicate sound")
        sounds[name] = {"label": label, "query": (query or "").strip() or label, "seconds": 3.0}
        self._save(self.sounds_path, sounds)
        return name
