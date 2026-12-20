"""Make the public game's languages: site/i18n/<xx>.json -> docs/lang/<xx>.js. One table per language; English is the reference.

Usage: python3 site/i18n.py            # check every table, write docs/lang/, print what each language has
       python3 site/i18n.py xx         # the same for one language
A table is {"ui": {key: text or [texts]}, "places": {slug: title}, "pictures": {name: title}, "noises": {name: label}}. A missing key falls back to English in the game,
so a gap is shown, never a blank. English keeps only "ui"; its noise names and places are in sounds.json and docs/noises.js.
Text may hold {placeholders}, which must be the ones English has, and [a]..[/a] or [cite]..[/cite] where English has them.
Plural keys end in _zero, _one, _two, _few, _many or _other (the language's own CLDR categories; _other is required).
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "site" / "i18n", ROOT / "docs" / "lang"
LANGS = "en es zh hi ar fr pt bn ru ja de ko id sw tr vi".split()
CATEGORIES = ("zero", "one", "two", "few", "many", "other")
GAME = 10      # noises a place needs to get its own game: the same rule as site/sounds.py
TOKEN = re.compile(r"\{(\w+)\}|\[/?(?:a|cite)\]")


def slug(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")


def places() -> dict[str, str]:
    """slug -> English title, for every place with a game of its own."""
    sounds = json.loads((ROOT / "sounds.json").read_text())
    titles: dict[str, list] = {}
    for s in sounds.values():
        for t in s.get("stories", []):
            titles.setdefault(t, []).append(1)
    return {slug(t): t for t, v in titles.items() if len(v) >= GAME}


def marks(text: str, plural: bool = False) -> list[str]:
    """The {placeholders} and [a]/[cite] marks in a text; {Label} and {label} count as one."""
    found = sorted(m.group(0).lower() if m.group(1) else m.group(0) for m in TOKEN.finditer(text))
    return [m for m in found if not (plural and m == "{n}")]


def load(lang: str) -> dict:
    return json.loads((SRC / f"{lang}.json").read_text())


def render(lang: str, table: dict) -> str:
    out = {k: table[k] for k in ("ui", "places", "pictures", "noises") if k in table}
    return f"// Written by site/i18n.py from site/i18n/{lang}.json\nexport default {json.dumps(out, ensure_ascii=False, separators=(',', ':'))};\n"


def check(lang: str, table: dict, english: dict, names: set[str], slugs: set[str], pictures: set[str] = frozenset()) -> list[str]:
    """What is wrong with a table: unknown keys, changed placeholders, strings that are not text."""
    problems, ui = [], english["ui"]
    for key, value in table.get("ui", {}).items():
        base = key
        m = re.fullmatch(r"(.+)_(" + "|".join(CATEGORIES) + ")", key)
        if key not in ui and m and f"{m.group(1)}_other" in ui:
            base = f"{m.group(1)}_other"
        if base not in ui:
            problems.append(f"ui.{key}: no such key in English")
            continue
        texts, original = (value if isinstance(value, list) else [value]), ui[base]
        if isinstance(original, list) != isinstance(value, list) or not all(isinstance(x, str) and (x.strip() or key == "join") for x in texts):
            problems.append(f"ui.{key}: should be {'a list of texts' if isinstance(original, list) else 'one text'}")
            continue
        plural = base != key or f"{key}_other" in ui
        for x in texts:
            have = set(marks(x, plural))
            for o in (original if isinstance(original, list) else [original]):
                want = set(marks(o, plural))
                if plural:      # a form may leave {n} out: "once"
                    want |= {m for k, v in ui.items() if k.startswith(base[:-5] + "_") for m in marks(v, True)}
                    if have - want:
                        problems.append(f"ui.{key}: {sorted(have - want)} is not in the English")
                elif have != want:
                    problems.append(f"ui.{key}: has {sorted(have)}, English has {sorted(want)}")
    for key in table.get("places", {}):
        if key not in slugs:
            problems.append(f"places.{key}: no such place")
    for key in table.get("pictures", {}):
        if key not in pictures:
            problems.append(f"pictures.{key}: no such picture")
    for key, value in table.get("noises", {}).items():
        if key not in names:
            problems.append(f"noises.{key}: no such noise")
        elif not isinstance(value, str) or not value.strip():
            problems.append(f"noises.{key}: should be a text")
    return problems


def main(only: list[str]):
    english, sounds, slugs = load("en"), json.loads((ROOT / "sounds.json").read_text()), places()
    OUT.mkdir(exist_ok=True)
    bad = 0
    print(f"{'':4}{'ui':>10}{'places':>10}{'pictures':>10}{'noises':>10}")
    for lang in only or LANGS:
        table = load(lang) if (SRC / f"{lang}.json").exists() else {}
        problems = check(lang, table, english, set(sounds), set(slugs), set(json.loads((ROOT / "site" / "pictures.json").read_text())))
        bad += len(problems)
        mine = table.get("ui", {})
        covered = sum(1 for k in english["ui"] if k in mine or (k.endswith("_one") and k[:-4] + "_other" in mine))      # a language with no singular has no _one
        have = {"ui": covered, "places": len(table.get("places", {})), "pictures": len(table.get("pictures", {})), "noises": len(table.get("noises", {}))}
        print(f"{lang:4}{have['ui']:>5}/{len(english['ui']):<4}{have['places']:>5}/{len(slugs):<4}{have['pictures']:>5}/29  {have['noises']:>5}/{len(sounds):<4}")
        for p in problems[:12]:
            print("   !", p)
        if len(problems) > 12:
            print(f"   ! and {len(problems) - 12} more")
        (OUT / f"{lang}.js").write_text(render(lang, table))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main(sys.argv[1:])
