# Agent City

![Baku at night: 12 departments and glowing arcs](docs/city.jpg)

A browser app that shows your AI coding agents at work on a 3D model of Baku. A paper map lies on a desk, with a glowing scale model of the city on top. The Flame Towers stand in the middle and hold 12 departments; each department also has its own landmark building in the city. Click a department and the camera flies into its office: every desk is a project, the mannequin at it is the agent, and the monitor shows its latest steps.

| Departments | Office |
|---|---|
| ![12 departments on the Flame Towers](docs/departments.jpg) | ![The Sales office](docs/office.jpg) |

Ready-made prompts (to adapt this project to your work, or to build one like it from scratch): [PROMPT.md](PROMPT.md)

## Requirements

- Node.js 20 or newer
- For Reels videos also: Google Chrome and ffmpeg

## Start

```bash
npm install
```

```bash
npm start
```

Then open http://localhost:4820 in your browser. If the port is busy: `PORT=4821 npm start`.

## Two modes

- **Sample** (the default): a made-up company with 12 departments and 65 agents. Good for demos; it contains no real data.
- **My projects** (Settings → My projects): reads the Claude Code (`~/.claude/projects`) and Codex (`~/.codex/sessions`) logs on this computer and shows your own projects live. When an agent works, its mannequin types at the desk.

At first every project lands in the **Lab** department. See below to sort them.

## Sort your projects into departments

In `departments.json`, add each project folder name, in lower case, to the `match` list of a department. For the folder `~/projects/My-Shop`:

```json
{"id": "stores", "name": "Online stores", "place": "portbaku", "tower": 0, "color": "#38c6ff", "match": ["my-shop"]}
```

- Rename a department with `name`.
- Show a nicer name instead of the folder name: `"names": {"my-shop": "My Shop"}`.
- `place` is the department's building in Baku (the list of buildings is in `public/js/cities.js`). `tower` is the Flame Tower it sits on (0, 1 or 2).

Restart the server after editing the file.

## What you see

- **Arcs:** a glowing line runs from the towers to every department. When an agent does something new, a light flies along it.
- **Tags:** the department name above its building. A filled dot means someone is working there.
- **List:** the green number is how many agents are working right now.
- **People near a building:** each one is a project. A green ring means working, yellow means on a break, no ring means waiting.
- **Office:** the monitor shows the site picture and the latest steps. Hover over an agent to read what it is doing now. Click to zoom in on the monitor. Esc goes back.

## Buttons

| Button | What it does |
|---|---|
| Departments | Flies to the Flame Towers and shows all 12 departments together |
| Day / Night | Changes the light |
| Settings | My projects / Sample, day and night by Baku time, hide names, Reels camera |

**Hide names:** projects show as "Project 07", file names are left out and site pictures are blurred. Turn it on before you show your screen to someone.

## Reels video (silent)

With the server running:

```bash
npm run reels -- baku demo
```

Write `real` instead of `demo` to film your own projects; names stay hidden. The video goes to the `video/` folder: 1080×1920, 30 fps. Add voice and captions afterwards.

## Site pictures on the monitors

```bash
npm run covers
```

Finds the built site of each project on this computer, opens it offline and saves a picture to `covers/`. Projects without a site show their latest steps instead. To point at another folder, add to `departments.json`: `"covers": {"my-shop": "~/projects/my-shop/dist"}`.

## Privacy

The server only answers this computer (127.0.0.1) and only reads the logs. Chat text, command text and full folder paths never reach the browser: only the project name, the kind of tool, the file name and the time.

## Change it with Claude Code

Two detailed prompts are in [PROMPT.md](PROMPT.md).

Open Claude Code in the project folder and write, for example:

```text
This project shows AI agents at work on a 3D city model (three.js, no build step, server: server/server.mjs).
My project folders are: <folder names>. Sort them into fitting departments in departments.json,
rename the departments to match my work, then run npm test and show me the result in the browser.
```

To use another city: add its bounds to `tools/cities.json`, run `npm run city -- <city>` to build the map from OpenStreetMap (needs Python with Pillow and numpy), then add the city and its 12 buildings to `public/js/cities.js` and its central building as `public/js/<city>.js` (see `baku.js` and `flames.js`).

## Tests

```bash
npm test
```

## Map

The map is OpenStreetMap data, © OpenStreetMap contributors, under the ODbL license. The video frames carry no credit, so when you post a video add "Map © OpenStreetMap" to the text.

## License

The code is under the MIT license ([LICENSE](LICENSE)). The map data in `public/data/` comes from OpenStreetMap and is under the ODbL license.
