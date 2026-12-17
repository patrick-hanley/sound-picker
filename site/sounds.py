"""Put recordings into the public game: docs/snd/<id>.mp3, docs/noises.js and tally/recordings.json.

Usage: .venv/bin/python site/sounds.py        # run it again to add more: settled recordings make room for new ones
Every noise gets all the kept recordings, the one the toys play, and TRIAL that nobody has settled yet.
The game's own counts (docs/tally.js LIVE) say which are settled: liked ones join library.json, where the toys get them.
Recordings marked bad in the private picker never go in.
"""
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from picker import UA, Picker, cut, excerpt, slug, wav_bytes  # noqa: E402

TRIAL = 3
TRIAL_STORY = 5      # for noises in a story that has its own game: there are fewer of them, so each needs more recordings
GAME = 10     # noises in one game: a story with fewer has no game of its own
ROAR = "650592"      # what the troll on the bridge shouts, so never one of the noises to name
NOT_FOR_CHILDREN = re.compile(r"f+u+c+k|shit|\bsex|porn|orgasm|\bass\b|bitch|\bguns?\b|suicid|\brape|murder|torture|gore\b|vomit|puke|erotic|nsfw|moan|fart|\bdrunk|\bwhore|penis|\bcum\b|damn|\bhell\b", re.I)
SND, TOYS = ROOT / "docs" / "snd", ROOT / "site" / "toy-sounds"


def tally() -> dict:
    live = re.search(r'LIVE = "(.*?)"', (ROOT / "docs" / "tally.js").read_text()).group(1)
    return json.load(urllib.request.urlopen(urllib.request.Request(live, headers=UA), timeout=30))["recordings"] if live else {}


def settle(picker: Picker, counts: dict) -> list[str]:
    """What the game decided becomes part of the library: a liked recording is kept, at the length people chose. One that is out is marked bad, so the toys drop it too."""
    sounds, library, said = picker.sounds(), picker.library_records(), []
    for id, t in counts.items():
        found = picker.find_candidate(id)
        if id in library:      # judged already: that stands
            continue
        if not found:
            if t["liked"] or t["out"]:
                said.append(f"decided, but not in data/candidates.json: {id}")
            continue
        name, c = found
        if t["liked"]:
            x = excerpt(picker.source(id), min(sounds[name]["seconds"], c["duration"]))      # the same 10 seconds the game cut from
            picker.rate(id, "keep", None, t["seconds"])
            picker.wav_path(name, id).write_bytes(wav_bytes(cut(x, t["seconds"])))
            said.append(f"kept {name} {id}, {t['seconds']} s")
        elif t["out"]:
            picker.rate(id, "bad", None, sounds[name]["seconds"])
            said.append(f"out {name} {id}")
    return said


def main():
    picker = Picker(ROOT)
    counts = tally()
    print("\n".join(settle(picker, counts)))
    sounds, library = picker.sounds(), picker.library_records()
    candidates = json.loads(picker.cands_path.read_text())
    plays = json.loads((ROOT / "site" / "toys.json").read_text())      # name -> the recording the toys play today
    on_toys = {p.stem.rsplit("-", 1)[1]: p for p in TOYS.glob("*.wav")}
    noises, used, failed = {}, set(), []

    def add(name, id, r, seconds):
        out = SND / f"{id}.mp3"
        if not out.exists():
            raw = on_toys[id].read_bytes() if id in on_toys else None
            if raw is None:
                if not (picker.dl_dir / f"{id}.mp3").exists():
                    time.sleep(.5)      # be polite to freesound.org
                raw = picker.source(id)
            x = excerpt(raw, seconds)
            sf.write(out, x * (.7 / (abs(x).max() or 1)), 16000, format="MP3", subtype="MPEG_LAYER_III")
        longest = round(sf.info(str(out)).duration, 1)
        noises[name]["recordings"].append({"id": id, "s": min(round(seconds, 1), longest), "max": longest, "title": r["title"], "author": r["author"],
                                           **({"toy": 1} if plays.get(name) == id else {}), **({"kept": 1} if library.get(id, {}).get("verdict") == "keep" else {})})
        used.add(id)

    told = [t for s in sounds.values() for t in s.get("stories", [])]
    for name, s in sounds.items():
        most = TRIAL_STORY if any(told.count(t) >= GAME for t in s.get("stories", [])) else TRIAL
        noises[name] = {"label": s["label"], "recordings": []}
        for id, r in library.items():
            if r["name"] == name and r["verdict"] == "keep" and id != ROAR:
                add(name, id, r, r["seconds"])
        for id, wav in on_toys.items():
            if wav.stem.rsplit("-", 1)[0] == name and id not in library:
                add(name, id, json.loads(wav.with_suffix(".json").read_text()), sf.info(str(wav)).duration)
        trial = 0
        for c in candidates.get(name, {}).get("items", []):
            t = counts.get(c["id"], {})
            if c["id"] in library or c["id"] in used or t.get("out") or NOT_FOR_CHILDREN.search(c["title"]):
                continue
            if not t.get("liked"):
                if trial == most:
                    continue
                trial += 1
            try:
                add(name, c["id"], c, min(s["seconds"], c["duration"]))
            except Exception as e:  # noqa: BLE001 - one lost recording is not worth stopping for
                failed.append(f"{name} {c['id']}: {type(e).__name__} {e}")
    noises = {n: v for n, v in noises.items() if v["recordings"]}
    for old in SND.glob("*.mp3"):
        if old.stem not in used:
            old.unlink()
    kin = json.loads((ROOT / "site" / "kin.json").read_text())
    unknown = {n for k in kin for n in k} - set(sounds)
    assert not unknown, f"kin.json names no such noise: {unknown}"
    (ROOT / "docs" / "noises.js").write_text("// Written by site/sounds.py\nexport const noises = {\n" + "".join(f" {n}: {json.dumps(v, ensure_ascii=False, separators=(',', ':'))},\n" for n, v in noises.items())
                                             + "};\n// noises too alike to be offered against each other\nexport const kin = " + json.dumps(kin, separators=(",", ":")) + ";\n")
    stories = {}      # the game plays one story's noises alone at ?story=<slug>
    for n in noises:
        for title in sounds[n].get("stories", []):
            stories.setdefault(slug(title).replace("_", "-"), {"title": title, "names": []})["names"].append(n)
    stories = {k: v for k, v in stories.items() if len(v["names"]) >= GAME}
    with (ROOT / "docs" / "noises.js").open("a") as f:
        f.write("export const stories = {\n" + "".join(f" {json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(',', ':'))},\n" for k, v in stories.items()) + "};\n")
    ids = ROOT / "tally" / "recordings.json"      # the counter only takes answers about these; old ones stay so their counts still mean something
    known = json.loads(ids.read_text()) | {r["id"]: n for n, v in noises.items() for r in v["recordings"]}
    ids.write_text(json.dumps(known, indent=1) + "\n")
    print(len(noises), "noises,", sum(len(v["recordings"]) for v in noises.values()), "recordings,", sum(f.stat().st_size for f in SND.glob("*.mp3")) // 1024, "KB")
    print("\n".join(failed))


if __name__ == "__main__":
    main()
