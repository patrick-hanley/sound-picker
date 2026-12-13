import io
import json
import random
import sys
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from picker import SR, Picker, make_choices, prepare  # noqa: E402

SOUNDS = {n: {"label": f"label {n}", "query": n, "seconds": 2.0} for n in ("goat", "cow", "pig", "hen", "owl")}


def tone_wav(seconds=6.0, sr=44100) -> bytes:
    t = np.arange(int(seconds * sr)) / sr
    x = 0.2 * np.sin(2 * np.pi * 440 * t)
    x[int(2 * sr):int(4 * sr)] *= 3   # loud middle
    buf = io.BytesIO()
    sf.write(buf, x.astype("float32"), sr, format="WAV")
    return buf.getvalue()


def cand(id, dl, dur=6.0):
    return {"id": id, "title": f"t{id}", "author": "someone", "duration": dur, "downloads": dl, "mp3": f"https://freesound.org/{id}.mp3"}


@pytest.fixture
def picker(tmp_path):
    (tmp_path / "sounds.json").write_text(json.dumps(SOUNDS))
    (tmp_path / "library.json").write_text("{}")
    fake = {n: [cand(str(100 + i * 10 + k), 50 - k) for k in range(3)] for i, n in enumerate(SOUNDS)}
    fake["goat"].append(cand("999", 99, dur=0.2))   # too short: never a candidate
    return Picker(tmp_path, search_fn=lambda q: fake[q], download_fn=lambda url: tone_wav(),
                  sleep=lambda s: None, rng=random.Random(1))


def test_prepare_length_rate_peak_and_fade_out():
    pcm = prepare(tone_wav(), 3.0)
    assert len(pcm) == 3 * SR
    assert abs(np.abs(pcm).max() / 32767 - 0.7) < 0.01
    quarter = len(pcm) // 4
    assert np.abs(pcm[-quarter // 2:]).mean() < 0.3 * np.abs(pcm[quarter:2 * quarter]).mean()


def test_prepare_keeps_whole_recording_when_shorter():
    assert len(prepare(tone_wav(2.0), 5.0)) == 2 * SR


def test_choices_four_distinct_with_answer():
    for seed in range(20):
        ch = make_choices("goat", SOUNDS, random.Random(seed))
        assert len(ch) == 4 and len({c["name"] for c in ch}) == 4 and len({c["label"] for c in ch}) == 4
        assert "goat" in {c["name"] for c in ch}


def test_keep_writes_wav_and_record_then_skip_removes_it(picker):
    nxt = picker.next(only="goat")
    id = nxt["id"]
    picker.rate(id, "keep", "goat", 3.0)
    wav = picker.root / "library" / f"goat-{id}.wav"
    data, sr = sf.read(wav)
    assert sr == SR and len(data) == 3 * SR
    assert picker.library_records()[id]["verdict"] == "keep"
    picker.rate(id, "skip", "cow", 3.0)
    assert not wav.exists()
    recs = picker.library_records()
    assert len(recs) == 1 and recs[id]["verdict"] == "skip" and recs[id]["guess"] == "cow"


def test_keep_at_new_length_rewrites_wav(picker):
    id = picker.next(only="goat")["id"]
    picker.rate(id, "keep", None, 2.0)
    picker.rate(id, "keep", None, 4.5)
    data, _ = sf.read(picker.root / "library" / f"goat-{id}.wav")
    assert len(data) == int(4.5 * SR)
    assert len(list((picker.root / "library").glob("*.wav"))) == 1
    assert picker.library()["with_keep"] == 1


def test_next_never_returns_judged_and_offers_kept_names_last(picker):
    seen = set()
    for _ in range(40):
        nxt = picker.next()
        if nxt.get("done"):
            break
        assert nxt["id"] not in seen
        seen.add(nxt["id"])
        assert nxt["answer"] in {c["name"] for c in nxt["choices"]}
        picker.rate(nxt["id"], "keep" if nxt["answer"] == "goat" else "bad", None, 2.0)
        if nxt["answer"] == "goat" and len(seen) < 13:
            assert all(picker.next()["answer"] != "goat" for _ in range(10))   # other sounds still have no pick
    # every candidate of every name judged; goat kept more than once
    assert picker.next() == {"done": True}
    lib = picker.library()
    assert len([k for k in lib["kept"] if k["name"] == "goat"]) == 3 and lib["with_keep"] == 1
    assert "999" not in seen


def test_failed_search_tries_another_name(tmp_path):
    (tmp_path / "sounds.json").write_text(json.dumps(SOUNDS))

    def flaky(q):
        if q != "owl":
            raise OSError("down")
        return [cand("7", 1)]
    p = Picker(tmp_path, search_fn=flaky, download_fn=lambda u: tone_wav(), sleep=lambda s: None)
    assert p.next()["answer"] == "owl"


def test_add_sound_rejects_duplicates_and_empty(picker):
    assert picker.add_sound("A Big Frog", None) == "a_big_frog"
    assert picker.sounds()["a_big_frog"]["query"] == "A Big Frog"
    with pytest.raises(ValueError):
        picker.add_sound("a big frog", "x")
    with pytest.raises(ValueError):
        picker.add_sound("  ", None)
