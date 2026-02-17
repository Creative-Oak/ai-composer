declare module "better-sqlite3" {
  interface Statement<Result = unknown> {
    run(...params: unknown[]): unknown;
    get(...params: unknown[]): Result | undefined;
    all(...params: unknown[]): Result[];
  }

  class BetterSqlite3Database {
    pragma(statement: string): unknown;
    exec(sql: string): unknown;
    prepare<Result = unknown>(sql: string): Statement<Result>;
  }

  interface BetterSqlite3Constructor {
    new (filename: string, options?: Record<string, unknown>): BetterSqlite3Database;
  }

  namespace Database {
    export type Database = BetterSqlite3Database;
  }

  const Database: BetterSqlite3Constructor;
  export default Database;
}
