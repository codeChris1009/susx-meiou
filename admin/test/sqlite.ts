/**
 * D1 for the admin Worker's tests: an in-memory SQLite with the schema wrangler applies to D1 (api/migrations), as
 * api/tests/fakes.py does for meiou-api. D1 is SQLite, so the Worker's SQL runs here as it runs there
 */
import { readdirSync, readFileSync } from "node:fs"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"
import type { Database, Param, Statement } from "../src/store"

const MIGRATIONS = new URL("../../api/migrations/", import.meta.url)

/** A fresh database with every migration applied */
export function sqlite(): Database & { readonly raw: DatabaseSync } {
  const raw = new DatabaseSync(":memory:")
  for (const name of readdirSync(MIGRATIONS)
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    raw.exec(readFileSync(new URL(name, MIGRATIONS), "utf8"))
  }
  return {
    raw,
    prepare: (sql) => statement(raw, sql, []),
    // D1 runs a batch as one transaction
    batch: async (statements) => {
      raw.exec("BEGIN")
      try {
        for (const each of statements) await each.all()
        raw.exec("COMMIT")
      } catch (error) {
        raw.exec("ROLLBACK")
        throw error
      }
    },
  }
}

function statement(raw: DatabaseSync, sql: string, values: Param[]): Statement {
  const run = () => raw.prepare(sql).all(...(values as SQLInputValue[]))
  return {
    bind: (...next) => statement(raw, sql, next),
    all: async <T>() => ({ results: run() as T[] }),
    first: async <T>() => (run()[0] ?? null) as T | null,
  }
}
