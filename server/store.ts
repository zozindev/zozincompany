import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { CompanyState } from "../shared/types.js";
import { createDefaultState } from "./domain/default-state.js";

export class CompanyStore {
  private readonly db: DatabaseSync;

  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.db = new DatabaseSync(path.join(dataDir, "zozincompany.sqlite"));
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS company_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        schema_version INTEGER NOT NULL,
        json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    const existing = this.db.prepare("SELECT id FROM company_state WHERE id = 1").get();
    if (!existing) {
      this.save(createDefaultState());
    }
  }

  load(): CompanyState {
    const row = this.db
      .prepare("SELECT json FROM company_state WHERE id = 1")
      .get() as { json: string } | undefined;
    if (!row) {
      const initial = createDefaultState();
      this.save(initial);
      return initial;
    }
    return JSON.parse(row.json) as CompanyState;
  }

  save(state: CompanyState): CompanyState {
    this.db
      .prepare(
        `INSERT INTO company_state (id, schema_version, json, updated_at)
         VALUES (1, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           schema_version = excluded.schema_version,
           json = excluded.json,
           updated_at = excluded.updated_at`
      )
      .run(state.schemaVersion, JSON.stringify(state), new Date().toISOString());
    return state;
  }

  update(mutator: (state: CompanyState) => void): CompanyState {
    const state = this.load();
    mutator(state);
    return this.save(state);
  }

  reset(): CompanyState {
    return this.save(createDefaultState());
  }

  close(): void {
    this.db.close();
  }
}
