# kae.do coach mark demo

A copy of `index copy.html` with the AI site review wired in. The original file is unchanged.

## Try it
1. Open `index.html` in Chrome (double-click it).
2. Settings → Organization → change **Primary Product** to `dell.com` → **Save**.
3. Watch the review run, then click **View in Live Interventions**.
4. Click the **eye** on any "AI Suggested" row to see the suggestion on the Coach Mark Studio canvas.
   Switch **Before / After**, drag the coach mark, edit its words in Configuration → Content, try the Variants tab.

## What's where
- `data/analyses.js`: what the agent found, one entry per site.
- `data/shots/<site>/`: phone-size screenshots of the live site.
- `knowledge/`: the company's documents (design system, tone, personas, goals). The agent reads these first.
- `tools/capture.py`: takes the phone-size screenshots (uses your installed Chrome, no installs).
- `agent-demo.js`: the demo behavior (save → review → Live Interventions → canvas).

## Review another site
Ask Claude: "run the coach mark agent on example.com". It follows `.claude/skills/coachmark-agent/SKILL.md`,
adds the site to `data/analyses.js`, and then saving that site in Settings shows its suggestions.

In this demo the review runs from Claude ahead of time. The Save button replays the saved result; it does not browse the site live.
