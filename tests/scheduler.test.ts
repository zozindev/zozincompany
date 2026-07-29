import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { WorkItem } from "../shared/types.js";
import { CompanyEventBus } from "../server/events.js";
import { Scheduler } from "../server/scheduler/Scheduler.js";
import { CompanyStore } from "../server/store.js";

async function waitFor(predicate: () => boolean, timeout = 3_000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeout) throw new Error("scheduler test timed out");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe("scheduler", () => {
  it("caps turns at three and serializes writes to the same project", async () => {
    const dataDir = await mkdtemp(path.join(os.tmpdir(), "zozincompany-scheduler-"));
    const projectRoot = await mkdtemp(path.join(os.tmpdir(), "zozincompany-project-"));
    const store = new CompanyStore(dataDir);
    let active = 0;
    let peak = 0;
    let sameProjectActive = 0;
    let sameProjectPeak = 0;
    const codex = {
      runTurn: async ({ prompt }: { prompt: string }) => {
        active += 1;
        peak = Math.max(peak, active);
        if (prompt.includes(`루트: ${projectRoot}`)) {
          sameProjectActive += 1;
          sameProjectPeak = Math.max(sameProjectPeak, sameProjectActive);
        }
        await new Promise((resolve) => setTimeout(resolve, 60));
        active -= 1;
        if (prompt.includes(`루트: ${projectRoot}`)) sameProjectActive -= 1;
        return { threadId: `thread-${Date.now()}`, content: "완료" };
      }
    };
    const scheduler = new Scheduler(
      store,
      new CompanyEventBus(),
      codex as never,
      process.cwd()
    );
    const createdAt = new Date().toISOString();
    const items: WorkItem[] = Array.from({ length: 4 }, (_, index) => ({
      id: `work-${index}`,
      title: `작업 ${index}`,
      request: "테스트",
      projectId: index < 2 ? "project-shared" : undefined,
      employeeIds: [`employee-0${index + 1}`],
      leadEmployeeId: `employee-0${index + 1}`,
      mode: "individual",
      kind: "task",
      status: "queued",
      writeAccess: index < 2,
      acceptanceCriteria: ["완료"],
      createdAt,
      approvedAt: createdAt
    }));
    store.update((state) => {
      state.projects.push({
        id: "project-shared",
        name: "공유 프로젝트",
        client: "내부",
        rootPath: projectRoot,
        stage: "delivery",
        description: "",
        acceptanceCriteria: [],
        assignedEmployeeIds: [],
        estimatedRevenue: 0,
        estimatedCost: 0,
        progress: 0,
        risk: "low",
        recipes: [],
        createdAt,
        updatedAt: createdAt
      });
      state.workItems.push(...items);
    });

    scheduler.kick();
    await waitFor(() =>
      store.load().workItems.every((item) => item.status === "completed")
    );
    expect(peak).toBeLessThanOrEqual(3);
    expect(peak).toBe(3);
    expect(sameProjectPeak).toBe(1);

    store.close();
    await rm(dataDir, { recursive: true, force: true });
    await rm(projectRoot, { recursive: true, force: true });
  });
});
