"""HTTP routes for the sound picker. All validation of request values happens here."""
from __future__ import annotations

import json
import math
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from picker import VERDICTS, Picker

ROOT = Path(__file__).resolve().parent
picker = Picker(ROOT)
warm_now = threading.Event()   # set at start and after every rating: long recordings take up to 20 s to download


def warmer() -> None:
    while True:
        warm_now.wait()
        warm_now.clear()
        picker.warm()


class BadRequest(Exception):
    pass


def valid_id(value) -> str:
    if not isinstance(value, str) or not value.isascii() or not value.isdigit() or not picker.find_candidate(value):
        raise BadRequest("unknown id")
    return value


def valid_seconds(value) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        raise BadRequest("seconds must be a number")
    try:
        x = float(value)
    except ValueError:
        raise BadRequest("seconds must be a number") from None
    if not math.isfinite(x):
        raise BadRequest("seconds must be a number")
    return x


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    def send(self, status: int, body: bytes, ctype: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def json(self, obj, status: int = 200) -> None:
        self.send(status, json.dumps(obj).encode(), "application/json")

    def body(self) -> dict:
        try:
            data = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
        except ValueError:
            raise BadRequest("bad JSON") from None
        if not isinstance(data, dict):
            raise BadRequest("expected a JSON object")
        return data

    def handle_any(self, method: str) -> None:
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        try:
            route = (method, url.path)
            if route == ("GET", "/"):
                self.send(200, (ROOT / "index.html").read_bytes(), "text/html; charset=utf-8")
            elif route == ("GET", "/api/next"):
                only = q.get("name")
                if only is not None and only not in picker.sounds():
                    raise BadRequest("unknown name")
                self.json(picker.next(only))
            elif route == ("GET", "/api/clip"):
                id = valid_id(q.get("id"))
                self.send(200, picker.clip(id, valid_seconds(q.get("seconds", 3))), "audio/wav")
            elif route == ("POST", "/api/rate"):
                d = self.body()
                id, seconds = valid_id(d.get("id")), valid_seconds(d.get("seconds", 3))
                if d.get("verdict") not in VERDICTS:
                    raise BadRequest("unknown verdict")
                guess = d.get("guess")
                if guess is not None and guess not in picker.sounds():
                    raise BadRequest("unknown guess")
                picker.rate(id, d["verdict"], guess, seconds)
                warm_now.set()
                self.json({"ok": True})
            elif route == ("GET", "/api/library"):
                self.json(picker.library())
            elif route == ("GET", "/api/wav"):
                id = valid_id(q.get("id"))
                rec = picker.library_records().get(id)
                if not rec or rec["verdict"] != "keep":
                    raise BadRequest("not kept")
                self.send(200, picker.wav_path(rec["name"], id).read_bytes(), "audio/wav")
            elif route == ("POST", "/api/sounds"):
                d = self.body()
                label, query = d.get("label"), d.get("query")
                if not isinstance(label, str) or (query is not None and not isinstance(query, str)):
                    raise BadRequest("label and query must be text")
                try:
                    name = picker.add_sound(label, query)
                except ValueError as e:
                    raise BadRequest(str(e)) from None
                self.json({"ok": True, "name": name})
            else:
                self.json({"error": "not found"}, 404)
        except BadRequest as e:
            self.json({"error": str(e)}, 400)
        except Exception as e:  # noqa: BLE001
            self.json({"error": f"{type(e).__name__}: {e}"}, 500)

    def do_GET(self):
        self.handle_any("GET")

    def do_POST(self):
        self.handle_any("POST")


def main(port: int = 8765, host: str = "127.0.0.1") -> None:
    srv = ThreadingHTTPServer((host, port), Handler)
    threading.Thread(target=warmer, daemon=True).start()
    warm_now.set()
    print(f"Sound picker on http://{host}:{port}")
    srv.serve_forever()


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 8765, *sys.argv[2:3])   # host 0.0.0.0 serves the whole local network
