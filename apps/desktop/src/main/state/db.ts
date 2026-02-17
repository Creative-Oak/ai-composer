import Database from "better-sqlite3";
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { runMigrations } from "./migrations";

export interface AppDatabase {
  conn: Database.Database;
}

export function createDatabase(dbPath?: string): AppDatabase {
  const resolved = dbPath ?? path.join(app.getPath("userData"), "beam.sqlite");
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  const conn = new Database(resolved);
  conn.pragma("journal_mode = WAL");
  runMigrations(conn);
  return { conn };
}
