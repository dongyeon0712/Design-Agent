#!/usr/bin/env python3
"""Phone-size screenshot of a public web page, plus where chosen elements sit.

Uses the Google Chrome already installed on this Mac, run invisibly ("headless"),
and talks to it over Chrome's built-in remote-control protocol. No installs needed.

Usage:
  python3 capture.py URL OUT.png [--height 1624] [--desktop]
                     [--decline "Decline All"] [--scroll 0]
                     [--sel NAME=CSS_SELECTOR ...] [--wait 8]

Prints JSON: {"url", "width", "height", "rects": {NAME: {x,y,w,h} | null}}
x/y/w/h are in page pixels of the screenshot (CSS px, image is 2x).
Read-only: it never types, submits or buys anything. --decline only clicks a
cookie banner button whose text matches exactly (to decline tracking).
"""
import argparse, base64, json, os, random, socket, struct, subprocess, sys, tempfile, time, urllib.request

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PHONE_UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
            "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")


class WS:
    """Just enough of a WebSocket client to talk to Chrome."""
    def __init__(self, url):
        assert url.startswith("ws://")
        hostport, path = url[5:].split("/", 1)
        host, port = hostport.split(":")
        self.s = socket.create_connection((host, int(port)), timeout=60)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\n"
                        f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.s.recv(4096)
        self.extra = buf.split(b"\r\n\r\n", 1)[1]
        self.n = 0

    def _read(self, n):
        while len(self.extra) < n:
            chunk = self.s.recv(1 << 20)
            if not chunk:
                raise ConnectionError("Chrome closed the connection")
            self.extra += chunk
        out, self.extra = self.extra[:n], self.extra[n:]
        return out

    def send(self, obj):
        data = json.dumps(obj).encode()
        hdr = bytes([0x81])
        ln = len(data)
        if ln < 126: hdr += bytes([0x80 | ln])
        elif ln < 65536: hdr += bytes([0x80 | 126]) + struct.pack(">H", ln)
        else: hdr += bytes([0x80 | 127]) + struct.pack(">Q", ln)
        mask = os.urandom(4)
        self.s.sendall(hdr + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def recv(self):
        msg = b""
        while True:
            b1, b2 = self._read(2)
            ln = b2 & 0x7F
            if ln == 126: ln = struct.unpack(">H", self._read(2))[0]
            elif ln == 127: ln = struct.unpack(">Q", self._read(8))[0]
            payload = self._read(ln)
            if (b1 & 0x0F) in (0x9, 0xA):  # ping/pong
                continue
            msg += payload
            if b1 & 0x80:
                return json.loads(msg)

    def call(self, method, **params):
        self.n += 1
        my = self.n
        self.send({"id": my, "method": method, "params": params})
        while True:
            m = self.recv()
            if m.get("id") == my:
                if "error" in m:
                    raise RuntimeError(f"{method}: {m['error']}")
                return m.get("result", {})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url"); ap.add_argument("out")
    ap.add_argument("--height", type=int, default=1624, help="how much of the page to capture, CSS px")
    ap.add_argument("--desktop", action="store_true", help="1440px wide desktop instead of phone")
    ap.add_argument("--decline", default="", help="exact text of a cookie-banner decline button to click")
    ap.add_argument("--scroll", type=int, default=0, help="start the capture this far down the page")
    ap.add_argument("--sel", action="append", default=[], help="NAME=CSS selector to locate")
    ap.add_argument("--wait", type=float, default=8)
    a = ap.parse_args()

    width, vh, dpr = (1440, 900, 1) if a.desktop else (375, 812, 2)
    port = random.randint(20000, 40000)
    prof = tempfile.mkdtemp(prefix="cm-chrome-")
    proc = subprocess.Popen([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                             f"--remote-debugging-port={port}", f"--user-data-dir={prof}", "about:blank"],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json"))
                page = next(t for t in tabs if t.get("type") == "page")
                break
            except Exception:
                time.sleep(0.2)
        ws = WS(page["webSocketDebuggerUrl"])
        ws.call("Page.enable")
        ws.call("Emulation.setDeviceMetricsOverride", width=width, height=vh, deviceScaleFactor=dpr, mobile=not a.desktop)
        if not a.desktop:
            ws.call("Emulation.setTouchEmulationEnabled", enabled=True)
            ws.call("Network.enable")
            ws.call("Network.setUserAgentOverride", userAgent=PHONE_UA)
        ws.call("Page.navigate", url=a.url)
        time.sleep(a.wait)

        def js(expr):
            r = ws.call("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True)
            return r.get("result", {}).get("value")

        if a.decline:
            js("(() => { const t = %s; const b = [...document.querySelectorAll('button,a')]"
               ".find(e => e.innerText && e.innerText.trim() === t); if (b) b.click(); return !!b; })()" % json.dumps(a.decline))
            time.sleep(1.5)
        # scroll through the captured area so lazy-loaded pictures appear, then go back
        for y in range(0, a.scroll + a.height, 400):
            js(f"window.scrollTo(0, {y})"); time.sleep(0.35)
        time.sleep(1.5)
        js(f"window.scrollTo(0, {a.scroll})")
        time.sleep(1.0)

        sels = dict(s.split("=", 1) for s in a.sel)
        rects = js("""(() => { const sels = %s, out = {};
          for (const [k, s] of Object.entries(sels)) {
            const el = document.querySelector(s);
            if (!el) { out[k] = null; continue; }
            const r = el.getBoundingClientRect();
            out[k] = {x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY - %d), w: Math.round(r.width), h: Math.round(r.height)};
          } return out; })()""" % (json.dumps(sels), a.scroll)) or {}

        shot = ws.call("Page.captureScreenshot", format="png", captureBeyondViewport=True,
                       clip={"x": 0, "y": a.scroll, "width": width, "height": a.height, "scale": 1})
        os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
        with open(a.out, "wb") as f:
            f.write(base64.b64decode(shot["data"]))
        print(json.dumps({"url": js("location.href"), "title": js("document.title"),
                          "width": width, "height": a.height, "rects": rects}, indent=1))
    finally:
        proc.terminate()
        try: proc.wait(5)
        except Exception: proc.kill()


if __name__ == "__main__":
    main()
