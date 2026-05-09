import { Schema, model, Document } from "mongoose";

const VERSION_LIMIT = 20;
const MAX_CELLS = 10_000;
const MAX_RAW_LENGTH = 1_000;
const MAX_DIM = 200;

export interface SheetVersion {
  cells: Record<string, string>;
  rows: number;
  cols: number;
  savedAt: Date;
}

export interface SheetDoc extends Document {
  name: string;
  cells: Record<string, string>;
  rows: number;
  cols: number;
  shareToken: string;
  versions: SheetVersion[];
  createdAt: Date;
  updatedAt: Date;
}

const versionSchema = new Schema<SheetVersion>(
  {
    cells: { type: Schema.Types.Mixed, required: true },
    rows: { type: Number, required: true },
    cols: { type: Number, required: true },
    savedAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const sheetSchema = new Schema<SheetDoc>(
  {
    name: { type: String, default: "Untitled sheet", maxlength: 200 },
    cells: { type: Schema.Types.Mixed, default: {} },
    rows: { type: Number, default: 10 },
    cols: { type: Number, default: 10 },
    shareToken: { type: String, required: true, unique: true, index: true },
    versions: { type: [versionSchema], default: [] },
  },
  { timestamps: true },
);

export const Sheet = model<SheetDoc>("Sheet", sheetSchema);

export function validateCellsPayload(cells: unknown): {
  ok: boolean;
  reason?: string;
  value?: Record<string, string>;
} {
  if (typeof cells !== "object" || cells === null) {
    return { ok: false, reason: "cells must be an object" };
  }
  const entries = Object.entries(cells as Record<string, unknown>);
  if (entries.length > MAX_CELLS) {
    return { ok: false, reason: `cells must have at most ${MAX_CELLS} entries` };
  }
  const value: Record<string, string> = {};
  for (const [k, v] of entries) {
    if (!/^[A-Z]+\d+$/.test(k)) {
      return { ok: false, reason: `invalid cell ref "${k}"` };
    }
    if (typeof v !== "string") {
      return { ok: false, reason: `cell ${k} value must be a string` };
    }
    if (v.length > MAX_RAW_LENGTH) {
      return { ok: false, reason: `cell ${k} value too long` };
    }
    value[k] = v;
  }
  return { ok: true, value };
}

export function validateDims(rows: unknown, cols: unknown): { ok: boolean; reason?: string } {
  if (typeof rows !== "number" || !Number.isInteger(rows) || rows < 1 || rows > MAX_DIM) {
    return { ok: false, reason: `rows must be 1-${MAX_DIM}` };
  }
  if (typeof cols !== "number" || !Number.isInteger(cols) || cols < 1 || cols > MAX_DIM) {
    return { ok: false, reason: `cols must be 1-${MAX_DIM}` };
  }
  return { ok: true };
}

export const VERSION_CAP = VERSION_LIMIT;
