"""The public game speaks 16 languages from one table each (site/i18n/<xx>.json -> docs/lang/<xx>.js). English must stay as it was."""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "site"))
import i18n  # noqa: E402
import sounds  # noqa: E402

EN = i18n.load("en")["ui"]
OTHERS = [lang for lang in i18n.LANGS if lang != "en"]
MARKS = re.compile(r"\[/?(?:a|cite)\]")


def has(key: str) -> bool:
    return key in EN or f"{key}_other" in EN


def test_sixteen_languages():
    assert len(i18n.LANGS) == 16 and len(set(i18n.LANGS)) == 16
    assert sorted(re.findall(r'\["(\w\w)", "', (ROOT / "docs" / "i18n.js").read_text())) == sorted(i18n.LANGS)      # the picker offers the same


@pytest.mark.parametrize("lang", OTHERS)
def test_a_table_is_clean_and_whole(lang):
    table = i18n.load(lang)
    sounds_json = i18n.json.loads((ROOT / "sounds.json").read_text())
    assert i18n.check(lang, table, i18n.load("en"), set(sounds_json), set(i18n.places()), set(i18n.json.loads((ROOT / "site" / "pictures.json").read_text()))) == []
    mine = table["ui"]
    missing = [k for k in EN if k not in mine and not (k.endswith("_one") and k[:-4] + "_other" in mine)]
    assert missing == []
    assert set(table["places"]) == set(i18n.places())
    assert set(table["pictures"]) == set(i18n.json.loads((ROOT / "site" / "pictures.json").read_text()))
    assert set(table["noises"]) == set(sounds_json)      # every noise has a name here, so none falls back to English


def test_languages_that_count_in_more_than_two_ways_say_so():
    for key in ("needs", "c_player", "times", "likes"):
        assert {f"{key}_{c}" for c in ("zero", "one", "two", "few", "many", "other")} <= set(i18n.load("ar")["ui"])
        assert {f"{key}_{c}" for c in ("one", "few", "many", "other")} <= set(i18n.load("ru")["ui"])


@pytest.mark.parametrize("lang", i18n.LANGS)
def test_generated_file_is_current(lang):
    assert (ROOT / "docs" / "lang" / f"{lang}.js").read_text() == i18n.render(lang, i18n.load(lang))


class Words(HTMLParser):
    """What each element with data-t says in the page, as the English reader sees it."""

    def __init__(self):
        super().__init__()
        self.found, self.stack = [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        for attr, kind in (("data-t-aria", "aria-label"), ("data-t-alt", "alt"), ("data-t-content", "content")):
            if attr in a:
                self.found.append((a[attr], a.get(kind, ""), kind))
        self.stack.append([a.get("data-t"), ""])

    def handle_data(self, data):
        for item in self.stack:
            if item[0]:
                item[1] += data

    def handle_endtag(self, tag):
        key, text = self.stack.pop()
        if key:
            self.found.append((key, text, "text"))


@pytest.mark.parametrize("page", ["index.html", "results.html"])
def test_the_pages_english_is_the_tables_english(page):
    parser = Words()
    parser.feed((ROOT / "docs" / page).read_text())
    assert parser.found
    for key, shown, kind in parser.found:
        assert key in EN, key
        assert " ".join(shown.split()) == " ".join(MARKS.sub("", EN[key]).split()), (key, kind)


def test_the_code_asks_only_for_words_that_exist():
    asked = set()
    for name in ("game.js", "results.js"):
        asked |= set(re.findall(r'\bt\("(\w+)"', (ROOT / "docs" / name).read_text()))
    asked |= {"language", "right", "wrong", "year_about", "year_before", "year_by", "farewell_all", "farewell_high", "farewell_mid", "farewell_low", "next", "next_last", "next_wall", "next_missing", "next_bridge",
              "share", "share_copied", "share_failed", "round_picture", "round_words", "should", "should_need", "should_take", "heard_some_from", "heard_all_from", "heard_new", "heard_nearly"}
    assert {k for k in asked if not has(k)} == set()
    pages = "".join((ROOT / "docs" / p).read_text() for p in ("index.html", "results.html"))
    assert {k for k in re.findall(r'data-t(?:-\w+)?="(\w+)"', pages) if not has(k)} == set()


def test_every_word_of_a_noise_is_in_the_pipeline():
    assert i18n.places().keys() >= {"around-the-world", "the-orchestra", "peter-and-the-wolf"}
    assert "Around the World" in i18n.places().values()


def test_nothing_religious_is_offered_around_the_world():
    world = {"stories": [sounds.WORLD]}
    assert sounds.unfit(world, "Call to Prayer, Cairo") and sounds.unfit(world, "Temple ceremony drums") and sounds.unfit(world, "Gregorian chant")
    assert not sounds.unfit(world, "Djembe mid quiet") and not sounds.unfit(world, "Howler Monkeys")      # monkeys are not monks
    assert not sounds.unfit({"stories": ["The Big City"]}, "Church bells ringing")      # a church bell is a city noise
    assert sounds.unfit({"stories": ["The Big City"]}, "something with shit in it")      # the old rule still holds everywhere


def test_the_world_group_is_in_the_wanted_list_with_a_name_and_a_search():
    wanted = i18n.json.loads((ROOT / "sounds.json").read_text())
    world = {n: s for n, s in wanted.items() if sounds.WORLD in s.get("stories", [])}
    assert len(world) >= 50
    assert all(s["label"] and s["query"] for s in world.values())
    kin = i18n.json.loads((ROOT / "site" / "kin.json").read_text())
    assert {n for k in kin for n in k} <= set(wanted)


def test_the_painted_fonts_are_used_only_where_they_have_the_letters():
    ttlib = pytest.importorskip("fontTools.ttLib")
    css = (ROOT / "docs" / "style.css").read_text()
    system = {lang for line in css.splitlines() if "{ --text:" in line for lang in re.findall(r":lang\((\w+)\)", line.split("{")[0])}
    for lang in ("en", "es", "fr", "pt", "de", "id", "sw"):
        assert lang not in system
        text = "".join(v for v in re.findall(r'"([^"]+)"', (ROOT / "docs" / "lang" / f"{lang}.js").read_text().split("noises")[0]))
        have = set(ttlib.TTFont(ROOT / "docs" / "fonts" / "grenze.woff2").getBestCmap())
        assert {c for c in text if ord(c) > 127 and ord(c) not in have and c not in " "} == set(), lang
    assert {"ru", "tr", "vi", "zh", "ja", "ko", "hi", "bn", "ar"} <= system
