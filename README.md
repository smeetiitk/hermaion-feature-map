# Hermaion Labs · Feature map

An interactive, zoomable map of everything Hermaion Labs offers, with a built-in Claude co-pilot you can talk to about it.

- **Big bubbles** are major features, **small bubbles** are sub-features, and arrows show how they connect. The coral dashed path is the upsell route (Readiness Diagnostic → GTM Sprint → Pipeline Retainer).
- **Click a bubble** to open its details: description, connected features, *Ask Claude about this*, *Edit* and *Delete* (with undo).
- **Chat with Claude** (bottom-right) about any bubble, or pitch a new feature. Claude first judges whether the idea is viable for a 4-person student team. It only adds the bubble, connected to the right features, after you say yes.

![The feature map, with GTM Sprint selected](docs/screenshot-selected.png)

## Quick start

You need Node.js 20.19+ or 22.12+.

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
cp .env.example .env
```

Open `.env` and paste your Anthropic API key after `ANTHROPIC_API_KEY=`. You can create a key in the Claude Console under **API keys**. The key is only read by the local server, never sent to the browser.

```bash
npm run dev
```

Then open **http://localhost:5173**. That one command starts both the web app (Vite, port 5173) and the API server (Express, port 8787).

The map works without a key: you can browse, edit, export and import. Only the chat needs one, and it tells you if the key is missing.

## Using the map

| Action | How |
| --- | --- |
| Pan / zoom | Drag the background, scroll or pinch; zoom buttons bottom-left |
| Move a bubble | Drag it (positions are saved automatically) |
| Search | Type in the toolbar search; matches light up, Enter jumps to the top hit |
| Filter by group | Funnel button in the toolbar |
| Add a bubble | **+** button, or `N` |
| Connect two bubbles | Cable button (or `K`), then click two bubbles |
| Re-layout | Orbit button, or `L` (undoable) |
| Export / import | **⋯** menu: PNG image, JSON export, JSON import, reset to the original map |
| Light / dark mode | Sun/moon button top-right |

### Keyboard shortcuts

| Key | Does |
| --- | --- |
| `/` | Search |
| `C` | Open or close chat |
| `N` | Add a bubble |
| `K` | Connect mode |
| `F` | Fit the whole map on screen |
| `L` | Re-layout |
| `Ctrl/⌘ Z` | Undo |
| `Ctrl/⌘ Shift Z` | Redo |
| `Esc` | Close panels / cancel |
| `?` | Show all shortcuts |

On phones, the detail panel becomes a drawer and the chat becomes a bottom sheet.

## How the Claude co-pilot works

- **Model:** `claude-sonnet-5-5` via the official `@anthropic-ai/sdk`, streaming, with adaptive thinking and `effort: "medium"`.
- **Context:** every message sends the current map to the server. Claude sees the full map (refreshed only when it changes) plus the bubble you have selected ("Talking about: …").
- **System prompt:** `server/prompt.ts` holds the business context, constraints (≈1.5 hrs/day each, ₹5–10k budget, no paid investor intros, never guarantee sales or funding, human approval before any external message) and the rules for feature suggestions.
- **Suggest → discuss → confirm → add.** For a new idea Claude covers who it serves, whether customers would pay, effort vs. hours, risks and overlap. It ends with **Verdict: Viable / Viable with changes / Not now** and asks *"Want me to add it?"*. It only calls `add_feature` after you clearly agree in a later message.
- **Tools Claude can use:** `add_feature`, `connect_features`, `update_feature`, and `remove_feature` (only when you explicitly ask). New bubbles are placed next to the first feature they connect to, without overlapping anything. Each change shows as a card in the chat (click it to jump to the bubble), and the new bubble pulses on the map.
- **Refusal fallback:** requests enable Anthropic's server-side fallback (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`). If the model declines a request on safety grounds, the API can retry it on a fallback model instead of failing. To turn this off, delete those two lines in `server/chat.ts`.
- **Chat history** is saved per session. **New chat** (top of the chat window) starts a fresh one; old sessions stay on disk.

## Where data lives

| File | What |
| --- | --- |
| `data/graph.json` | The map: bubbles, connections and positions. Created from the seed data on first run. |
| `data/sessions/<id>.json` | One file per chat session (messages and the Claude transcript). |

To start over, use **⋯ → Reset to seed data** in the app, or stop the server and delete `data/graph.json`.

## REST API

All routes are served under `/api` (the Vite dev server proxies them to port 8787).

| Method & path | Purpose |
| --- | --- |
| `GET /api/health` | Server status and whether an API key is configured |
| `GET /api/graph` | Current map |
| `POST /api/graph` | Save the map (`{ version, nodes, edges }`) |
| `GET /api/graph/seed` | The original seed map |
| `POST /api/chat` | Send a chat message; responds with a server-sent event stream |
| `GET /api/chat/:sessionId` | Chat history for a session |
| `DELETE /api/chat/:sessionId` | Delete a chat session |

## Project layout

```
server/          Express API: graph storage, chat streaming, Claude tools, system prompt
shared/          Code used by both sides: types and validation, seed data, layout, graph operations
src/             React app
  components/    canvas (bubbles, edges), toolbar, detail panel, chat, dialogs
  store/         Zustand stores for the map (with undo/redo), chat and UI
  lib/           API client, export/import, search, camera helpers
data/            Saved map and chat sessions (git-ignored)
```

## Production

```bash
npm run build
```

```bash
npm start
```

This serves the built app and the API together on `PORT` (default 8787).

`npm run typecheck` checks both the app and the server.

## Built with

Vite, React, TypeScript, [React Flow](https://reactflow.dev) (`@xyflow/react`, MIT; its small attribution link is kept on the canvas), Tailwind CSS, Framer Motion, lucide-react, Zustand, Express and the Anthropic TypeScript SDK.
