import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { runMigrations } from "../../src/main/state/migrations";
import { WorkspaceRepository } from "../../src/main/state/repositories";

describe("workspace repository", () => {
  it("creates and reopens existing workspace", () => {
    const conn = new Database(":memory:");
    runMigrations(conn);
    const repo = new WorkspaceRepository(conn);

    const first = repo.openOrCreate("/tmp/example-repo");
    const second = repo.openOrCreate("/tmp/example-repo");

    expect(first.id).toBe(second.id);
    expect(repo.list().length).toBe(1);
  });
});
