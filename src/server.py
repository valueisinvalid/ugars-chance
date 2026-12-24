"""Ugar’s Chance, an optional loopback-only fetcher. No third-party dependencies."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json, sys, time, threading, urllib.request, urllib.error, urllib.parse, webbrowser
from collections import OrderedDict

HOST = "127.0.0.1"
PORT = 48321
ORIGIN = f"http://{HOST}:{PORT}"
KEY = "TOKEN_HERE"
if KEY.startswith("TOKEN_"):
    raise SystemExit("Run npm run build first and start the copy in dist/Readmark.")
PAGE = Path(__file__).resolve().parent.parent / "Ugar's Chance.html"
DOMAINS = (
    "aeon.co",
    "theconversation.com",
    "quantamagazine.org",
    "themarginalian.org",
    "gatesnotes.com",
)
CACHE, LOCK = OrderedDict(), threading.Lock()
LIMIT = 6500000


def checked(url):
    if (
        not isinstance(url, str)
        or len(url) > 2400
        or "\\" in url
        or any(c.isspace() or ord(c) < 32 for c in url)
    ):
        raise ValueError()
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or parsed.netloc.lower() not in (
        *DOMAINS,
        *("www." + d for d in DOMAINS),
    ):
        raise ValueError()
    return url


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, checked(newurl))


def fetch(url):
    checked(url)
    with LOCK:
        if url in CACHE and time.monotonic() - CACHE[url][0] < 900:
            return CACHE[url][1]
    opener = urllib.request.build_opener(SafeRedirect())
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "UgarsChance/3.0 (personal reading library)",
            "Accept": "text/html,application/xhtml+xml,application/rss+xml,application/xml",
        },
    )
    with opener.open(req, timeout=12) as resp:
        final = checked(resp.geturl())
        if resp.headers.get_content_type() not in (
            "text/html",
            "application/xhtml+xml",
            "application/rss+xml",
            "application/atom+xml",
            "text/xml",
            "application/xml",
        ):
            raise ValueError()
        data = resp.read(LIMIT + 1)
        if len(data) > LIMIT:
            raise ValueError()
        result = {"url": final, "html": data.decode("utf-8", "replace")}
    with LOCK:
        CACHE[url] = (time.monotonic(), result)
        while len(CACHE) > 40:
            CACHE.popitem(last=False)
    return result


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, code, payload, html=False):
        body = payload if html else json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header(
            "Content-Type",
            ("text/html" if html else "application/json") + "; charset=utf-8",
        )
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        if html:
            self.send_header(
                "Content-Security-Policy",
                "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; font-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
            )
        if self.headers.get("Origin") == "null" and self.path == "/fetch":
            self.send_header("Access-Control-Allow-Origin", "null")
            self.send_header("Access-Control-Allow-Methods", "POST")
            self.send_header("Access-Control-Allow-Headers", "content-type, x-readmark")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def valid(self):
        return self.headers.get("Host") == f"{HOST}:{PORT}"

    def do_OPTIONS(self):
        self.reply(200 if self.valid() and self.path == "/fetch" else 403, {})

    def do_GET(self):
        if not self.valid():
            return self.reply(403, {})
        if self.path in ("/", "/index.html"):
            return self.reply(200, PAGE.read_bytes(), True)
        if self.path == "/status":
            return self.reply(200, {"app": "Ugar's Chance 3"})
        self.reply(404, {})

    def do_POST(self):
        if not (
            self.valid()
            and self.path == "/fetch"
            and self.headers.get("Origin") in (ORIGIN, "null")
            and self.headers.get("X-Readmark") == KEY
        ):
            return self.reply(403, {})
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if not 0 < n < 4096:
                raise ValueError()
            url = json.loads(self.rfile.read(n))["url"]
            return self.reply(200, fetch(url))
        except urllib.error.HTTPError as e:
            self.reply(502, {"status": e.code})
        except (ValueError, KeyError, TypeError):
            self.reply(400, {"status": "unsupported"})
        except Exception:
            self.reply(502, {"status": "unavailable"})


if __name__ == "__main__":
    try:
        server = ThreadingHTTPServer((HOST, PORT), Handler)
    except OSError:
        with urllib.request.urlopen(ORIGIN + "/status", timeout=2) as r:
            if json.load(r).get("app") != "Ugar's Chance 3":
                raise
        if "--open" in sys.argv:
            webbrowser.open(ORIGIN + "/")
        sys.exit(0)
    print(
        "Ugar’s Chance is running at "
        + ORIGIN
        + "/\nLeave this window open while reading. Press Control-C to stop.",
        flush=True,
    )
    if "--open" in sys.argv:
        webbrowser.open(ORIGIN + "/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
