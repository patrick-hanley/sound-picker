"""Fetch page 1 of Freesound candidates for every wanted sound that has none yet. Usage: python prefetch.py"""
from pathlib import Path

from picker import Picker

picker = Picker(Path(__file__).resolve().parent)
empty = []
for name in picker.sounds():
    if name in picker._load(picker.cands_path):
        continue
    try:
        n = picker.fetch_more(name)
    except Exception as e:  # noqa: BLE001 - skip this name, keep going
        print(f"{name}: failed ({type(e).__name__}: {e})")
        continue
    print(f"{name}: {n} candidates")
    if n == 0:
        empty.append(name)
print("No candidates: " + (", ".join(empty) or "none"))
