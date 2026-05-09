import { CellError, CellErrorCode, friendlyMessage } from "./errors";
import { evaluate } from "./evaluator";
import { AstNode, parseFormula } from "./parser";
import { DependencyGraph } from "./dependencyGraph";
import { isInBounds, parseRef } from "./cellRef";

export type CellValue =
  | { kind: "empty" }
  | { kind: "number"; value: number }
  | { kind: "text"; value: string }
  | { kind: "error"; code: CellErrorCode; tooltip: string };

interface CellEntry {
  raw: string;
  ast?: AstNode;
  value: CellValue;
}

export interface EngineSnapshot {
  rows: number;
  cols: number;
  raw: Record<string, string>;
}

export class SpreadsheetEngine {
  private cells = new Map<string, CellEntry>();
  private graph = new DependencyGraph();
  rows: number;
  cols: number;

  constructor(rows = 10, cols = 10) {
    this.rows = rows;
    this.cols = cols;
  }

  resize(rows: number, cols: number): void {
    this.rows = Math.max(1, rows);
    this.cols = Math.max(1, cols);
    // Existing out-of-bounds cells stay in storage but are inaccessible.
    // Optionally re-evaluate to surface new #REF errors for cells that referenced them.
  }

  getRaw(ref: string): string {
    return this.cells.get(ref)?.raw ?? "";
  }

  getValue(ref: string): CellValue {
    return this.cells.get(ref)?.value ?? { kind: "empty" };
  }

  /**
   * Set raw input for a cell. Re-parses, updates the dependency graph,
   * checks for cycles, and recalculates this cell + all dependents.
   * Returns the set of refs whose computed value changed.
   */
  setCellRaw(ref: string, raw: string): Set<string> {
    const trimmed = raw;
    const changed = new Set<string>();
    const prevValue = this.cells.get(ref)?.value;

    // Parse first so we know the new precedents.
    let ast: AstNode | undefined;
    let newPrecedents = new Set<string>();
    let parseError: CellError | null = null;

    if (trimmed.startsWith("=")) {
      try {
        const parsed = parseFormula(trimmed.slice(1));
        ast = parsed.ast;
        newPrecedents = parsed.refs;
      } catch (err) {
        parseError = err instanceof CellError ? err : new CellError("#ERROR", String(err));
      }
    }

    // Empty input → remove the cell entirely (if it existed).
    if (trimmed === "") {
      const existed = this.cells.has(ref);
      this.cells.delete(ref);
      this.graph.setPrecedents(ref, new Set());
      if (existed) changed.add(ref);
      // Cells that depended on this one need to be recomputed.
      this.recomputeDependents(ref, changed);
      return changed;
    }

    // Update the entry for this cell.
    let entry: CellEntry;
    if (parseError) {
      entry = {
        raw: trimmed,
        value: {
          kind: "error",
          code: "#ERROR",
          tooltip: friendlyMessage("#ERROR", parseError.message),
        },
      };
    } else if (ast) {
      entry = { raw: trimmed, ast, value: { kind: "empty" } };
    } else {
      // Plain value — number if parseable, else text.
      const asNum = Number(trimmed);
      if (trimmed.trim() !== "" && !isNaN(asNum) && isFinite(asNum)) {
        entry = { raw: trimmed, value: { kind: "number", value: asNum } };
      } else {
        entry = { raw: trimmed, value: { kind: "text", value: trimmed } };
      }
    }
    this.cells.set(ref, entry);
    this.graph.setPrecedents(ref, newPrecedents);

    // Cycle check (only if formula).
    if (ast) {
      const cycle = this.graph.findCycle(ref);
      if (cycle) {
        const path = cycle.join(" → ");
        for (const c of cycle) {
          const cur = this.cells.get(c);
          const newValue: CellValue = {
            kind: "error",
            code: "#CIRCULAR",
            tooltip: friendlyMessage("#CIRCULAR", path),
          };
          if (!cur) {
            this.cells.set(c, { raw: "", value: newValue });
          } else {
            cur.value = newValue;
          }
          changed.add(c);
        }
        // Still recompute dependents so cells outside the cycle reflect the error.
        this.recomputeDependents(ref, changed);
        return changed;
      }
    }

    // Evaluate this cell, then all transitive dependents in topo order.
    const order = this.graph.topoOrderFromDependents(ref);
    for (const r of order) {
      const before = this.cells.get(r)?.value;
      this.evaluateCell(r);
      const after = this.cells.get(r)?.value;
      if (!valueEquals(before, after)) changed.add(r);
    }

    if (!valueEquals(prevValue, this.cells.get(ref)?.value)) changed.add(ref);
    return changed;
  }

  private recomputeDependents(ref: string, changed: Set<string>): void {
    const order = this.graph.topoOrderFromDependents(ref).filter((r) => r !== ref);
    for (const r of order) {
      const before = this.cells.get(r)?.value;
      this.evaluateCell(r);
      const after = this.cells.get(r)?.value;
      if (!valueEquals(before, after)) changed.add(r);
    }
  }

  private evaluateCell(ref: string): void {
    const entry = this.cells.get(ref);
    if (!entry || !entry.ast) return; // not a formula → nothing to recompute
    try {
      const value = evaluate(entry.ast, (r) => this.resolveForFormula(r));
      if (!Number.isFinite(value)) {
        entry.value = {
          kind: "error",
          code: "#ERROR",
          tooltip: friendlyMessage("#ERROR", "Result is not a finite number"),
        };
      } else {
        entry.value = { kind: "number", value };
      }
    } catch (err) {
      if (err instanceof CellError) {
        entry.value = { kind: "error", code: err.code, tooltip: err.friendly };
      } else {
        entry.value = {
          kind: "error",
          code: "#ERROR",
          tooltip: friendlyMessage("#ERROR", String(err)),
        };
      }
    }
  }

  private resolveForFormula(ref: string): number {
    const coord = parseRef(ref);
    if (!coord || !isInBounds(coord, this.rows, this.cols)) {
      throw new CellError("#REF", friendlyMessage("#REF", ref));
    }
    const v = this.cells.get(ref)?.value ?? { kind: "empty" };
    switch (v.kind) {
      case "empty":
        return 0;
      case "number":
        return v.value;
      case "text":
        // Text in arithmetic — treat as error.
        throw new CellError(
          "#ERROR",
          `Cell ${ref} contains text ("${v.value}"), which can't be used in arithmetic.`,
        );
      case "error":
        // Propagate the error.
        throw new CellError(v.code, v.tooltip);
    }
  }

  // --- Serialization for save / undo ---

  serialize(): EngineSnapshot {
    const raw: Record<string, string> = {};
    for (const [ref, entry] of this.cells) {
      if (entry.raw !== "") raw[ref] = entry.raw;
    }
    return { rows: this.rows, cols: this.cols, raw };
  }

  load(snapshot: EngineSnapshot): void {
    this.cells.clear();
    this.graph.clear();
    this.rows = snapshot.rows;
    this.cols = snapshot.cols;
    // Set all plain values first (no dependencies), then formulas.
    const formulas: [string, string][] = [];
    for (const [ref, raw] of Object.entries(snapshot.raw)) {
      if (raw.startsWith("=")) formulas.push([ref, raw]);
      else this.setCellRaw(ref, raw);
    }
    for (const [ref, raw] of formulas) {
      this.setCellRaw(ref, raw);
    }
  }

  /** All cells that currently have a non-empty raw value. Useful for the UI. */
  allCells(): Array<{ ref: string; raw: string; value: CellValue }> {
    return Array.from(this.cells, ([ref, entry]) => ({
      ref,
      raw: entry.raw,
      value: entry.value,
    }));
  }
}

function valueEquals(a: CellValue | undefined, b: CellValue | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case "empty":
      return true;
    case "number":
      return a.value === (b as Extract<CellValue, { kind: "number" }>).value;
    case "text":
      return a.value === (b as Extract<CellValue, { kind: "text" }>).value;
    case "error":
      return (
        a.code === (b as Extract<CellValue, { kind: "error" }>).code &&
        a.tooltip === (b as Extract<CellValue, { kind: "error" }>).tooltip
      );
  }
}

export function displayValue(v: CellValue): string {
  switch (v.kind) {
    case "empty":
      return "";
    case "number":
      // Trim trailing zeros for cleaner display
      return Number.isInteger(v.value)
        ? String(v.value)
        : parseFloat(v.value.toFixed(10)).toString();
    case "text":
      return v.value;
    case "error":
      return v.code;
  }
}
