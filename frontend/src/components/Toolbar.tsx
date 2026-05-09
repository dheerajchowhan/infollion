import { useState } from "react";
import { useSheetStore } from "../store/sheetStore";
import { ShareDialog } from "./ShareDialog";

export function Toolbar() {
  const sheetName = useSheetStore((s) => s.sheetName);
  const setSheetMeta = useSheetStore((s) => s.setSheetMeta);
  const undo = useSheetStore((s) => s.undo);
  const redo = useSheetStore((s) => s.redo);
  const past = useSheetStore((s) => s.past.length);
  const future = useSheetStore((s) => s.future.length);
  const addRow = useSheetStore((s) => s.addRow);
  const addCol = useSheetStore((s) => s.addCol);
  const cols = useSheetStore((s) => s.cols);
  const saveStatus = useSheetStore((s) => s.saveStatus);
  const shareToken = useSheetStore((s) => s.shareToken);

  const [showShare, setShowShare] = useState(false);

  const status =
    saveStatus === "saving"
      ? "Saving…"
      : saveStatus === "saved"
        ? "All changes saved"
        : saveStatus === "error"
          ? "Couldn't save"
          : "Unsaved changes";

  return (
    <div className="toolbar">
      <input
        className="toolbar__name"
        value={sheetName}
        onChange={(e) => setSheetMeta({ name: e.target.value })}
      />
      <div className="toolbar__status" data-status={saveStatus}>
        {status}
      </div>
      <div className="toolbar__spacer" />
      <button onClick={undo} disabled={past === 0} title="Undo (Ctrl+Z)">
        ↶ Undo
      </button>
      <button onClick={redo} disabled={future === 0} title="Redo (Ctrl+Shift+Z)">
        ↷ Redo
      </button>
      <button onClick={addRow} title="Add a row at the bottom">
        + Row
      </button>
      <button onClick={addCol} disabled={cols >= 26} title="Add a column on the right">
        + Column
      </button>
      <button
        onClick={() => setShowShare(true)}
        disabled={!shareToken}
        title={shareToken ? "Share this sheet" : "Save the sheet first to enable sharing"}
      >
        Share
      </button>
      {showShare && shareToken && (
        <ShareDialog shareToken={shareToken} onClose={() => setShowShare(false)} />
      )}
    </div>
  );
}
