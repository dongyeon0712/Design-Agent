#!/usr/bin/env python3
"""Phone-size screenshot of a public web page, plus where chosen elements sit.

Uses the Google Chrome already installed on this Mac, run invisibly ("headless"),
and talks to it over Chrome's built-in remote-control protocol. No installs needed.

Usage:
  python3 capture.py URL [OUT.png] [--device mobile|tablet|desktop] [--height N]
                     [--decline "Decline All"] [--scroll 0]
                     [--click "Exact text" ...] [--text]
                     [--sel NAME=CSS_SELECTOR ...] [--wait 8]

Prints JSON: {"url", "title", "status", "width", "height", "rects": {NAME: {x,y,w,h} | null},
              "clicked": [...], "text"?, "links"?, "controls"?, "blocked"?}
x/y/w/h are in page pixels of the screenshot (CSS px, image is 2x).
OUT.png is optional: leave it out with --text to only read the page.

--text      also print the visible page text, links (text + href) and buttons/tabs.
--click T   click one link/button/tab/menu whose visible text (or aria-label) is exactly T,
            before capturing. Repeat to click several in order. Refuses anything that
            would submit, buy, sign in/up, send, subscribe or similar.

Read-only: it never types, submits or buys anything. --decline only clicks a
cookie banner button whose text matches exactly (to decline tracking).
If the site blocks automated browsers it reports "blocked" and exits with code 3:
never try to get around a block.
"""
import argparse, base64, ipaddress, json, os, random, re, socket, struct, subprocess, sys, tempfile, time, urllib.parse, urllib.request

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TABLET_UA = ("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
             "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")
# Same sizes as the Studio's device preview: (width, viewport height, pixel density, mobile?, default capture height)
DEVICES = {"mobile": (375, 812, 2, True, 1624), "tablet": (768, 1024, 2, True, 2048), "desktop": (1280, 800, 1, False, 1600)}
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
        self.events = []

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
            if "method" in m:
                self.events.append(m)

    def drain(self, seconds):
        """Wait, collecting events Chrome sends meanwhile."""
        end = time.time() + seconds
        while time.time() < end:
            self.s.settimeout(max(0.05, end - time.time()))
            try:
                m = self.recv()
                if "method" in m:
                    self.events.append(m)
            except (socket.timeout, TimeoutError):
                break
        self.s.settimeout(60)


# Words that mean the click would change something or reach an account: never click these.
FORBIDDEN = re.compile(r"\b(submit|buy|purchase|order|checkout|check\s*out|pay|payment|donate|add\s+to|"
                       r"sign\s*in|sign\s*up|log\s*in|login|log\s*on|register|create\s+account|join|"
                       r"send|subscribe|apply|book\s+now|reserve|post|comment|delete|remove|confirm|"
                       r"agree|accept|continue\s+to\s+(checkout|payment))\b", re.I)
BLOCK_TEXT = re.compile(r"access denied|this page is currently unavailable|just a moment|verify you are (a )?human|"
                        r"are you a robot|pardon our interruption|request unsuccessful|unusual traffic|"
                        r"captcha|bot detection|you have been blocked|request blocked", re.I)
BLOCK_STATUS = {401, 403, 405, 429, 435, 503}

CLICKABLE = "a,button,summary,[role=button],[role=tab],[role=menuitem],[role=link],[aria-expanded],[aria-controls]"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url"); ap.add_argument("out", nargs="?", default="")
    ap.add_argument("--height", type=int, default=0, help="how much of the page to capture, CSS px (default depends on the device)")
    ap.add_argument("--device", choices=list(DEVICES), default="mobile", help="mobile 375x812, tablet 768x1024 or desktop 1280x800")
    ap.add_argument("--desktop", action="store_true", help="same as --device desktop")
    ap.add_argument("--decline", default="", help="exact text of a cookie-banner decline button to click")
    ap.add_argument("--scroll", type=int, default=0, help="start the capture this far down the page")
    ap.add_argument("--sel", action="append", default=[], help="NAME=CSS selector to locate")
    ap.add_argument("--click", action="append", default=[], help="exact text of a link/button/tab to click first")
    ap.add_argument("--text", action="store_true", help="print visible text, links and buttons")
    ap.add_argument("--wait", type=float, default=8)
    a = ap.parse_args()

    if not re.match(r"^https?://", a.url, re.I):
        sys.exit("Only http(s) web addresses are allowed.")
    host = urllib.parse.urlsplit(a.url).hostname or ""
    try:
        ips = {i[4][0] for i in socket.getaddrinfo(host, None)}
    except OSError:
        sys.exit(f"Could not find the site '{host}'.")
    for ip in ips:
        ipo = ipaddress.ip_address(ip.split("%")[0])
        if not ipo.is_global:
            sys.exit(f"Refused: '{host}' is not a public website.")
    if not a.out and not a.text:
        sys.exit("Give OUT.png for a screenshot, or --text to read the page.")
    if a.out and not a.out.lower().endswith((".png", ".jpg", ".jpeg")):
        sys.exit("OUT must end in .png")
    for t in a.click:
        if FORBIDDEN.search(t):
            sys.exit(f"Refused: '{t}' looks like it would submit, buy, sign in or send something. Read-only only.")

    if a.desktop:
        a.device = "desktop"
    width, vh, dpr, is_mobile, dh = DEVICES[a.device]
    if not a.height:
        a.height = dh
    port = random.randint(20000, 40000)
    prof = tempfile.mkdtemp(prefix="cm-chrome-")
    proc = subprocess.Popen([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                             f"--remote-debugging-port={port}", f"--user-data-dir={prof}", "about:blank"],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    result = {}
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
        ws.call("Network.enable")
        ws.call("Emulation.setDeviceMetricsOverride", width=width, height=vh, deviceScaleFactor=dpr, mobile=is_mobile)
        if is_mobile:
            ws.call("Emulation.setTouchEmulationEnabled", enabled=True)
            ws.call("Network.setUserAgentOverride", userAgent=TABLET_UA if a.device == "tablet" else PHONE_UA)
        nav = ws.call("Page.navigate", url=a.url)
        ws.drain(a.wait)

        def js(expr):
            r = ws.call("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True)
            return r.get("result", {}).get("value")

        # HTTP status of the main page (last document response, after redirects)
        status = None
        for e in ws.events:
            if e["method"] == "Network.responseReceived" and e["params"].get("type") == "Document" \
                    and e["params"].get("loaderId") == nav.get("loaderId"):
                status = e["params"]["response"].get("status")
        result["status"] = status

        def check_blocked():
            body = js("document.body ? document.body.innerText : ''") or ""
            title = js("document.title") or ""
            if nav.get("errorText"):
                return f"page did not load ({nav['errorText']})"
            if status in BLOCK_STATUS:
                return f"HTTP {status}"
            m = BLOCK_TEXT.search(title + "\n" + body[:3000])
            if m and len(body) < 4000:
                return f"page says '{m.group(0)}'"
            if len(body.strip()) < 40:
                return "page is empty (no visible content)"
            return None

        reason = check_blocked()
        if reason:
            result["blocked"] = {"reason": reason}

        if a.decline and not reason:
            js("(() => { const t = %s; const b = [...document.querySelectorAll('button,a,[role=button]')]"
               ".find(e => e.innerText && e.innerText.trim() === t); if (b) b.click(); return !!b; })()" % json.dumps(a.decline))
            time.sleep(1.5)

        clicked = []
        for t in ([] if reason else a.click):
            r = js("""(() => { const t = %s, sel = %s;
              const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 &&
                getComputedStyle(e).visibility !== 'hidden'; };
              const label = e => ((e.innerText || '').trim() || (e.getAttribute('aria-label') || '').trim());
              const all = [...document.querySelectorAll(sel)].filter(e => label(e) === t);
              const el = all.find(vis) || all[0];
              if (!el) return {ok: false, why: 'not found'};
              const tag = el.tagName.toLowerCase(), type = (el.getAttribute('type') || '').toLowerCase();
              if (type === 'submit' || type === 'image' || (tag === 'button' && el.form && type !== 'button' && type !== 'reset'))
                return {ok: false, why: 'it would submit a form'};
              const href = el.getAttribute('href') || '';
              if (/^(mailto|tel|sms|javascript):/i.test(href) && !/^javascript:(void|;)/i.test(href))
                return {ok: false, why: 'it opens ' + href.split(':')[0]};
              el.scrollIntoView({block: 'center'}); el.click();
              return {ok: true, tag, href};
            })()""" % (json.dumps(t), json.dumps(CLICKABLE))) or {"ok": False, "why": "no answer"}
            r["text"] = t
            clicked.append(r)
            time.sleep(3)
            if not r.get("ok"):
                break
        if clicked:
            result["clicked"] = clicked
            js("window.scrollTo(0, 0)")
            if not reason:
                reason = check_blocked()
                if reason:
                    result["blocked"] = {"reason": reason + " (after clicking)"}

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

        if a.text:
            info = js("""(() => {
              const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
              const clean = s => (s || '').replace(/\\s+/g, ' ').trim();
              const seen = new Set(), links = [], controls = [];
              for (const e of document.querySelectorAll('a[href]')) {
                const t = clean(e.innerText || e.getAttribute('aria-label')); const h = e.href;
                if (!t || !vis(e) || seen.has(t + h)) continue; seen.add(t + h);
                links.push({text: t.slice(0, 120), href: h}); if (links.length >= 200) break;
              }
              for (const e of document.querySelectorAll('button,summary,[role=button],[role=tab],[role=menuitem],[aria-expanded]')) {
                if (e.tagName === 'A') continue;
                const t = clean(e.innerText || e.getAttribute('aria-label'));
                if (!t || !vis(e) || seen.has('c' + t)) continue; seen.add('c' + t);
                controls.push(t.slice(0, 120)); if (controls.length >= 120) break;
              }
              return {text: (document.body ? document.body.innerText : '').replace(/\\n{3,}/g, '\\n\\n').slice(0, 15000), links, controls};
            })()""") or {}
            result.update(info)

        if a.out:
            shot = ws.call("Page.captureScreenshot", format="png", captureBeyondViewport=True,
                           clip={"x": 0, "y": a.scroll, "width": width, "height": a.height, "scale": 1})
            os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
            with open(a.out, "wb") as f:
                f.write(base64.b64decode(shot["data"]))
        out = {"url": js("location.href"), "title": js("document.title"),
               "device": a.device, "width": width, "height": a.height, "rects": rects}
        out.update(result)
        print(json.dumps(out, indent=1, ensure_ascii=False))
        if "blocked" in out:
            sys.exit(3)
    finally:
        proc.terminate()
        try: proc.wait(5)
        except Exception: proc.kill()


if __name__ == "__main__":
    main()
