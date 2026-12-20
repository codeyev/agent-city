# Prompts

Two prompts. The first adapts this project to your own work, the second builds a similar city from scratch. Both are written for Claude Code and work in other coding agents too.

## 1. Adapt this project to your projects

Download the project, open Claude Code in its folder and paste this. Fill in the `<...>` parts yourself.

```text
This folder holds "Agent City": it shows AI agents at work on a 3D city model
(three.js, no build step, server: server/server.mjs, tests: npm test). Read README.md first.

My work: <a sentence or two, e.g. I build online stores and Telegram bots>.

1. Find my projects from the logs in ~/.claude/projects and ~/.codex/sessions.
   Look only at folder names; do not read the chat text and do not print it anywhere.
2. Rename the 12 departments in departments.json to fit my work and sort my projects
   into their match lists. If you are not sure where one belongs, ask me.
   No project should stay in the Lab without a reason.
3. Give projects with ugly folder names a nice name with "names".
4. Run npm test, then start it with npm start, check it in the browser in Settings → My projects
   mode and show me a screenshot.

Do not change the code, change only departments.json.
```

## 2. Build a similar city from scratch

Without this code, in an empty folder. Replace `<city>` with your own city.

```text
Build me an "AI agent city" that runs in the browser: a 3D city model that shows the work of the
AI agents on my computer (Claude Code and Codex) live.

Tech: three.js without a build step (import map), a small Node.js server listening on 127.0.0.1 only.
Keep dependencies to a minimum.

City: the real map of <city> from OpenStreetMap (buildings at their own heights, roads, parks, coast).
A paper map on a desk with a glowing scale model on top. In the middle, the building that is the
symbol of the city, with a hologram number above it: how many agents have been launched. Day, night
and an automatic mode by the city's own clock; at night the windows light up, with a light bloom.

Departments: 12 departments, each in a well-known building of the city. A glowing arc runs from the
central building to every department, and when an agent does something new a light flies along the
arc. Above each building only the department name and a dot (filled dot = someone is working there).

Office: clicking a department flies the camera into a neon-lit office. Every desk is a project, a
faceless mannequin is its agent, and the monitor shows the latest steps (reading a file, writing code,
working in the terminal). A green ring under a working agent, a yellow ring under one on a break.

Data: the server only reads the .jsonl logs under ~/.claude/projects and ~/.codex/sessions.
Project = the cwd folder of the log; worktrees merge into the main project. Liveness comes from the
last time inside the log, not the file date: under 3 minutes = working, under 60 minutes = on a break,
anything older = waiting. Subagents count too. State goes to the browser over SSE.
Chat text, command text and full folder paths never go to the browser: only the project name, the kind
of tool, the file name and the time. A departments.json sorts projects into departments
(match = folder name); an unknown project falls into a Lab department.

Sample mode: a made-up company (12 departments, about 65 agents) driven by a script that gives the
same result every time, for showing to clients.

Keep the interface simple: the department list on the left, three buttons at the bottom (Departments,
Day/Night, Settings), everything else inside Settings: My projects / Sample, Hide names
(shown as "Project 07"), Reels camera. No flags and no logos.

Reels: a 9:16 camera path (from the map to the city, to the central building, to one department, into
the office, to a monitor) with the panels hidden. Render a 1080×1920 MP4 frame by frame with headless
Chrome and ffmpeg.

Tests: node --test for the server side (status thresholds, worktree merging, the privacy rule).

First show me the plan and a few screenshots, and build it after I approve.
Do not forget the "© OpenStreetMap" credit for the map.
```
