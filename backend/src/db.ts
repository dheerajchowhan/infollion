import mongoose from "mongoose";

export async function connectDb(uri: string): Promise<void> {
  mongoose.set("strictQuery", true);
  let lastErr: unknown;
  // Retry a few times — useful in docker-compose where mongo may still be starting up.
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
      console.log(`[db] connected (attempt ${attempt})`);
      return;
    } catch (err) {
      lastErr = err;
      console.warn(`[db] connect failed (attempt ${attempt}), retrying in 2s…`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw lastErr;
}
