import { useEffect, useLayoutEffect, useRef } from "react";
import { useSheetStore } from "../store/sheetStore";

export function FormulaBar() {
  const active = useSheetStore((s) => s.active);
  const editing = useSheetStore((s) => s.editing);
  const editingDraft = useSheetStore((s) => s.editingDraft);
  const editingCursor = useSheetStore((s) => s.editingCursor);
  const pointerMode = useSheetStore((s) => s.pointerMode);
  // Re-read raw value when versions/tick change (for non-editing display)
  useSheetStore((s) => s.versions);
  useSheetStore((s) => s.globalTick);
  const raw = useSheetStore((s) => s.engine.getRaw(active));
  const value = useSheetStore((s) => s.engine.getValue(active));

  const beginEdit = useSheetStore((s) => s.beginEdit);
  const setDraft = useSheetStore((s) => s.setDraft);
  const commitEdit = useSheetStore((s) => s.commitEdit);
  const cancelEdit = useSheetStore((s) => s.cancelEdit);
  const pointerMove = useSheetStore((s) => s.pointerMove);

  const inputRef = useRef<HTMLInputElement>(null);

  // When editing externally, the input should reflect the store cursor too.
  useLayoutEffect(() => {
    if (editing && inputRef.current && document.activeElement === inputRef.current) {
      const input = inputRef.current;
      if (
        input.selectionStart !== editingCursor ||
        input.selectionEnd !== editingCursor
      ) {
        try {
          input.setSelectionRange(editingCursor, editingCursor);
        } catch {
          /* ignore */
        }
      }
    }
  }, [editing, editingDraft, editingCursor]);

  const displayValue = editing ? editingDraft : raw;

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!editing) {
      // First keystroke in formula bar: start editing the active cell.
      const cursor = e.target.selectionStart ?? e.target.value.length;
      beginEdit(active, e.target.value);
      // Cursor position is forced to end by beginEdit, so set it explicitly to where the user typed.
      setDraft(e.target.value, cursor);
      return;
    }
    const cursor = e.target.selectionStart ?? e.target.value.length;
    setDraft(e.target.value, cursor);
  };

  const trackCursor = (e: React.SyntheticEvent<HTMLInputElement>) => {
    if (!editing) return;
    const input = e.currentTarget;
    const cursor = input.selectionStart ?? input.value.length;
    if (cursor !== editingCursor) {
      setDraft(input.value, cursor);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitEdit("none");
      (e.target as HTMLInputElement).blur();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      cancelEdit();
      (e.target as HTMLInputElement).blur();
      return;
    }
    if (
      e.key === "ArrowUp" ||
      e.key === "ArrowDown" ||
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight"
    ) {
      if (editing && pointerMode) {
        e.preventDefault();
        if (e.key === "ArrowUp") pointerMove(-1, 0);
        else if (e.key === "ArrowDown") pointerMove(1, 0);
        else if (e.key === "ArrowLeft") pointerMove(0, -1);
        else if (e.key === "ArrowRight") pointerMove(0, 1);
      }
    }
  };

  const onFocus = () => {
    if (!editing) beginEdit(active);
  };

  const onBlur = () => {
    if (editing) commitEdit("none");
  };

  // Reset displayed value when active cell changes and we're not editing.
  useEffect(() => {
    if (!editing && inputRef.current) {
      inputRef.current.value = raw;
    }
  }, [raw, active, editing]);

  const errorTooltip = value.kind === "error" ? value.tooltip : "";

  return (
    <div className="formula-bar">
      <div className="formula-bar__ref">{active}</div>
      <div className="formula-bar__divider" />
      <input
        ref={inputRef}
        className="formula-bar__input"
        value={displayValue}
        placeholder="Enter a value or =formula"
        onChange={onChange}
        onSelect={trackCursor}
        onClick={trackCursor}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
      />
      {errorTooltip && (
        <div className="formula-bar__error" title={errorTooltip}>
          {errorTooltip}
        </div>
      )}
    </div>
  );
}
