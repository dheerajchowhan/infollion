import { useEffect, useState } from "react";
import { Toolbar } from "./components/Toolbar";
import { FormulaBar } from "./components/FormulaBar";
import { Spreadsheet } from "./components/Spreadsheet";
import { useSheetStore } from "./store/sheetStore";
import { api } from "./api/sheets";
import { useAutoSave } from "./hooks/useAutoSave";

type LoadState = "loading" | "ready" | "error";

export function App() {
  const loadSnapshot = useSheetStore((s) => s.loadSnapshot);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [errorMsg, setErrorMsg] = useState("");

  // Decide what to load from the URL.
  useEffect(() => {
    const path = window.location.pathname;
    const shareMatch = /^\/s\/([A-Za-z0-9-]+)$/.exec(path);
    const idMatch = /^\/([a-f0-9]{24})$/.exec(path);

    const startFresh = () => {
      // Drop in a tiny demo so first-time users see what it can do.
      loadSnapshot(
        {
          rows: 10,
          cols: 10,
          raw: {
            A1: "Item",
            B1: "Qty",
            C1: "Price",
            D1: "Total",
            A2: "Apples",
            B2: "3",
            C2: "1.5",
            D2: "=B2*C2",
            A3: "Bread",
            B3: "2",
            C3: "4",
            D3: "=B3*C3",
            A4: "Coffee",
            B4: "1",
            C4: "12",
            D4: "=B4*C4",
            A5: "",
            B5: "",
            C5: "Total",
            D5: "=D2+D3+D4",
          },
        },
        { id: null, name: "Welcome to Sheets", shareToken: null },
      );
      // After loading the demo, immediately mark unsaved so auto-save creates a sheet
      useSheetStore.setState({ saveStatus: "idle" });
      setLoadState("ready");
    };

    if (shareMatch) {
      api
        .getByShareToken(shareMatch[1])
        .then((sheet) => {
          loadSnapshot(
            { rows: sheet.rows, cols: sheet.cols, raw: sheet.cells },
            { id: sheet.id, name: sheet.name, shareToken: sheet.shareToken },
          );
          setLoadState("ready");
        })
        .catch((err) => {
          setErrorMsg(err.message);
          setLoadState("error");
        });
    } else if (idMatch) {
      api
        .getSheet(idMatch[1])
        .then((sheet) => {
          loadSnapshot(
            { rows: sheet.rows, cols: sheet.cols, raw: sheet.cells },
            { id: sheet.id, name: sheet.name, shareToken: sheet.shareToken },
          );
          setLoadState("ready");
        })
        .catch((err) => {
          setErrorMsg(err.message);
          setLoadState("error");
        });
    } else {
      startFresh();
    }
  }, [loadSnapshot]);

  useAutoSave();

  if (loadState === "loading") {
    return (
      <div className="app">
        <div className="empty-state">Loading…</div>
      </div>
    );
  }

  if (loadState === "error") {
    return (
      <div className="app">
        <div className="empty-state">
          <p>Couldn't load that sheet — {errorMsg}.</p>
          <p>
            <a href="/">Start a new sheet</a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <Toolbar />
      <FormulaBar />
      <Spreadsheet />
    </div>
  );
}
