import { memo, useEffect, useLayoutEffect, useRef } from "react";
import { useSheetStore } from "../store/sheetStore";
import { displayValue } from "../engine/engine";

interface Props {
  cellRef: string;
}

function CellInner({ cellRef }: Props) {
  const value = useSheetStore((s) => s.engine.getValue(cellRef));
  const isActive = useSheetStore((s) => s.active === cellRef);
  const isEditing = useSheetStore((s) => s.active === cellRef && s.editing);
  const editingDraft = useSheetStore((s) => s.editingDraft);
  const editingCursor = useSheetStore((s) => s.editingCursor);
  const pointerMode = useSheetStore((s) => s.pointerMode);
  const isPointerTarget = useSheetStore(
    (s) => s.editing && s.pointerMode && s.pointerRef === cellRef && s.active !== cellRef,
  );

  const beginEdit = useSheetStore((s) => s.beginEdit);
  const setDraft = useSheetStore((s) => s.setDraft);
  const commitEdit = useSheetStore((s) => s.commitEdit);
  const cancelEdit = useSheetStore((s) => s.cancelEdit);
  const pointerMove = useSheetStore((s) => s.pointerMove);
  const pointerSelect = useSheetStore((s) => s.pointerSelect);
  const setActive = useSheetStore((s) => s.setActive);

  const inputRef = useRef<HTMLInputElement>(null);
  const cellDivRef = useRef<HTMLDivElement>(null);

  // Keep the input's caret in sync with the store's cursor when the store
  // updates the draft from outside (e.g., after a pointer-mode insertion).
  useLayoutEffect(() => {
    if (isEditing && inputRef.current) {
      const input = inputRef.current;
      if (document.activeElement !== input) {
        input.focus();
      }
      // Only set selection if it differs — avoids fighting with native caret movement.
      if (
        input.selectionStart !== editingCursor ||
        input.selectionEnd !== editingCursor
      ) {
        try {
          input.setSelectionRange(editingCursor, editingCursor);
        } catch {
          // ignore (input may not be in DOM yet)
        }
      }
    }
  }, [isEditing, editingDraft, editingCursor]);

  // Scroll active cell into view (for larger grids)
  useEffect(() => {
    if (isActive && !isEditing && cellDivRef.current) {
      cellDivRef.current.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [isActive, isEditing]);

  const display = displayValue(value);
  const isError = value.kind === "error";
  const tooltip = isError ? value.tooltip : "";

  // Track whether the most recent mousedown was a pointer-mode insertion so
  // the subsequent click event can skip the commit-and-switch logic.
  const justInsertedRef = useRef(false);

  // Mousedown is handled before blur — we preventDefault here to keep focus
  // on the editing input so its onBlur doesn't fire (and commit prematurely).
  // The actual ref insertion runs here too; the matching onClick is a no-op.
  const onMouseDown = (e: React.MouseEvent) => {
    const state = useSheetStore.getState();
    const editingCell = state.editing ? state.active : null;
    if (
      editingCell &&
      editingCell !== cellRef &&
      state.pointerMode &&
      state.editingDraft.startsWith("=")
    ) {
      e.preventDefault();
      pointerSelect(cellRef);
      justInsertedRef.current = true;
      return;
    }
    // Otherwise let the default click flow (onClick / onDoubleClick) run.
  };

  const onClick = () => {
    if (justInsertedRef.current) {
      // We just did a pointer-mode insertion; don't commit or switch active.
      justInsertedRef.current = false;
      return;
    }
    const state = useSheetStore.getState();
    if (state.editing && state.active !== cellRef) {
      commitEdit("none");
    }
    if (!isActive) setActive(cellRef);
  };

  const onDoubleClick = () => {
    setActive(cellRef);
    beginEdit(cellRef);
  };

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cursor = e.target.selectionStart ?? e.target.value.length;
    setDraft(e.target.value, cursor);
  };

  const trackCursor = (e: React.SyntheticEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const cursor = input.selectionStart ?? input.value.length;
    if (cursor !== editingCursor) {
      // Update only the cursor (and recomputed pointerMode), keep draft.
      setDraft(input.value, cursor);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitEdit(e.shiftKey ? "up" : "down");
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      commitEdit(e.shiftKey ? "left" : "right");
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      cancelEdit();
      return;
    }
    if (
      e.key === "ArrowUp" ||
      e.key === "ArrowDown" ||
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight"
    ) {
      // Always stop propagation so the global handler doesn't move active.
      e.stopPropagation();
      if (pointerMode) {
        e.preventDefault();
        if (e.key === "ArrowUp") pointerMove(-1, 0);
        else if (e.key === "ArrowDown") pointerMove(1, 0);
        else if (e.key === "ArrowLeft") pointerMove(0, -1);
        else if (e.key === "ArrowRight") pointerMove(0, 1);
      }
      // If not in pointer mode, default browser behavior moves the caret in the input.
    }
  };

  return (
    <div
      ref={cellDivRef}
      className={
        "cell" +
        (isActive ? " cell--active" : "") +
        (isError ? " cell--error" : "") +
        (value.kind === "number" ? " cell--number" : "") +
        (isPointerTarget ? " cell--pointer" : "")
      }
      onMouseDown={onMouseDown}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      title={tooltip}
      data-ref={cellRef}
    >
      {isEditing ? (
        <input
          ref={inputRef}
          className="cell-input"
          value={editingDraft}
          onChange={onInputChange}
          onKeyDown={onKeyDown}
          onSelect={trackCursor}
          onClick={trackCursor}
          onBlur={() => {
            // Only commit if we're truly leaving the editing field. The
            // mousedown handler on other cells calls preventDefault to keep
            // focus, so blur means focus is going elsewhere (toolbar, body, etc.).
            const state = useSheetStore.getState();
            if (state.editing && state.active === cellRef) {
              commitEdit("none");
            }
          }}
        />
      ) : (
        <span className="cell-display">{display}</span>
      )}
    </div>
  );
}

export const Cell = memo(CellInner);
