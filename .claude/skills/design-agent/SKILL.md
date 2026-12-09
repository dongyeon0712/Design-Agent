---
name: design-agent
description: Review the live Huddle app and deliver the top 3 design recommendations, with before and after mockups in Figma and Notion. Use for any Huddle design review or recommendation request.
---

# Huddle design review

Goal: more people come back and make friends. Rules and "when to ask" are in `CLAUDE.md` and apply to every step.

## 1. Read first
1. `MEMORY.md`
2. `CLAUDE.md`
3. Every file in `examples/`, plus any other files in this folder
4. The feedback Google Doc, fresh, since it may have new entries
5. The Notion page, to see earlier recommendations. Don't repeat one unless it is still unfixed, and say so.

Check that the live app, Notion, Drive and Figma are all reachable before starting. If one is not, tell me in plain words how to fix it.

## 2. Walk through the live app on a phone-sized screen
Use the built-in browser at 375 x 812. Go as a first-time user: sign up (made-up `@example.com` email), find a game, look at its details, go as far toward joining as possible **without** confirming, then look at what brings someone back: game day, meeting people, after the game, profile, friends.

Tip: when the browser is made wide (about 1100 x 900), the prototype shows shortcut buttons (Game day, Connect, Crew and so on) for jumping to any stage. Judge layout at phone size. Before tapping Join or similar, confirm the app is still a prototype that sends nothing to a server; otherwise don't.

For each screen note where someone could get stuck. Screens that only appear after joining may be unreachable. List them as "not checked" and ask me if they matter.

## 3. Pick the top 3
- Group problems into themes (see `examples/01`).
- Confirm each one still happens in the live app. Drop anything already fixed.
- Rank Critical, Medium or Low (see `examples/02`), weighing most how much it hurts coming back and making friends.
- Keep two kinds of evidence separate: **users said** (quote, participant number, which test) and **I observed** (your own review). Never present your observation as user feedback, and never invent quotes or numbers.

**Stop and ask me.** Show the 3 problems in a short table (problem, severity, evidence, proposed change). Flag any that adds or removes a feature. In the same message, ask my OK to download the mockup images to this computer and upload them to the Notion page. Wait for my answer.

## 4. Make before and after mockups in Figma
- Load the Figma skills first (`figma:figma-use`, and `figma:figma-generate-design`).
- Add a new page named "From CLAUDE". If it already exists, add a new dated section to it and leave earlier work alone.
- Read the "Logo & Branding" and "Design System" pages and reuse their colors, fonts, components and logo. Don't edit those pages.
- Phone frames. For each recommendation: "Before" (faithful to the live screen) next to "After", with a short label on what changed.
- Change only what the recommendation needs.
- Take a picture of each frame and look at it. Fix overlapping or cut-off text before moving on.

## 5. Write it up on the Notion page
Add below any existing content, under a heading with today's date. Short and scannable:
- **Summary:** the 3 recommendations in a table with severity, and one single takeaway.
- **For each recommendation:**
  - The problem, in a sentence or two
  - Evidence: users said / I observed
  - Why we should change, tied to coming back and making friends
  - What to change (see `examples/03`)
  - Before and after pictures side by side
  - Link to the Figma frame
  - How to check it worked (a small user test)
- **What's working**, so we keep it.
- **Not checked:** anything you could not see or test.

For pictures: export the Figma frames and upload them with Notion's file upload tool. If an upload fails, tell me; don't leave the page without saying visuals are missing.

## 6. Check, then report
Reopen the Notion page and confirm: exactly 3 recommendations, every picture shows, every Figma link works, brand colors and logo unchanged, nothing existing was edited.

Then give me the link and a few lines on what you found, in plain words.

## A good result
I can read the page in about five minutes, see what is wrong, why it matters, and what it should look like, and open Figma to adjust the mockups.

## After my feedback
If my feedback applies to future jobs, add one dated line to `MEMORY.md`. Don't save one-off edits.
