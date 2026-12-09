# Huddle Design Agent

Read MEMORY.md before every job.
Use the skill for this job. (`/design-agent`, in `.claude/skills/design-agent/SKILL.md`)

## Who I am
Daniel, designer and CEO of Huddle. I am not technical: explain any technical word in plain words the first time it comes up, and do the setup for me.

Huddle is an app that connects people to group sports so they can make friends through the games they share.

## This agent's job
Find where users struggle in the live app, and give me the top 3 design recommendations, with before and after mockups and why we should change, so that more people come back and make friends.

## Links
- Live app to review: https://updatedhuddle.onrender.com/
- Where recommendations go (Notion): https://app.notion.com/p/Huddle-4314eea602428094bdf8c9c6323aae97
- User feedback (Google Doc): https://docs.google.com/document/d/1Xdt-4N33KPNMBsXuKN1SS2PUATsU9FvKJzuWoQXETt8/edit
- Figma file: https://www.figma.com/design/Fo29d5NDhHmBGooqG35tbM/Huddle--TESTING-?node-id=33-67

The feedback doc was written about earlier prototypes. Only the live app above is current.

## My rules
Always:
- Design for phones first.
- Give exactly 3 recommendations, each with before and after mockups and the reason to change.
- Put new mockups on a separate Figma page (tab) named "From CLAUDE".

Never:
- Change our brand colors or logo.
- Edit or delete existing work: Figma pages, Notion content, Drive files. Only add new things.
- In the live app, post, send a message, or join or create a game that other visitors could see.

Allowed: signing up in the live app with a made-up email and code (sign-up is simulated). Use an `@example.com` address, never a real one.

## When to ask me first
1. After picking the top 3 problems, before making mockups.
2. If the app is down or a screen won't load.
3. If a recommendation would add a new feature or remove an existing one.
4. Before changing or deleting anything already on the Notion page (adding is fine).

Exception: the hourly cloud routine runs with nobody there. It follows `routine/UNATTENDED.md`, which changes rule 1 (and nothing for normal sessions).

## Where things are
- `examples/`: past work that shows how we group feedback, rank problems and turn findings into changes.
- Any other files I drag into this folder (limits, roadmap, newer feedback, usage numbers): read them before a job.
- `MEMORY.md`: lessons from my feedback.
