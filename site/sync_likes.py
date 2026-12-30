"""Carry what the game's players like on to the toys and to Storybook Ears, by itself.

launchd runs this every two minutes (com.sound-picker.sync). It asks the live counter what people have said. When there
are likes or bad marks that have not been carried on yet, and nothing has been answered for ten minutes, it:
 1. settles them here (site/sounds.py), redeploys the counter and publishes the game
 2. imports the kept recordings into the toys' repo (a checkout outside ~/Downloads, which launchd cannot read)
 3. copies the toys' sounds and words to Storybook Ears and publishes it
The toys themselves are not touched: putting sounds on them is done by hand when their brain is switched on.
Each repo's tests must pass before it is pushed, and a repo with unsaved changes is left alone.

Usage: .venv/bin/python site/sync_likes.py           # one look at the counter, as launchd does
       .venv/bin/python site/sync_likes.py now       # carry on now, without waiting for quiet
       .venv/bin/python site/sync_likes.py status    # say what it knows and do nothing
"""
import fcntl
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HOME = Path.home()
KEPT = HOME / "Library" / "Application Support" / "sound-picker-sync"      # state, lock and the Cloudflare token: not in any repo
TOYS, EARS = HOME / "sentient-sync", HOME / "storybook-ears"
TOYS_BRANCH = "storybook-ears-several-sounds"
QUIET_S = 600
ACCOUNT = "0d364b907834d2993996abe371d18b64"
ENV = {**os.environ, "PATH": f"{HOME}/.local/node/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin", "WRANGLER_HIDE_BANNER": "true"}


def say(*words):
    print(time.strftime("%b %d %H:%M:%S"), *words, flush=True)


def counter() -> dict:
    live = re.search(r'LIVE = "(.*?)"', (ROOT / "docs" / "tally.js").read_text()).group(1)
    return json.load(urllib.request.urlopen(urllib.request.Request(live, headers={"User-Agent": "sound-picker-sync"}), timeout=30))["recordings"]


def prints(recordings: dict) -> tuple[str, str]:
    """(anything answered at all, what people think): the first changes with every answer, the second only with a like or a bad mark."""
    h = lambda x: hashlib.sha256(json.dumps(x, sort_keys=True).encode()).hexdigest()[:16]
    return h(recordings), h({id: [r["likes"], r["bads"]] for id, r in recordings.items() if r.get("likes") or r.get("bads")})


def run(where: Path, *cmd: str, env=ENV, timeout=3600) -> str:
    r = subprocess.run(cmd, cwd=where, env=env, capture_output=True, text=True, timeout=timeout)
    if r.returncode:
        raise RuntimeError(f"{' '.join(cmd[:4])} in {where.name}: {(r.stdout + r.stderr)[-600:]}")
    return r.stdout


def clean(repo: Path) -> bool:
    return not run(repo, "git", "status", "--porcelain").strip()


def publish(repo: Path, message: str) -> bool:
    """Commit and push everything changed in this repo. False if nothing changed."""
    if clean(repo):
        return False
    run(repo, "git", "add", "-A")
    run(repo, "git", "commit", "-q", "-m", message)
    run(repo, "git", "push", "-q")
    return True


def carry_on() -> str:
    for repo in (ROOT, EARS, TOYS):
        if not clean(repo):
            raise RuntimeError(f"{repo} has unsaved changes: left alone")
    py, ears_py = str(ROOT / ".venv" / "bin" / "python"), str(EARS / ".venv" / "bin" / "python")
    done = []

    # 1. the game
    out = run(ROOT, py, "-u", "site/sounds.py")
    kept, gone = len(re.findall(r"^kept ", out, re.M)), len(re.findall(r"^out ", out, re.M))
    run(ROOT, py, "-m", "pytest", "-q")
    run(ROOT, "node", "--test", *[str(p) for p in sorted((ROOT / "tally").glob("*.test.js"))])
    token = (KEPT / "cf-token").read_text().strip()
    run(ROOT / "tally", "npx", "--yes", "wrangler@4", "deploy", env={**ENV, "CLOUDFLARE_API_TOKEN": token, "CLOUDFLARE_ACCOUNT_ID": ACCOUNT})
    if publish(ROOT, f"Likes from the game: {kept} kept, {gone} out (automatic)"):
        done.append(f"game: {kept} kept, {gone} out")

    # 2. the toys' repo
    run(TOYS, "git", "pull", "-q", "--ff-only")
    toys_py = str(TOYS / ".venv" / "bin" / "python")
    out = run(TOYS, toys_py, "tools/import_sounds.py", str(ROOT))
    run(TOYS, toys_py, "tools/test_harness.py")
    silent = re.search(r"No story words yet.*", out)
    run(TOYS, "git", "add", "-f", "offline/sfx")      # the toys' .gitignore hides offline/, and the sounds are kept in git all the same
    if publish(TOYS, "Sounds the game's players like (automatic)"):
        done.append("toys' repo: " + out.strip().splitlines()[-1 if not silent else -2])
    if silent:
        done.append(silent.group(0))

    # 3. Storybook Ears
    run(EARS, "git", "pull", "-q", "--ff-only")
    run(EARS, ears_py, "tools/sync.py", str(TOYS))
    run(EARS, "node", "--test")
    run(EARS, ears_py, "-m", "unittest", "tests/test_sync.py")
    if publish(EARS, "Sounds and words from the toys (automatic)"):
        done.append("Storybook Ears published")
    return "; ".join(done) or "nothing changed"


def check() -> str:
    """Can this run reach everything it needs? (launchd's world is smaller than a terminal's.)"""
    for repo in (ROOT, TOYS, EARS):
        run(repo, "git", "push", "--dry-run", "-q")
    run(ROOT, "node", "--version")
    run(ROOT / "tally", "npx", "--yes", "wrangler@4", "whoami", env={**ENV, "CLOUDFLARE_API_TOKEN": (KEPT / "cf-token").read_text().strip(), "CLOUDFLARE_ACCOUNT_ID": ACCOUNT})
    run(TOYS, str(TOYS / ".venv" / "bin" / "python"), "-c", "import webrtcvad, numpy")
    return "can push to all three repos, reach Cloudflare and run the toys' tests"


def main(how: str = ""):
    KEPT.mkdir(parents=True, exist_ok=True)
    if how == "check":
        return say(check())
    lock = open(KEPT / "lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        return      # the last run is still carrying on
    path = KEPT / "state.json"
    state = json.loads(path.read_text()) if path.exists() else {}
    any_answer, opinions = prints(counter())
    now = time.time()
    if how == "status":
        waiting = opinions != state.get("carried")
        return say(f"likes waiting: {'yes' if waiting else 'no'}; last answer {int((now - state.get('at', now)) / 60)} min ago; last run: {state.get('last', 'never')}")
    if any_answer != state.get("seen"):
        state.update(seen=any_answer, at=now)
        path.write_text(json.dumps(state))
        if how != "now":
            return
    if "carried" not in state:      # first look: what is there now is where it starts
        state["carried"] = opinions
        path.write_text(json.dumps(state))
    if opinions == state["carried"] and how != "now":
        return
    if how != "now" and (now - state["at"] < QUIET_S or opinions == state.get("failed")):
        return
    say("carrying on" + (" (asked to)" if how == "now" else ": new likes, and ten quiet minutes"))
    try:
        result = carry_on()
        state.update(carried=opinions, last=f"{time.strftime('%b %d %H:%M')} {result}")
        state.pop("failed", None)
        say(result)
    except Exception as e:      # the same likes are not tried again until something new is said, or it is asked to
        state.update(failed=opinions, last=f"{time.strftime('%b %d %H:%M')} FAILED {e}")
        say("FAILED", e)
    path.write_text(json.dumps(state))


if __name__ == "__main__":
    main(*sys.argv[1:2])
