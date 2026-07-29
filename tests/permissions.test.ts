import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CompanyFileService } from "../server/company-files/service.js";
import { SensitiveGrantStore } from "../server/permissions/grants.js";
import {
  isInsideRoot,
  isSensitivePath
} from "../server/permissions/sensitive-paths.js";

const cleanup: string[] = [];

afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((target) => rm(target, { recursive: true, force: true })));
});

describe("local file boundaries", () => {
  it("recognizes project containment and sensitive files", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "zozincompany-permissions-"));
    cleanup.push(root);
    await mkdir(path.join(root, "src"));
    expect(isInsideRoot(path.join(root, "src"), root)).toBe(true);
    expect(isInsideRoot(path.resolve(root, ".."), root)).toBe(false);
    expect(isSensitivePath(path.join(root, ".env"))).toBe(true);
    expect(isSensitivePath(path.join(root, "src", "index.ts"))).toBe(false);
  });

  it("requires and honors a time-limited grant for sensitive reads", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "zozincompany-grant-"));
    cleanup.push(root);
    const dataDir = path.join(root, "data");
    const secretPath = path.join(root, ".env");
    await writeFile(secretPath, "PRIVATE_VALUE=hidden", "utf8");
    const grants = new SensitiveGrantStore(dataDir);
    const files = new CompanyFileService(grants.filePath, "employee-01", "work-01");

    await expect(files.readText(secretPath)).rejects.toThrow(
      "SENSITIVE_READ_APPROVAL_REQUIRED"
    );
    await grants.grant({
      path: secretPath,
      employeeId: "employee-01",
      workItemId: "work-01"
    });
    await expect(files.readText(secretPath)).resolves.toMatchObject({
      content: "PRIVATE_VALUE=hidden",
      truncated: false
    });
  });
});
