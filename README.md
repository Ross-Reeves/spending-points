# Spending & Points

A small iPhone web app that suggests the best card for a purchase, tracks monthly budgets as rings, and tracks savings goals. Plain HTML, CSS and JavaScript with nothing to install or build.

All data stays on the phone. There is no account or server. The one outside request is an optional nearby-store lookup, which sends a rounded location to a public OpenStreetMap server (`ovp.dresel.systems`, or `overpass.private.coffee` if that one is down). Map data © OpenStreetMap contributors.

## Where things are

| File | What it does |
|---|---|
| `js/data.js` | Starting cards, store types, store names |
| `js/engine.js` | Card choice, budgets, goals |
| `js/importer.js` | Bank CSV reading and duplicate matching |
| `js/exporter.js` | Summary, tax export, backup |
| `js/app.js`, `goals.js`, `settings.js`, `import-screen.js` | Screens |
| `tests/` | Open `/tests/` in a browser to run the tests |

Personal setup goes in `my-settings.json`, which `.gitignore` keeps out of this repo. Load it in the app with Settings → Import.

## Changing the app

1. Preview on Windows: `powershell -ExecutionPolicy Bypass -File tools/serve.ps1`, then open http://localhost:8123/
2. Open http://localhost:8123/tests/ and check that everything passes.
3. Raise `VERSION` in `sw.js`, or phones keep showing the old copy.

## Later

- AI answers for "I want to buy…": `setAiHelper` in `js/engine.js`. Return the same shape as `ask()` plus `ai: true`. Keep the API key on a server, never in this code.
- PDF statements: add a reader to `READERS` in `js/importer.js`.
