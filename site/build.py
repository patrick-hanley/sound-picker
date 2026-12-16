"""Make the public game's pictures, sounds and credits: site/pictures.json + library.json -> docs/.

Usage: <python with pillow and numpy> site/build.py
Source pictures are site/art-src/<name>.jpg (not in git; each entry's "page" says where it came from).
"""
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ROAR = "650592"      # what the troll on the bridge shouts, so never one of the ten noises
SRC, DOCS = ROOT / "site" / "art-src", ROOT / "docs"


def cut(im, box):
    w, h = im.size
    return im.crop((round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)))


def fit(im, side):
    k = min(1, side / max(im.size))
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if k < 1 else im


def toys():
    """The photograph's white ground becomes transparent, found by flooding in from the edges."""
    im = Image.open(SRC / "toys.jpg").convert("RGB")
    flood = im.copy()
    for xy in [(0, 0), (im.width - 1, 0), (0, im.height - 1), (im.width - 1, im.height - 1), (im.width // 2, 0), (im.width // 2, im.height - 1), (0, im.height // 2), (im.width - 1, im.height // 2)]:
        if min(flood.getpixel(xy)) > 235:
            ImageDraw.floodfill(flood, xy, (255, 0, 255), thresh=34)
    ImageDraw.floodfill(flood, (687, 872), (255, 0, 255), thresh=60)      # the gap under Sage's arm
    scraps = ImageDraw.Draw(flood)                                       # bits of the room behind Dyno
    scraps.polygon([(1194, 196), (1206, 196), (1206, 296), (1181, 317), (1179, 289)], fill=(255, 0, 255))
    scraps.polygon([(1165, 774), (1190, 790), (1190, 860), (1140, 952), (1106, 952), (1106, 930), (1155, 870), (1164, 830)], fill=(255, 0, 255))
    mask = Image.fromarray(np.where((np.asarray(flood) == (255, 0, 255)).all(2), 0, 255).astype("uint8"))
    im.putalpha(mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8)))
    im.save(DOCS / "art" / "toys.webp", quality=86, method=6)


def main():
    pictures = json.loads((ROOT / "site" / "pictures.json").read_text())
    library = json.loads((ROOT / "library.json").read_text())
    for d in ("art", "thumb", "snd"):
        shutil.rmtree(DOCS / d, ignore_errors=True)
        (DOCS / d).mkdir(parents=True)

    def sound(name, id, out):
        shutil.copyfile(ROOT / "library" / f"{name}-{id}.wav", DOCS / "snd" / f"{out}.wav")
        r = library[id]
        return {"title": r["title"], "author": r["author"], "url": r["url"]}

    plays = json.loads((ROOT / "site" / "toys.json").read_text())      # name -> the recording the toys play today

    def recordings(name):
        """Everything worth trying on people: all the kept recordings, and the toys' own if nobody has judged it."""
        found = []
        for id, r in library.items():
            if r["name"] == name and r["verdict"] == "keep" and id != ROAR:
                shutil.copyfile(ROOT / "library" / f"{name}-{id}.wav", DOCS / "snd" / f"{name}-{id}.wav")
                found.append((id, r))
        for wav in sorted((ROOT / "site" / "toy-sounds").glob(f"{name}-*.wav")):
            id = wav.stem.rsplit("-", 1)[1]
            if id not in library:
                shutil.copyfile(wav, DOCS / "snd" / wav.name)
                found.append((id, json.loads(wav.with_suffix(".json").read_text())))
        return [{"id": id, "toy": plays.get(name) == id, "title": r["title"], "author": r["author"], "url": r["url"]} for id, r in found]

    deck = []
    for name, p in pictures.items():
        im = cut(Image.open(SRC / f"{name}.jpg").convert("RGB"), p["crop"])
        fit(im, 1280).save(DOCS / "art" / f"{name}.webp", quality=76, method=6)
        fit(cut(im, p["thumb"]), 560).save(DOCS / "thumb" / f"{name}.webp", quality=74, method=6)
        l, t, r, b = p["crop"]                      # src is marked on the uncropped picture
        src = [round((p["src"][0] - l) / (r - l), 3), round((p["src"][1] - t) / (b - t), 3)]
        deck.append({"name": name, "src": src, "look": p.get("look", src), **{k: p[k] for k in ("label", "title", "artist", "year", "radius", "fx", "page")},
                     "ratio": round(im.width / im.height, 3), "recordings": recordings(name)})
    extra = {out: sound(n, i, out) for out, n, i in [("roar", "troll", ROAR), ("creak", "bridge_creak2", "802593"), ("steps", "footsteps", "459970"),
                                                     ("penny", "penguin_honk", "705839"), ("sage", "candle_flicker", "204531")]}
    hill = Image.open(SRC / "forest_troll.jpg").convert("RGB")
    hill = hill.crop((14, 8, hill.width - 14, hill.height - 14))
    hill.resize((1200, round(1200 * hill.height / hill.width)), Image.LANCZOS).save(DOCS / "art" / "forest_troll.webp", quality=46, method=6)
    asleep = hill.resize((900, round(900 * hill.height / hill.width)), Image.LANCZOS)      # shown until the shader starts: the eye is under bark
    w, h = asleep.size
    lid = asleep.crop((round(.50 * w), round(.33 * h), round(.74 * w), round(.47 * h)))
    soft = Image.new("L", lid.size, 0)
    ImageDraw.Draw(soft).ellipse([lid.width * .14, lid.height * .14, lid.width * .86, lid.height * .86], fill=255)
    asleep.paste(lid, (round(.617 * w - lid.width / 2), round(.513 * h - lid.height / 2)), soft.filter(ImageFilter.GaussianBlur(w * .014)))
    asleep.save(DOCS / "art" / "asleep.webp", quality=42, method=6)
    cut(hill, (.12, .60, .92, .68)).resize((900, 130), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.1)).save(DOCS / "art" / "bark.webp", quality=70, method=6)
    cut(hill, (.547, .466, .689, .565)).resize((256, 256), Image.LANCZOS).save(DOCS / "art" / "eye.webp", quality=82, method=6)
    toys()
    (DOCS / "deck.js").write_text("// Written by site/build.py\n" + "".join(f"export const {k} = {json.dumps(v, ensure_ascii=False, indent=1)};\n" for k, v in [("deck", deck), ("extra", extra)]))
    # the counter only accepts answers about these
    (ROOT / "tally" / "recordings.json").write_text(json.dumps({r["id"]: d["name"] for d in deck for r in d["recordings"]}, indent=1) + "\n")
    print(len(deck), "pictures,", sum(len(d["recordings"]) for d in deck), "recordings,", sum(f.stat().st_size for f in DOCS.rglob("*") if f.is_file()) // 1024, "KB in docs")


if __name__ == "__main__":
    main()
