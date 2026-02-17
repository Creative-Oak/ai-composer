import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { runMigrations } from "../../src/main/state/migrations";

describe("db migrations", () => {
  it("is idempotent", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-composer-db-"));
    const dbPath = path.join(dir, "test.sqlite");
    const conn = new Database(dbPath);

    runMigrations(conn);
    runMigrations(conn);

    const rows = conn.prepare("SELECT version FROM schema_migrations").all() as { version: number }[];
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.version)).toEqual([1, 2]);
  });
});
