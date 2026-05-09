# Sheets — a tiny spreadsheet engine

A React-based spreadsheet with formula evaluation, dependency tracking, and circular-reference detection. The grid starts at 10×10 (columns A–J, rows 1–10), supports `+ - * /` and parentheses in formulas, and propagates updates through the dependency graph automatically. The optional Node + MongoDB backend persists named sheets, keeps version history, and gives each sheet a shareable link.

## Features

**Core (per the task spec)**
- 10×10 editable grid with cell refs A1–J10
- Numeric, text, or formula values (`=A1+B2`, `=A1*2`, `=(C1+D1)/3`, …)
- Multi-cell expressions, parentheses, unary minus, decimals
- Automatic propagation through a dependency graph
- Circular reference detection — shows `#CIRCULAR` and a tooltip with the cycle path
- Graceful errors: `#ERROR` for malformed formulas, `#REF` for out-of-range refs, `#DIV/0` for divide-by-zero — none of which break neighbouring cells

**Humanised UX**
- Plain-language tooltips on error cells (e.g. *"This cell refers back to itself: A2 → B2 → A2."*)
- Excel-like keyboard navigation: arrows, Enter, Tab, Esc, F2, Delete, Ctrl+Z / Ctrl+Shift+Z

**Bonuses**
- Undo / redo (snapshot-based, 100-step history)
- Dynamic grid: add rows / columns from the toolbar
- Optimized recalc — only descendants of the changed cell are recomputed (not the whole sheet)

**Backend extension (optional, scope beyond the PDF)**
- Save / load named sheets
- Auto-save (debounced) with up to 20 versions of history per sheet
- Share a sheet via a tokenised link (`/s/<token>`)

## Quick start (Docker — recommended)

The easiest way to run the whole stack:

```bash
docker compose up --build
```

Then open <http://localhost:8080>. The backend runs internally and the frontend's nginx proxies `/api/*` to it. MongoDB data persists in a named volume (`mongo-data`).

## Running locally without Docker

You'll need Node 20+ and a MongoDB running on `mongodb://localhost:27017`.

```bash
# Backend
cd backend
npm install
MONGO_URI=mongodb://localhost:27017/spreadsheet npm run dev    # http://localhost:4000

# Frontend (in a separate terminal)
cd frontend
npm install
npm run dev                                                     # http://localhost:5173
```

The Vite dev server proxies `/api` to `localhost:4000`, so the frontend works out of the box.

## Running the tests

The formula engine has a thorough Vitest suite (parsing, precedence, the PDF example scenario, cycle detection, error propagation, snapshot/load, optimized recalc):

```bash
cd frontend
npm test
```

## Frontend-only mode

If you don't want a backend, just run `npm run dev` in `frontend/` — every feature except save/share/version-history works against an in-memory engine. The PDF marks the backend optional.

## Project layout

```
infollion/
├── frontend/              # React + Vite + TypeScript
│   ├── src/
│   │   ├── engine/        # Pure TS formula engine (tokenizer, parser, evaluator,
│   │   │                  # dependency graph, orchestrator)
│   │   ├── components/    # Spreadsheet, Cell, FormulaBar, Toolbar, ShareDialog
│   │   ├── store/         # Zustand store
│   │   ├── api/           # Backend client
│   │   └── hooks/         # useAutoSave
│   └── Dockerfile         # multi-stage build → nginx
├── backend/               # Express + Mongoose
│   ├── src/
│   │   ├── models/Sheet.ts
│   │   ├── routes/sheets.ts
│   │   └── server.ts
│   └── Dockerfile
└── docker-compose.yml
```

## Architecture notes

- **Engine is React-free.** All formula logic lives under `frontend/src/engine/` and has no UI dependencies, so it's testable in isolation.
- **Recalculation is always topological.** When a cell changes, the engine collects its transitive dependents, sorts them so each cell evaluates after all its precedents, and visits each one exactly once.
- **Cycle detection runs before evaluation.** A DFS on the precedent graph catches any cycle at write-time and marks every cell on the loop as `#CIRCULAR`. This is what guarantees the app cannot freeze on flawed input — the constraint flagged in the spec.
- **Errors propagate through formulas.** A cell that references an erroring cell adopts the same error code, so you can trace problems upstream without spurious extra messages.
- **Auto-save is debounced and idempotent.** Each save replaces the document and pushes the prior state into a capped `versions` array (last 20).

## Keyboard shortcuts

| Key | Action |
|---|---|
| Arrow keys | Move selection |
| Enter | Edit selected cell / commit + move down |
| Tab / Shift+Tab | Commit + move right / left |
| F2 | Edit selected cell |
| Delete / Backspace | Clear cell |
| Esc | Cancel edit |
| Ctrl/Cmd+Z | Undo |
| Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y | Redo |

## Out of scope

Per the original spec we do not implement: named functions (`SUM`, `IF`), ranges (`A1:A10`), authentication, real-time multi-user editing.
