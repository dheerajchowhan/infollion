import { useEffect } from "react";
import { useSheetStore } from "../store/sheetStore";
import { toRef, colToLetters } from "../engine/cellRef";
import { Cell } from "./Cell";

export function Spreadsheet() {
  const rows = useSheetStore((s) => s.rows);
  const cols = useSheetStore((s) => s.cols);
  // Subscribe to versions/globalTick so the grid re-evaluates cell content on changes.
  useSheetStore((s) => s.versions);
  useSheetStore((s) => s.globalTick);

  const editing = useSheetStore((s) => s.editing);
  const active = useSheetStore((s) => s.active);
  const moveActive = useSheetStore((s) => s.moveActive);
  const beginEdit = useSheetStore((s) => s.beginEdit);
  const commitCell = useSheetStore((s) => s.commitCell);
  const undo = useSheetStore((s) => s.undo);
  const redo = useSheetStore((s) => s.redo);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Undo / redo are global
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }

      if (editing) return; // editing keys handled by the input

      switch (e.key) {
        case "ArrowUp":
          e.preventDefault();
          moveActive(-1, 0);
          break;
        case "ArrowDown":
          e.preventDefault();
          moveActive(1, 0);
          break;
        case "ArrowLeft":
          e.preventDefault();
          moveActive(0, -1);
          break;
        case "ArrowRight":
          e.preventDefault();
          moveActive(0, 1);
          break;
        case "Enter":
        case "F2":
          e.preventDefault();
          beginEdit(active);
          break;
        case "Tab":
          e.preventDefault();
          moveActive(0, e.shiftKey ? -1 : 1);
          break;
        case "Delete":
        case "Backspace":
          e.preventDefault();
          commitCell(active, "");
          break;
        default:
          // Start editing on any printable key, seeding the draft with the typed char.
          if (e.key.length === 1 && !mod) {
            e.preventDefault();
            beginEdit(active, e.key);
          }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, active, moveActive, beginEdit, commitCell, undo, redo]);

  return (
    <div className="grid-wrap">
      <table className="grid">
        <thead>
          <tr>
            <th className="corner" />
            {Array.from({ length: cols }, (_, c) => (
              <th key={c} className="col-header">
                {colToLetters(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>
              <th className="row-header">{r + 1}</th>
              {Array.from({ length: cols }, (_, c) => {
                const ref = toRef({ col: c, row: r });
                return (
                  <td key={ref} className="cell-td">
                    <Cell cellRef={ref} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
