"""What the public game decides has to reach the library the toys import from."""
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "site"))
import sounds  # noqa: E402
from picker import SR, Picker, cut, excerpt, wav_bytes  # noqa: E402


def tone(seconds, loud_at):
    x = np.full(int(seconds * SR), .01, np.float32)
    x[int(loud_at * SR):int((loud_at + 1) * SR)] = .5
    return wav_bytes((x * 32767).astype("<i2"))


def test_excerpt_holds_the_loud_part_and_cut_finds_it():
    x = excerpt(tone(40, 30), 2)
    assert len(x) == 10 * SR
    assert np.abs(cut(x, 1)[SR // 4:SR // 2]).mean() > 20000


def test_liked_recordings_join_the_library_at_the_chosen_length(tmp_path):
    items = [{"id": str(i), "title": "t", "author": "a", "duration": 20.0, "downloads": 1, "mp3": "x"} for i in range(1, 4)]
    picker = Picker(tmp_path, search_fn=lambda q, page: items if page == 1 else [], download_fn=lambda url: tone(20, 5), sleep=lambda s: None)
    picker.add_sound("an owl", None)
    picker.fetch_more("an_owl")
    picker.rate("3", "bad", None, 2)
    said = {"liked": True, "out": False, "seconds": 4.5}
    counts = {"1": said, "2": {"liked": False, "out": True, "seconds": None}, "3": said}
    sounds.settle(picker, counts)
    library = picker.library_records()
    assert library["1"]["verdict"] == "keep" and library["1"]["seconds"] == 4.5
    assert sf.info(str(picker.wav_path("an_owl", "1"))).duration == 4.5
    assert library["2"]["verdict"] == library["3"]["verdict"] == "bad"      # out of the game, so off the toys; and the private picker's word stands
    before = picker.lib_path.read_bytes()
    sounds.settle(picker, counts)
    assert picker.lib_path.read_bytes() == before
