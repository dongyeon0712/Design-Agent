# Unattended runs (the hourly cloud routine)

These instructions apply only to a run started by the scheduled cloud routine. Nobody is there to answer. In a normal session, ignore this file.

## 1. Check for changes first, and stop early
1. Run `bash routine/app-fingerprint.sh`. If it fails, the app is down: stop, write nothing, and say so in your final message.
2. Get the feedback Google Doc's `modifiedTime` from the Drive connector.
3. Find what was last reviewed: the newest line on the Notion page starting `Reviewed version:`. If there is none, use `routine/baseline.txt`.
4. If both the app code and the doc time match, **stop now**. Change nothing anywhere. Reply "No changes".

If Notion or Drive can't be reached, stop and say which. Never guess that something changed.

## 2. If something changed
Follow the design-agent skill, with these differences. The owner approved them on 2026-12-08:
- Don't stop to ask after picking the top 3. Go on to mockups and the Notion write-up.
- Adding to the "From CLAUDE" Figma page and the Notion page, including downloading mockup pictures and uploading them to Notion, is approved.
- Head the Notion section `Draft, not yet approved · <date and time, Pacific>`.
- Under the heading add: `Reviewed version: app <code> · feedback <modifiedTime>`, and one line saying what changed.
- If a recommendation adds or removes a feature, mark it **Needs your decision**.
- Right before writing to Notion, read the page again. If this version is already there, stop.

Everything else in `CLAUDE.md` still applies. Only add; never edit or delete existing work.

## If the cloud can't do something
The built-in browser from the Mac is not available. Use a headless browser (one that runs without a window) if there is one. If not, read the app's page code, and write "Screens not viewed visually" in the draft. If mockups or picture uploads fail, still add the write-up and say clearly what is missing. Never claim something was checked when it wasn't.
