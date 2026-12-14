import io
import json
import random
import sys
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from picker import MAX_PAGES, SR, Picker, make_choices, prepare  # noqa: E402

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
    return Picker(tmp_path, search_fn=lambda q, page=1: fake[q] if page == 1 else [], download_fn=lambda url: tone_wav(),
                  sleep=lambda s: None, rng=random.Random(1))


def test_warm_downloads_the_first_unjudged_recording_of_each_sound(picker):
    first = picker.next(only="goat")
    assert picker.warm() >= 1
    assert (picker.dl_dir / f"{first['id']}.mp3").exists()
    assert picker.warm() == 0   # nothing left to fetch until something is judged
    picker.rate(first["id"], "bad", None, 2.0)
    assert picker.warm() == 1   # the next goat recording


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

    def flaky(q, page):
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


def paged(tmp_path, pages, sounds=None):
    """A Picker whose fake search serves pages[query][page - 1] and records each call."""
    (tmp_path / "sounds.json").write_text(json.dumps(sounds or {"goat": SOUNDS["goat"]}))
    calls = []

    def fake(q, page):
        calls.append((q, page))
        rows = pages[q]
        return rows[page - 1] if page <= len(rows) else []
    p = Picker(tmp_path, search_fn=fake, download_fn=lambda u: tone_wav(), sleep=lambda s: None, rng=random.Random(1))
    return p, calls


def test_all_bad_then_next_comes_from_page_two(tmp_path):
    p, calls = paged(tmp_path, {"goat": [[cand("1", 9), cand("2", 8)], [cand("3", 7)]]})
    for _ in range(2):
        p.rate(p.next(only="goat")["id"], "bad", None, 2.0)
    assert calls == [("goat", 1)]
    assert p.next(only="goat")["id"] == "3"
    assert calls == [("goat", 1), ("goat", 2)]


def test_no_more_pages_ends_false_and_next_is_done(tmp_path):
    p, calls = paged(tmp_path, {"goat": [[cand("1", 9)]]})
    p.rate(p.next(only="goat")["id"], "bad", None, 2.0)
    assert p.next(only="goat") == {"done": True}
    rec = json.loads((tmp_path / "data" / "candidates.json").read_text())["goat"]
    assert rec["more"] is False and rec["page"] == 2 and len(rec["items"]) == 1
    n = len(calls)
    assert p.next(only="goat") == {"done": True} and len(calls) == n   # no more searching


def test_pages_stop_at_max_pages(tmp_path):
    p, calls = paged(tmp_path, {"goat": [[cand(str(i), 9)] for i in range(1, 20)]})
    for _ in range(MAX_PAGES):
        p.rate(p.next(only="goat")["id"], "bad", None, 2.0)
    assert p.next(only="goat") == {"done": True}
    assert len(calls) == MAX_PAGES


def test_changed_query_restarts_at_page_one_and_keeps_old_items(tmp_path):
    p, calls = paged(tmp_path, {"goat": [[cand("1", 9)], [cand("2", 8)]], "kid": [[cand("5", 9)]]})
    p.rate(p.next(only="goat")["id"], "bad", None, 2.0)
    p.fetch_more("goat")
    (tmp_path / "sounds.json").write_text(json.dumps({"goat": {**SOUNDS["goat"], "query": "kid"}}))
    assert p.fetch_more("goat") == 1
    assert calls[-1] == ("kid", 1)
    rec = json.loads((tmp_path / "data" / "candidates.json").read_text())["goat"]
    assert rec["query"] == "kid" and rec["page"] == 1
    assert [c["id"] for c in rec["items"]] == ["1", "2", "5"]


def test_failed_search_leaves_record_unchanged(tmp_path):
    p, _ = paged(tmp_path, {"goat": [[cand("1", 9)]]})
    p.fetch_more("goat")
    before = (tmp_path / "data" / "candidates.json").read_text()
    p.search_fn = lambda q, page: (_ for _ in ()).throw(OSError("down"))
    with pytest.raises(OSError):
        p.fetch_more("goat")
    assert (tmp_path / "data" / "candidates.json").read_text() == before


def test_id_returned_for_two_names_is_offered_only_under_the_first(tmp_path):
    two = {n: SOUNDS[n] for n in ("goat", "cow")}
    p, _ = paged(tmp_path, {"goat": [[cand("1", 9)]], "cow": [[cand("1", 9), cand("2", 8)]]}, two)
    p.fetch_more("goat")
    assert p.fetch_more("cow") == 1
    offered = []
    while not (nxt := p.next()).get("done"):
        offered.append((nxt["id"], nxt["answer"]))
        p.rate(nxt["id"], "bad", None, 2.0)
    assert sorted(offered) == [("1", "goat"), ("2", "cow")]


def test_next_returns_stories(tmp_path):
    p, _ = paged(tmp_path, {"goat": [[cand("1", 9)]]},
                 {"goat": {**SOUNDS["goat"], "stories": ["Billy Goats Gruff"]}})
    assert p.next(only="goat")["stories"] == ["Billy Goats Gruff"]
    (tmp_path / "sounds.json").write_text(json.dumps({"goat": SOUNDS["goat"]}))
    assert p.next(only="goat")["stories"] == []
