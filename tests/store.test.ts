import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CompanyStore } from "../server/store.js";

describe("company store", () => {
  it("persists the company state in SQLite", async () => {
    const dataDir = await mkdtemp(path.join(os.tmpdir(), "zozincompany-store-"));
    const first = new CompanyStore(dataDir);
    first.update((state) => {
      state.settings.companyName = "테스트 컴퍼니";
    });
    first.close();

    const second = new CompanyStore(dataDir);
    expect(second.load().settings.companyName).toBe("테스트 컴퍼니");
    second.close();
    await rm(dataDir, { recursive: true, force: true });
  });
});
