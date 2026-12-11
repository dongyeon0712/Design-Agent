# Live coach mark agent on Daniel's always-on Mac

Goal: when someone types a company in the kae.do demo (Settings → Primary Product → Save) and the site has
no saved review yet, a Mac that is always on runs the coach mark agent on that site and sends the results
back to the page. Results look exactly like the saved Dell / Apple / Deloitte Digital reviews.

**Read `CLAUDE.md` first.** Daniel is a designer, not technical: explain every technical word in plain words
the first time, do the setup for him, and ask before anything that costs money, changes his accounts,
or opens his computer to the internet.

---

## How it fits together

```
Visitor's browser (kae.do demo on Render)
   │  1. "Review nike.com" + demo password
   ▼
Tunnel (fixed public https address → this Mac only)
   ▼
Small server on this Mac  (coachmark-demo/server/server.py)
   │  2. queues the job, one review at a time
   ▼
Claude Code in the background (claude -p, in a separate copy of the repo)
   │  3. follows .claude/skills/coachmark-agent/SKILL.md
   │     uses tools/capture.py to open the site at phone size, read pages, take screenshots
   │  4. writes  data/live/<site>.json  +  data/live/shots/<site>/*.png
   ▼
Server returns progress and the finished result → the page shows it under Live Interventions
and in Coach Mark Studio. Saved results are reused, so the next visitor gets them instantly.
```

## Step 0 — Decisions to make with Daniel before building

1. **Which account pays for the AI.** The kae.do site is public, so strangers can start reviews.
   Recommended: an **Anthropic Console API key** (console.anthropic.com, separate from claude.ai,
   billed per use) used only by this server. Set a **monthly spend limit** in the Console.
   Don't run public, visitor-triggered reviews on Daniel's personal Claude subscription.
   If it will only ever be used by Daniel himself (demo password known only to him), discuss the
   options with him, checking the current Anthropic terms together.
   The key goes in a file only this Mac reads (see Step 4), **never** in GitHub or the chat.
2. **Demo password and daily limit.** Suggest: a password Daniel picks, at most 10 new reviews a day,
   one at a time, 25-minute limit per review.
3. **Tunnel.** Needs an address that doesn't change after restarts:
   - Cloudflare named tunnel (free) if Daniel has, or wants, a domain on Cloudflare; or
   - Tailscale Funnel (free) for a fixed `*.ts.net` address without a domain.
   Explain both in plain words and let him choose. Never open router ports.

## Step 1 — Prepare the Mac

- System Settings → Battery/Energy: never sleep when plugged in; start up automatically after a power failure.
- Install (explain each): Homebrew, Git, Python 3, Google Chrome (`capture.py` drives the installed Chrome),
  Claude Code command-line tool, the tunnel tool chosen in Step 0.
- Clone a **separate working copy** just for the server, e.g. `~/coachmark-runner` (so background reviews
  never touch Daniel's own copy). Pull `main` before each review.

## Step 2 — Give the agent a read-only way to walk sites

In the interactive sessions the agent walked sites with the built-in browser. Background Claude Code has no
browser pane, so extend `coachmark-demo/tools/capture.py` (keep it read-only, no form typing, no buying):
- `--text` : print the page's visible text and its links (text + href), so the agent can choose where to go next.
- `--click "<exact link or button text>"` : click one link/button before capturing (for menus, tabs, accordions).
  Must refuse buttons whose text means submit / buy / add to cart / sign in / sign up / send / subscribe.
- Keep `--decline` for cookie banners (exact visible text, often uppercase via CSS, e.g. "DECLINE ALL OPTIONS").
- Detect bot blocks ("Access denied", "This page is currently unavailable", HTTP 403/429/435, empty main
  content) and report `blocked` instead of guessing. Never try to get around a block.

## Step 3 — The server (`coachmark-demo/server/server.py`)

Python standard library only (no installs). Endpoints, all JSON, CORS allowed only for the Render address:
- `GET  /health` → `{ok: true, busy: bool, reviewsToday: n}`
- `GET  /results/<site>` → saved result or 404
- `POST /review {site, password}` → checks password, daily limit and that `site` is a plain domain
  (normalize like `domainOf()` in agent-demo.js: lowercase, strip `https://`, `www.`, paths). Returns `{jobId}`.
  If a saved result exists, return it instead of starting a new review.
- `GET  /review/<jobId>` → `{status: queued|running|done|blocked|failed, steps: [..], result?}`
- `GET  /shots/<site>/<file>.png` → screenshots for the canvas.

Running a review:
```
cd ~/coachmark-runner && git pull -q
claude -p "Run the coach mark agent on <site>. Background mode: there is no browser pane; walk the site
only with coachmark-demo/tools/capture.py (--text, --click, --scroll). Write the result as JSON in the
same shape as one window.KAE_ANALYSES entry to coachmark-demo/data/live/<site>.json and screenshots to
coachmark-demo/data/live/shots/<site>/. Append one short line per step to coachmark-demo/data/live/<site>.log
(e.g. 'Visiting: Shop iPhone'). If the site blocks you, write {\"blocked\": true, \"reason\": \"...\"}." \
  --allowedTools "Read,Write(coachmark-demo/data/live/**),Bash(python3 -I coachmark-demo/tools/capture.py:*)" \
  --output-format json
```
- Check the exact `claude -p` / `--allowedTools` syntax against the current Claude Code docs before relying on it.
- No `git push`, no other shell commands, no network tools besides `capture.py`.
- The server streams the `.log` lines to the page as progress steps.
- Kill the run after 25 minutes and mark it `failed`.
- Screenshot paths in the JSON must point at the server (`<server>/shots/<site>/...`).

## Step 4 — Keep it running

- Secrets in `~/.coachmark-agent.env` (permissions 600): `ANTHROPIC_API_KEY`, `DEMO_PASSWORD`,
  `ALLOWED_ORIGIN=https://design-agent-sc0n.onrender.com`. Not in the repo.
- A `launchd` LaunchAgent for the server and one for the tunnel so both start at login and restart if they crash.
- Log files in `~/Library/Logs/coachmark-agent/`.
- If Claude Code ever warns that its login is expiring, sign in again (`/login`) before going on.

## Step 5 — Changes to the kae.do page (`coachmark-demo/agent-demo.js`)

These can be done on either computer, then pushed so Render updates.
- `const KAE_AGENT_URL = '<tunnel address>'` near the top.
- On Save: if the site is in `window.KAE_ANALYSES`, behave as today. Otherwise call `/results/<site>`;
  if none, ask for the demo password (small field under Primary Product), `POST /review`, and poll
  `/review/<jobId>` every 5 s, showing the real `steps` in the existing scan box
  ("This takes about 10–20 minutes. You can leave this page open.").
- When done: add the result to `window.KAE_ANALYSES[site]` and reuse `renderLive()` / `openCM()` unchanged.
- Messages for: agent offline (`/health` fails), wrong password, daily limit reached, site blocked, failed.

## Step 6 — Test before telling Daniel it works

1. `/health` from a phone on mobile data (proves the tunnel works from outside).
2. Wrong password → refused. 11th review in a day → refused.
3. A brand site that allows automated browsers (e.g. samsung.com) end to end from the Render page:
   progress shows, 3–4 suggestions appear, every eye button opens the right screenshot with the coach mark
   on target. Look at every screenshot.
4. A blocking site (e.g. target.com) → clear "blocked" message, no partial results.
5. Restart the Mac → server and tunnel come back on their own.
6. Note the actual cost of one review from the Console usage page and tell Daniel.

Report to Daniel in plain words: the address, the password location, the daily limit, the cost per review,
and how to turn it off (unload the LaunchAgents).

## Update (Dec 11, 2026) — uploads: recordings, documents, metrics

The page now sends the files and links people add in Settings → Organization to the agent Mac with Save.
On the agent Mac, after pulling the latest `main`:
1. Install ffmpeg (a free tool that cuts videos into still pictures, so the agent can look at recordings):
   `brew install ffmpeg`. Without it, video recordings are listed as "Could not open"; everything else still works.
2. Restart the server program so it picks up the new `server.py` (new `/upload` address, recordings, links).
3. Uploaded files are kept in `~/Library/Application Support/coachmark-agent/intakes/` only until their review ends,
   then deleted. Unused uploads are deleted after a day.
Limits: recordings up to 500 MB, documents up to 25 MB, metrics up to 10 MB, 40 files per review.
Links that need a sign-in (Contentsquare, Hotjar, FullStory…) can't be opened: the agent never signs in.
