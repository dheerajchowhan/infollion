import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import { Sheet, validateCellsPayload, validateDims, VERSION_CAP } from "../models/Sheet";

export const sheetsRouter = Router();

function publicSheet(s: any) {
  return {
    id: s._id.toString(),
    name: s.name,
    cells: s.cells,
    rows: s.rows,
    cols: s.cols,
    shareToken: s.shareToken,
    updatedAt: s.updatedAt,
    createdAt: s.createdAt,
  };
}

// Create a new (empty) sheet.
sheetsRouter.post("/sheets", async (req: Request, res: Response) => {
  const { name = "Untitled sheet", rows = 10, cols = 10, cells = {} } = req.body ?? {};
  const dims = validateDims(rows, cols);
  if (!dims.ok) return res.status(400).json({ error: dims.reason });
  const cellsCheck = validateCellsPayload(cells);
  if (!cellsCheck.ok) return res.status(400).json({ error: cellsCheck.reason });
  const sheet = await Sheet.create({
    name: String(name).slice(0, 200),
    rows,
    cols,
    cells: cellsCheck.value,
    shareToken: randomUUID(),
    versions: [],
  });
  res.status(201).json(publicSheet(sheet));
});

// Load by id.
sheetsRouter.get("/sheets/:id", async (req: Request, res: Response) => {
  if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
    return res.status(400).json({ error: "invalid id" });
  }
  const sheet = await Sheet.findById(req.params.id);
  if (!sheet) return res.status(404).json({ error: "sheet not found" });
  res.json(publicSheet(sheet));
});

// Load by share token.
sheetsRouter.get("/sheets/share/:token", async (req: Request, res: Response) => {
  const sheet = await Sheet.findOne({ shareToken: req.params.token });
  if (!sheet) return res.status(404).json({ error: "sheet not found" });
  res.json(publicSheet(sheet));
});

// Auto-save: replace the cells, push the previous state into versions, trim.
sheetsRouter.put("/sheets/:id", async (req: Request, res: Response) => {
  if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
    return res.status(400).json({ error: "invalid id" });
  }
  const { name, rows, cols, cells } = req.body ?? {};
  const dims = validateDims(rows, cols);
  if (!dims.ok) return res.status(400).json({ error: dims.reason });
  const cellsCheck = validateCellsPayload(cells);
  if (!cellsCheck.ok) return res.status(400).json({ error: cellsCheck.reason });

  const sheet = await Sheet.findById(req.params.id);
  if (!sheet) return res.status(404).json({ error: "sheet not found" });

  // Push previous state into versions
  sheet.versions.push({
    cells: sheet.cells,
    rows: sheet.rows,
    cols: sheet.cols,
    savedAt: new Date(),
  });
  if (sheet.versions.length > VERSION_CAP) {
    sheet.versions.splice(0, sheet.versions.length - VERSION_CAP);
  }

  sheet.cells = cellsCheck.value!;
  sheet.rows = rows;
  sheet.cols = cols;
  if (typeof name === "string") sheet.name = name.slice(0, 200);
  await sheet.save();

  res.json(publicSheet(sheet));
});

// List version metadata.
sheetsRouter.get("/sheets/:id/versions", async (req: Request, res: Response) => {
  if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
    return res.status(400).json({ error: "invalid id" });
  }
  const sheet = await Sheet.findById(req.params.id, { versions: 1 });
  if (!sheet) return res.status(404).json({ error: "sheet not found" });
  res.json(
    sheet.versions.map((v: any, i: number) => ({
      index: i,
      savedAt: v.savedAt,
      cellCount: Object.keys(v.cells || {}).length,
      rows: v.rows,
      cols: v.cols,
    })),
  );
});

// Restore a version.
sheetsRouter.post("/sheets/:id/restore", async (req: Request, res: Response) => {
  if (!/^[a-fA-F0-9]{24}$/.test(req.params.id)) {
    return res.status(400).json({ error: "invalid id" });
  }
  const { versionIndex } = req.body ?? {};
  if (typeof versionIndex !== "number") {
    return res.status(400).json({ error: "versionIndex (number) required" });
  }
  const sheet = await Sheet.findById(req.params.id);
  if (!sheet) return res.status(404).json({ error: "sheet not found" });
  if (versionIndex < 0 || versionIndex >= sheet.versions.length) {
    return res.status(400).json({ error: "version out of range" });
  }
  const v = sheet.versions[versionIndex];
  // Save current as a new version before restoring
  sheet.versions.push({
    cells: sheet.cells,
    rows: sheet.rows,
    cols: sheet.cols,
    savedAt: new Date(),
  });
  if (sheet.versions.length > VERSION_CAP) {
    sheet.versions.splice(0, sheet.versions.length - VERSION_CAP);
  }
  sheet.cells = v.cells;
  sheet.rows = v.rows;
  sheet.cols = v.cols;
  await sheet.save();
  res.json(publicSheet(sheet));
});
