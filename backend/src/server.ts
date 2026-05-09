import express from "express";
import cors from "cors";
import { connectDb } from "./db";
import { sheetsRouter } from "./routes/sheets";

const PORT = parseInt(process.env.PORT || "4000", 10);
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/spreadsheet";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "*";

async function main() {
  const app = express();

  app.use(cors({ origin: CORS_ORIGIN }));
  app.use(express.json({ limit: "256kb" }));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api", sheetsRouter);

  // Generic error handler so failed validation doesn't take down the process.
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error("[err]", err);
      res.status(500).json({ error: "internal error" });
    },
  );

  await connectDb(MONGO_URI);
  app.listen(PORT, () => {
    console.log(`[server] listening on :${PORT}`);
  });
}

main().catch((err) => {
  console.error("[fatal]", err);
  process.exit(1);
});
