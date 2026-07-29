import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, type AppContext } from "../server/app.js";
import { CompanyEventBus } from "../server/events.js";
import { SensitiveGrantStore } from "../server/permissions/grants.js";
import { canonicalPath } from "../server/permissions/sensitive-paths.js";
import { CompanyStore } from "../server/store.js";

const stores: CompanyStore[] = [];
const directories: string[] = [];

afterEach(async () => {
  stores.splice(0).forEach((store) => store.close());
  await Promise.all(
    directories.splice(0).map((target) => rm(target, { recursive: true, force: true }))
  );
});

async function context(sessionToken = ""): Promise<AppContext> {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), "zozincompany-api-"));
  directories.push(dataDir);
  const store = new CompanyStore(dataDir);
  stores.push(store);
  return {
    store,
    events: new CompanyEventBus(),
    codex: {
      status: () => ({ available: true, detail: "test" }),
      listModels: vi.fn(async () => [
        { id: "default", displayName: "Codex 기본 모델", isDefault: true }
      ])
    },
    scheduler: {
      stats: () => ({ activeTurns: 0, queuedItems: 0 }),
      kick: vi.fn()
    },
    grants: new SensitiveGrantStore(dataDir),
    dataDir,
    appRoot: process.cwd(),
    sessionToken
  } as unknown as AppContext;
}

describe("local API", () => {
  it("requires the Electron session token when configured", async () => {
    const app = createApp(await context("local-session"));
    await request(app).get("/api/health").expect(401);
    await request(app)
      .get("/api/health")
      .set("x-zozin-session", "local-session")
      .expect(200);
  });

  it("creates separate approval-gated cards in individual mode", async () => {
    const appContext = await context();
    const app = createApp(appContext);
    const response = await request(app)
      .post("/api/work-items")
      .send({
        title: "병렬 조사",
        request: "각자 독립적으로 조사한다.",
        employeeIds: ["employee-01", "employee-02"],
        leadEmployeeId: "employee-01",
        mode: "individual",
        kind: "task",
        writeAccess: false,
        acceptanceCriteria: ["각 결과를 보고한다."]
      })
      .expect(201);

    expect(response.body.workItems).toHaveLength(2);
    expect(response.body.approvals).toHaveLength(2);
    expect(
      appContext.store.load().employees
        .slice(0, 2)
        .every((employee) => employee.status === "waiting_approval")
    ).toBe(true);

    await request(app)
      .post(`/api/approvals/${response.body.approvals[0].id}/approve`)
      .expect(200);
    expect(appContext.store.load().workItems[0].status).toBe("queued");
  });

  it("keeps write work blocked until discovered sensitive files are approved", async () => {
    const appContext = await context();
    const app = createApp(appContext);
    const projectRoot = path.join(appContext.dataDir, "project");
    await mkdir(projectRoot);
    await writeFile(path.join(projectRoot, ".env"), "TEST_SECRET=hidden", "utf8");
    const projectResponse = await request(app)
      .post("/api/projects")
      .send({
        name: "민감 프로젝트",
        client: "내부",
        rootPath: projectRoot,
        description: "",
        acceptanceCriteria: [],
        assignedEmployeeIds: ["employee-01"],
        estimatedRevenue: 0,
        estimatedCost: 0
      })
      .expect(201);
    const workResponse = await request(app)
      .post("/api/work-items")
      .send({
        title: "코드 수정",
        request: "코드를 수정한다.",
        projectId: projectResponse.body.project.id,
        employeeIds: ["employee-01"],
        leadEmployeeId: "employee-01",
        mode: "individual",
        kind: "task",
        writeAccess: true,
        acceptanceCriteria: ["검증한다."]
      })
      .expect(201);

    await request(app)
      .post(`/api/approvals/${workResponse.body.approvals[0].id}/approve`)
      .expect(200);
    let state = appContext.store.load();
    expect(state.workItems.at(-1)?.status).toBe("awaiting_approval");
    const sensitive = state.approvals.find(
      (approval) =>
        approval.type === "sensitive_read" &&
        approval.workItemId === workResponse.body.workItems[0].id
    );
    expect(sensitive?.path).toBe(canonicalPath(path.resolve(projectRoot, ".env")));

    await request(app)
      .post(`/api/approvals/${sensitive?.id}/approve`)
      .expect(200);
    state = appContext.store.load();
    expect(state.workItems.at(-1)?.status).toBe("queued");
  });
});
