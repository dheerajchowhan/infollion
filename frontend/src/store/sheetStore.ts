import { create } from "zustand";
import { CellValue, EngineSnapshot, SpreadsheetEngine } from "../engine/engine";
import { isInBounds, parseRef, toRef } from "../engine/cellRef";

const HISTORY_LIMIT = 100;

export interface Insertion {
  start: number;
  length: number;
}

interface SheetState {
  engine: SpreadsheetEngine;
  rows: number;
  cols: number;
  active: string;
  editing: boolean;

  // Used to force re-render of changed cells. We store a per-cell "version" map
  // and bump only the entries that changed; cells use this in React.memo.
  versions: Map<string, number>;
  globalTick: number;

  // In-flight editing state (lifted out of Cell.tsx so other components can
  // mutate the draft — e.g. clicking another cell to insert its ref).
  editingDraft: string;
  editingCursor: number;
  pointerMode: boolean;
  pointerRef: string | null;
  insertion: Insertion | null;

  // Sheet metadata
  sheetId: string | null;
  sheetName: string;
  shareToken: string | null;
  saveStatus: "idle" | "saving" | "saved" | "error";
  lastSavedAt: number | null;

  // History for undo / redo (snapshots of raw values + dimensions)
  past: EngineSnapshot[];
  future: EngineSnapshot[];

  // Actions
  setActive: (ref: string) => void;
  setEditing: (editing: boolean) => void;
  beginEdit: (ref: string, seed?: string) => void;
  setDraft: (draft: string, cursor: number) => void;
  pointerMove: (drow: number, dcol: number) => void;
  pointerSelect: (ref: string) => void;
  commitEdit: (advance: "down" | "right" | "left" | "up" | "none") => void;
  cancelEdit: () => void;
  commitCell: (ref: string, raw: string) => void;
  moveActive: (drow: number, dcol: number) => void;
  addRow: () => void;
  addCol: () => void;
  undo: () => void;
  redo: () => void;
  loadSnapshot: (
    snap: EngineSnapshot,
    meta: { id?: string | null; name?: string; shareToken?: string | null },
  ) => void;
  setSheetMeta: (meta: Partial<{ id: string; name: string; shareToken: string }>) => void;
  setSaveStatus: (s: SheetState["saveStatus"]) => void;
  getCellValue: (ref: string) => CellValue;
  getCellRaw: (ref: string) => string;
}

const makeEngine = (rows = 10, cols = 10) => new SpreadsheetEngine(rows, cols);

const POINTER_OPS = new Set(["=", "+", "-", "*", "/", "("]);

function computePointerMode(
  draft: string,
  cursor: number,
  insertion: Insertion | null,
): boolean {
  if (!draft.startsWith("=")) return false;
  if (insertion && cursor === insertion.start + insertion.length) return true;
  if (cursor === 0) return false;
  return POINTER_OPS.has(draft[cursor - 1]);
}

function clearEditing() {
  return {
    editing: false,
    editingDraft: "",
    editingCursor: 0,
    pointerMode: false,
    pointerRef: null,
    insertion: null,
  };
}

export const useSheetStore = create<SheetState>((set, get) => {
  const engine = makeEngine();

  const bumpVersions = (refs: Iterable<string>, versions: Map<string, number>) => {
    const next = new Map(versions);
    for (const r of refs) next.set(r, (next.get(r) ?? 0) + 1);
    return next;
  };

  const pushHistory = () => {
    const { engine, past } = get();
    const snap = engine.serialize();
    const newPast = [...past, snap];
    if (newPast.length > HISTORY_LIMIT) newPast.shift();
    set({ past: newPast, future: [] });
  };

  return {
    engine,
    rows: engine.rows,
    cols: engine.cols,
    active: "A1",
    editing: false,
    versions: new Map(),
    globalTick: 0,
    editingDraft: "",
    editingCursor: 0,
    pointerMode: false,
    pointerRef: null,
    insertion: null,
    sheetId: null,
    sheetName: "Untitled sheet",
    shareToken: null,
    saveStatus: "idle",
    lastSavedAt: null,
    past: [],
    future: [],

    setActive: (ref) => set({ active: ref, ...clearEditing() }),

    setEditing: (editing) => {
      if (editing) {
        get().beginEdit(get().active);
      } else {
        set(clearEditing());
      }
    },

    beginEdit: (ref, seed) => {
      const { engine } = get();
      const initial = seed !== undefined ? seed : engine.getRaw(ref);
      const cursor = initial.length;
      set({
        active: ref,
        editing: true,
        editingDraft: initial,
        editingCursor: cursor,
        insertion: null,
        pointerRef: ref,
        pointerMode: computePointerMode(initial, cursor, null),
      });
    },

    setDraft: (draft, cursor) => {
      const { insertion } = get();
      // If the user has typed past the tracked insertion (or before it), drop the tracking.
      const insertionStillValid =
        insertion !== null && cursor === insertion.start + insertion.length;
      const newInsertion = insertionStillValid ? insertion : null;
      set({
        editingDraft: draft,
        editingCursor: cursor,
        insertion: newInsertion,
        pointerMode: computePointerMode(draft, cursor, newInsertion),
      });
    },

    pointerMove: (drow, dcol) => {
      const { pointerRef, rows, cols } = get();
      if (!pointerRef) return;
      const coord = parseRef(pointerRef);
      if (!coord) return;
      const newCoord = {
        col: Math.max(0, Math.min(cols - 1, coord.col + dcol)),
        row: Math.max(0, Math.min(rows - 1, coord.row + drow)),
      };
      if (!isInBounds(newCoord, rows, cols)) return;
      get().pointerSelect(toRef(newCoord));
    },

    pointerSelect: (ref) => {
      const { editingDraft, editingCursor, insertion } = get();
      if (!editingDraft.startsWith("=")) return;
      const insertText = ref;
      let start: number;
      let oldLen: number;
      if (insertion && editingCursor === insertion.start + insertion.length) {
        // Replace previously-inserted ref with the new one.
        start = insertion.start;
        oldLen = insertion.length;
      } else {
        // Fresh insertion at the cursor.
        start = editingCursor;
        oldLen = 0;
      }
      const before = editingDraft.slice(0, start);
      const after = editingDraft.slice(start + oldLen);
      const newDraft = before + insertText + after;
      const newCursor = start + insertText.length;
      const newInsertion: Insertion = { start, length: insertText.length };
      set({
        editingDraft: newDraft,
        editingCursor: newCursor,
        insertion: newInsertion,
        pointerRef: ref,
        pointerMode: computePointerMode(newDraft, newCursor, newInsertion),
      });
    },

    commitEdit: (advance) => {
      const { active, editingDraft } = get();
      get().commitCell(active, editingDraft);
      // commitCell already clears editing flag. Also clear our extra fields.
      set(clearEditing());
      switch (advance) {
        case "down":
          get().moveActive(1, 0);
          break;
        case "up":
          get().moveActive(-1, 0);
          break;
        case "right":
          get().moveActive(0, 1);
          break;
        case "left":
          get().moveActive(0, -1);
          break;
        case "none":
        default:
          break;
      }
    },

    cancelEdit: () => set(clearEditing()),

    commitCell: (ref, raw) => {
      const { engine, versions } = get();
      if (engine.getRaw(ref) === raw) {
        set({ editing: false });
        return;
      }
      pushHistory();
      const changed = engine.setCellRaw(ref, raw);
      set({
        versions: bumpVersions(changed, versions),
        editing: false,
        saveStatus: "idle",
      });
    },

    moveActive: (drow, dcol) => {
      const { active, rows, cols } = get();
      const m = /^([A-Z]+)(\d+)$/.exec(active);
      if (!m) return;
      const colLetters = m[1];
      const row = parseInt(m[2], 10) - 1;
      // Single-letter columns only (we cap at 26 per row anyway)
      const col = colLetters.charCodeAt(0) - 65;
      const newRow = Math.max(0, Math.min(rows - 1, row + drow));
      const newCol = Math.max(0, Math.min(cols - 1, col + dcol));
      set({ active: toRef({ col: newCol, row: newRow }), ...clearEditing() });
    },

    addRow: () => {
      const { engine, rows, cols } = get();
      pushHistory();
      engine.resize(rows + 1, cols);
      set({ rows: rows + 1, globalTick: get().globalTick + 1 });
    },

    addCol: () => {
      const { engine, rows, cols } = get();
      if (cols >= 26) return; // single-letter column cap
      pushHistory();
      engine.resize(rows, cols + 1);
      set({ cols: cols + 1, globalTick: get().globalTick + 1 });
    },

    undo: () => {
      const { past, future, engine } = get();
      if (past.length === 0) return;
      const current = engine.serialize();
      const prev = past[past.length - 1];
      engine.load(prev);
      set({
        past: past.slice(0, -1),
        future: [...future, current],
        rows: engine.rows,
        cols: engine.cols,
        globalTick: get().globalTick + 1,
        saveStatus: "idle",
        ...clearEditing(),
      });
    },

    redo: () => {
      const { past, future, engine } = get();
      if (future.length === 0) return;
      const current = engine.serialize();
      const next = future[future.length - 1];
      engine.load(next);
      set({
        past: [...past, current],
        future: future.slice(0, -1),
        rows: engine.rows,
        cols: engine.cols,
        globalTick: get().globalTick + 1,
        saveStatus: "idle",
        ...clearEditing(),
      });
    },

    loadSnapshot: (snap, meta) => {
      const { engine } = get();
      engine.load(snap);
      set({
        rows: engine.rows,
        cols: engine.cols,
        sheetId: meta.id ?? null,
        sheetName: meta.name ?? "Untitled sheet",
        shareToken: meta.shareToken ?? null,
        past: [],
        future: [],
        globalTick: get().globalTick + 1,
        saveStatus: "saved",
        lastSavedAt: Date.now(),
        ...clearEditing(),
      });
    },

    setSheetMeta: (meta) => set((s) => ({ ...s, ...meta })),
    setSaveStatus: (s) =>
      set({ saveStatus: s, lastSavedAt: s === "saved" ? Date.now() : get().lastSavedAt }),

    getCellValue: (ref) => get().engine.getValue(ref),
    getCellRaw: (ref) => get().engine.getRaw(ref),
  };
});
