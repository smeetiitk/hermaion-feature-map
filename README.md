# Vulcan Ventureworks · Feature map

An interactive, zoomable map of everything the agency offers and how it runs, built to be edited with [Claude Code](https://code.claude.com). No API key or API credits needed.

- **The map is one file, `data/graph.json`.** The app watches it, and every change animates onto the screen within a second: new bubbles pop in next to their parent, removed ones fade out, moved ones glide.
- **Claude Code is the strategist.** `CLAUDE.md` tells it the business context and the rules. When you suggest a feature it judges viability first (customer value, willingness to pay, team hours, risks, overlap), gives a verdict, and only edits `data/graph.json` after you say yes.
- **The Claude Code panel** shows the selected bubble's id and details, with a **Copy context** button that copies `About bubble <id> (<label>): ` ready to paste into Claude Code.
- **Everything else is in the app:** search, filters, add/edit/delete, connect, re-layout, undo/redo, PNG and JSON export, light and dark themes, and phone layouts.

![The feature map with GTM Sprint selected and the Claude Code panel open](docs/screenshot-selected.png)

## Quick start

You need Node.js 20.19+ or 22.12+, and Claude Code for the strategist part.

```bash
git clone https://github.com/smeetiitk/hermaion-feature-map.git
```

```bash
cd hermaion-feature-map
```

```bash
npm install
```

```bash
npm run dev
```

Open **http://localhost:5173** and leave `npm run dev` running.

## Working with Claude Code

1. Open a second terminal in the project folder and start Claude Code:

   ```bash
   claude
   ```

   It reads `CLAUDE.md` automatically.

2. In the map, click a bubble, then press **Copy context**. You can do that in the Claude Code panel (`C`), in the detail panel, or anywhere with `Shift C`. Paste it into Claude Code and finish the sentence:

   ```
   About bubble gtm-sprint (GTM Sprint): should we add a competitor teardown to this?
   ```

3. Claude Code checks the idea against the business and ends with **Verdict: Viable**, **Viable with changes** or **Not now**, then asks *"Want me to add it?"*. It doesn't touch the file yet.

4. Say yes. Claude Code adds the bubble to `data/graph.json`, links it to its parent and related features, and runs `npm run validate`. The map animates the new bubble in. A toast says what changed, with **Show** (fly to it) and **Undo** (put the file back).

Claude Code never deletes bubbles unless you ask. For a major feature it first lists the sub-features that would go with it.

## How live sync works

- A small Vite plugin (`server/graphPlugin.ts`) serves the map at `/api/graph` and watches `data/graph.json`. When the file changes, it validates it and pushes the new version to the browser over Vite's websocket. There's no separate server process.
- Claude Code usually edits in a few steps (the bubble, then its connections). Steps that arrive close together are shown as one change and undone together.
- New bubbles don't need a `position`: the app places a sub-feature next to its parent, and a major in a free gap around the hub, clear of other bubbles and connections.
- Changes you make in the app (dragging, editing, deleting, undo) are saved back to `data/graph.json` in the same tidy format, so Claude Code always sees the current map. If the file and the app change at the same moment, the file wins and your version stays one Undo away.
- If the file is broken (bad JSON, a duplicate id, a connection to a bubble that doesn't exist), the map keeps showing the last valid version and the toolbar shows **graph.json has errors**, with details in the Claude Code panel. Fix the file and the map updates by itself.
- Several open tabs stay in sync with each other.

## The data file

`data/graph.json` is committed to git, so the map's history lives in your commits. A bubble looks like this:

```json
{
  "id": "gs-teardown",
  "label": "Competitor teardown",
  "size": "minor",
  "group": "offers",
  "parent": "gtm-sprint",
  "icon": "telescope",
  "description": "A one-page teardown of the three closest competitors, delivered in week one of the Sprint."
}
```

Connections are one per line, for example `{ "source": "gtm-sprint", "target": "gs-teardown", "kind": "tree" }`. The kind is `tree` (parent → child), `link` (dashed cross-link, the default) or `upsell` (the sales path between offers). `CLAUDE.md` has the full field list, groups, icons and id conventions.

Check the file at any time:

```bash
npm run validate
```

It prints `OK: …` or each problem with its line and column (for JSON errors) or the bubble it concerns.

To start over, use **⋯ → Reset to seed data** in the app (undoable), or restore the file from git.

## Using the map

| Action | How |
| --- | --- |
| Pan / zoom | Drag the background, scroll or pinch; zoom buttons bottom-left |
| Move a bubble | Drag it (saved to the file automatically) |
| Search | Type in the toolbar search; matches light up, Enter jumps to the top hit |
| Filter by group | Funnel button in the toolbar |
| Add a bubble | **+** button, or `N` |
| Connect two bubbles | Cable button (or `K`), then click two bubbles |
| Re-layout | Orbit button, or `L` (undoable) |
| Export / import | **⋯** menu: PNG image, JSON export, JSON import, reset to the original map |
| Claude Code panel | Bottom-right button, or `C` |
| Light / dark mode | Sun/moon button top-right |

### Keyboard shortcuts

| Key | Does |
| --- | --- |
| `/` | Search |
| `C` | Open or close the Claude Code panel |
| `Shift C` | Copy context for Claude Code (the selected bubble, or the whole map) |
| `N` | Add a bubble |
| `K` | Connect mode |
| `F` | Fit the whole map on screen |
| `L` | Re-layout |
| `Ctrl/⌘ Z` | Undo |
| `Ctrl/⌘ Shift Z` | Redo |
| `Esc` | Close panels / cancel |
| `?` | Show all shortcuts |

On phones, the detail panel becomes a drawer and the Claude Code panel becomes a bottom sheet.

## API

While `npm run dev` is running, the dev server answers these routes. They accept same-origin requests only.

| Method & path | Purpose |
| --- | --- |
| `GET /api/graph` | The map and a hash of the file (`422` with the problems if the file is invalid) |
| `POST /api/graph` | Save `{ graph, baseHash }`; `409` if the file changed since `baseHash` |
| `GET /api/graph/seed` | The original seed map |

## Project layout

```
CLAUDE.md        Instructions Claude Code reads: business context, viability rules, file format
data/graph.json  The map
server/          Vite plugin that serves, saves and watches data/graph.json
scripts/         npm run validate
shared/          Schema and validation, file format, layout, seed data, graph operations
src/             React app
  components/    canvas (bubbles, edges), toolbar, detail panel, Claude Code panel, live sync, dialogs
  store/         Zustand stores for the map (undo/redo, live updates) and UI
  lib/           API client, clipboard, export/import, search, camera helpers
```

## Scripts

| Command | What |
| --- | --- |
| `npm run dev` | Start the app at http://localhost:5173 |
| `npm run validate` | Check `data/graph.json` |
| `npm run typecheck` | Type-check the app, the Vite plugin and the scripts |

## Built with

Vite, React, TypeScript, [React Flow](https://reactflow.dev) (`@xyflow/react`, MIT; its small attribution link is kept on the canvas), Tailwind CSS, Framer Motion, lucide-react, Zustand and zod.
