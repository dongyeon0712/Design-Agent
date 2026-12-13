# Analytics: where shared data should live (proposal for step 3)

Status: proposal. Nothing here is built yet. Needs Daniel's OK on the three decisions at the bottom.

## The problem in plain words

Today the Analytics page keeps everything **in the visitor's own browser** (it uses `localStorage`, a small box of saved data that belongs to one person on one computer). That was fine for uploaded CSV files. It breaks once we connect real tools:

- A colleague who opens the page sees nothing, because the numbers live on someone else's computer.
- Clearing the browser deletes the numbers.
- A connector needs a **secret key** (a password that lets us read a company's Google Analytics, for example). A secret key must never sit in the browser, where anyone can read it.
- Numbers should be fetched **on a schedule** and saved, not fetched every time someone opens the page. The prompt says this, and it also keeps the page fast and avoids hammering the tools.

So we need one shared place, on a computer we control, that holds: the keys, the saved numbers, and when they were last updated.

## What we already have

- **gaji**, an always-on Mac that already runs the agent server (`server/server.py`, plain Python) and is reachable from the demo page over a secure link (Tailscale Funnel).
- The server already protects its endpoints with the demo password and already keeps settings outside the code (so secrets are not in GitHub).
- **Render** hosts only the web page. It is a static host and holds nothing.

## Options

| | A. A small database file on gaji (recommended for the demo) | B. A hosted database (for example Supabase or Postgres on Render) | C. Keep it in the browser, add export and import |
|---|---|---|---|
| What it is | One file (SQLite, a database that lives in a single file and needs no installing) next to the agent server | A separate online service with its own login and a monthly bill | What we have now, plus a button to move data by hand |
| Shared between people | Yes | Yes | No |
| Keys stay off the browser | Yes | Yes (kept on Render or gaji) | No place to keep them |
| New accounts or cost | None | New account, possible cost | None |
| Backups | We add a nightly copy | Provided by the service | The person's own files |
| Survives gaji being off | No: if the Mac is off, the numbers are unavailable | Yes | Yes |
| Ready for real customers | No (one Mac) | Yes | No |
| Setup effort | Small | Medium | Small |

**Recommendation: A for the demo, designed so we can move to B later.** It needs no new accounts and uses the machine and password we already trust. We store the numbers in the same shape the page already reads (a list of "files" with columns and rows), so switching to B later means changing where the server stores them, not rewriting the page.

## What would be stored

Three simple tables.

1. **Sources**: one row per connected tool. Tool name, what it is allowed to read, status (connected, failing, paused), last successful update, last error message, and which workspace it belongs to. **The secret key is not in this table.** It sits in a private settings file on gaji, outside the GitHub folder, like the demo password does today.
2. **Snapshots**: one row per saved report. Which source, what kind (daily overview, funnel, devices, errors…), the dates it covers, when it was fetched, and the numbers themselves as columns and rows. This is the same shape as the CSV "files" the page already understands.
3. **Fetch log**: when each scheduled fetch ran and whether it worked. This powers the "Update failed. Showing last good data from {date}" and "Loading" states.

The page asks the server for the snapshots of its workspace. Each number on the page already carries its source, period and update time (step 2), so those come straight from `fetched_at` and the dates in the snapshot.

## How fetching works

- A **scheduled job** (a task the Mac runs by itself every few hours) calls each connected tool, asks only for **summary reports** (counts and rates by day, page, device, source…), and saves a new snapshot.
- If a fetch fails, we **keep the last good snapshot** and record the error. The page shows it with its date and a Retry button. We never overwrite good data with an empty result.
- The page never talks to the tools directly. It only reads what the server saved.
- "Retry" asks the server to run that one fetch now, with a limit so it can't be spammed.

## Rules this plan keeps

- **Read-only.** Every connection uses a read-only permission (a viewer role or a read-only key). We never write to a customer's tools.
- **Keys stay on the server.** Never in the page, never in GitHub, never in logs.
- **No personal data.** We only request summaries, never lists of individual people, emails or orders. If a report would contain personal data, we don't request it.
- **One source per number.** Two tools are never added or averaged into one figure.
- **Never estimate.** If a tool doesn't give a number, the page shows a dash.
- **Uploaded CSVs stay as they are** (kept in the browser). An optional "Save to shared" button can copy a file to the server later.
- **Disconnecting deletes.** Removing a source deletes its key and its saved snapshots.
- **Access.** The same demo password protects the new endpoints. Real customer accounts and per-company separation are a later step, and the tables already have a workspace column for it.

## Build order for step 3 (stop after each)

1. **Storage and endpoints.** Add the database file and a few endpoints to the agent server (save a snapshot, list sources, read a workspace's snapshots, run one fetch). The page loads shared snapshots when they exist and falls back to local files when they don't. Test with the CSVs we already have, saved to the server.
2. **Google Analytics.** Read-only, summary reports only. Fetch on a schedule. Real connect, failure and retry states.
3. **Hotjar or Contentsquare.** Rage clicks, dead clicks, page speed. Before promising this we check exactly which reports each tool lets us read through its official access, because the allowed data varies by plan.
4. **Stripe or Shopify.** Repeat-purchase and retention numbers only. Revenue stays off the page for now, as agreed.

## Risks to be honest about

- **gaji is one Mac.** If it sleeps, loses power or its internet drops, the shared numbers are unavailable. Fine for a demo, not for customers.
- **Tool access varies.** Some tools restrict their reports by plan or approval. We find out per tool before building it.
- **Secrets in one place.** The private settings file on gaji becomes valuable. Keep its permissions tight and back it up separately from the numbers.
- **Cost of API use.** Frequent fetches can hit each tool's limits. The schedule stays slow (every few hours) at first.

## Decisions needed from Daniel

1. **Storage:** go with A (database file on gaji) for the demo, or B (hosted database)?
2. **Which tool first, and whose account:** the demo has a Google Analytics export for Pawsley. Can we connect a real Google Analytics property, and who creates the read-only access for it?
3. **Schedule:** is every 6 hours OK for the first version?
