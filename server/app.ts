import { existsSync, statSync } from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import type {
  Approval,
  CodexModel,
  CompanyState,
  Conversation,
  Opportunity,
  Project,
  ReleaseRecipe,
  WorkItem
} from "../shared/types.js";
import { AppServerClient } from "./codex/AppServerClient.js";
import { CompanyFileService } from "./company-files/service.js";
import { CompanyEventBus } from "./events.js";
import { discoverSensitivePaths } from "./permissions/discover.js";
import { SensitiveGrantStore } from "./permissions/grants.js";
import { canonicalPath, isInsideRoot, isSensitivePath } from "./permissions/sensitive-paths.js";
import { executeApprovedCommand } from "./releases/executor.js";
import { Scheduler } from "./scheduler/Scheduler.js";
import { CompanyStore } from "./store.js";
import { id, now } from "./utils/ids.js";

const employeeUpdateSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  title: z.string().trim().min(1).max(80).optional(),
  personality: z.string().trim().min(1).max(500).optional(),
  instruction: z.string().trim().min(1).max(3000).optional(),
  model: z.string().trim().min(1).max(100).optional(),
  reasoningEffort: z.string().trim().min(1).max(40).optional(),
  enabled: z.boolean().optional()
});

const projectSchema = z.object({
  name: z.string().trim().min(1).max(120),
  client: z.string().trim().max(120).default("내부 프로젝트"),
  rootPath: z.string().trim().min(1),
  description: z.string().trim().max(5000).default(""),
  acceptanceCriteria: z.array(z.string().trim().min(1)).max(30).default([]),
  assignedEmployeeIds: z.array(z.string()).max(20).default([]),
  estimatedRevenue: z.number().min(0).default(0),
  estimatedCost: z.number().min(0).default(0)
});

const opportunitySchema = z.object({
  title: z.string().trim().min(1).max(160),
  client: z.string().trim().min(1).max(120),
  value: z.number().min(0).default(0),
  probability: z.number().min(0).max(100).default(30),
  ownerEmployeeId: z.string().min(1),
  nextAction: z.string().trim().max(500).default("")
});

const chatSchema = z.object({
  employeeId: z.string().min(1),
  projectId: z.string().optional(),
  content: z.string().trim().min(1).max(30_000)
});

const workSchema = z.object({
  title: z.string().trim().min(1).max(160),
  request: z.string().trim().min(1).max(50_000),
  projectId: z.string().optional(),
  employeeIds: z.array(z.string()).min(1).max(20),
  leadEmployeeId: z.string().min(1),
  mode: z.enum(["individual", "collaboration"]),
  kind: z.enum(["task", "review"]).default("task"),
  writeAccess: z.boolean().default(true),
  acceptanceCriteria: z.array(z.string().trim().min(1)).max(30).default([])
});

const recipeSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(["check", "build", "push", "deploy", "custom"]),
  command: z.string().trim().min(1).max(4000),
  cwd: z.string().trim().min(1),
  requiresNetwork: z.boolean().default(false)
});

export interface AppContext {
  store: CompanyStore;
  events: CompanyEventBus;
  codex: AppServerClient;
  scheduler: Scheduler;
  grants: SensitiveGrantStore;
  dataDir: string;
  appRoot: string;
  sessionToken: string;
}

function activity(state: CompanyState, input: Omit<CompanyState["activities"][number], "id" | "createdAt">): void {
  state.activities.unshift({ id: id("activity"), createdAt: now(), ...input });
  state.activities = state.activities.slice(0, 500);
}

function validateProjectRoot(rootPath: string): string {
  const resolved = canonicalPath(rootPath);
  if (!existsSync(resolved) || !statSync(resolved).isDirectory()) {
    throw Object.assign(new Error("프로젝트 폴더를 찾을 수 없습니다."), { status: 400 });
  }
  return resolved;
}

function findOrCreateConversation(
  state: CompanyState,
  employeeId: string,
  projectId?: string
): Conversation {
  const existing = state.conversations.find(
    (conversation) =>
      conversation.employeeId === employeeId &&
      conversation.projectId === projectId
  );
  if (existing) return existing;
  const employee = state.employees.find((candidate) => candidate.id === employeeId);
  const project = state.projects.find((candidate) => candidate.id === projectId);
  const conversation: Conversation = {
    id: id("conversation"),
    employeeId,
    projectId,
    title: project ? `${project.name} · ${employee?.name || "직원"}` : `${employee?.name || "직원"} 1:1`,
    updatedAt: now()
  };
  state.conversations.push(conversation);
  return conversation;
}

function auth(context: AppContext) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!context.sessionToken) {
      next();
      return;
    }
    const token = request.header("x-zozin-session") || String(request.query.session || "");
    if (token !== context.sessionToken) {
      response.status(401).json({ error: "invalid local session" });
      return;
    }
    const origin = request.header("origin");
    if (origin && !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) && !/^http:\/\/localhost:\d+$/.test(origin)) {
      response.status(403).json({ error: "invalid origin" });
      return;
    }
    next();
  };
}

export function createApp(context: AppContext) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "2mb" }));
  app.use("/api", auth(context));

  app.get("/api/health", (_request, response) => {
    response.json({ ok: true, runtime: context.codex.status(), scheduler: context.scheduler.stats() });
  });

  app.get("/api/bootstrap", async (_request, response) => {
    let models: CodexModel[] = [{ id: "default", displayName: "Codex 기본 모델", isDefault: true }];
    try {
      models = await context.codex.listModels();
    } catch {
      // The UI remains operational for setup and project management without Codex.
    }
    const status = context.codex.status();
    response.json({
      state: context.store.load(),
      runtime: {
        codexAvailable: status.available,
        codexMode: status.available ? "app-server" : "unavailable",
        codexDetail: status.detail,
        ...context.scheduler.stats(),
        writableProjects: context.store.load().projects.map((project) => project.rootPath)
      },
      models
    });
  });

  app.get("/api/events", (request, response) => {
    response.setHeader("Content-Type", "text/event-stream");
    response.setHeader("Cache-Control", "no-cache");
    response.setHeader("Connection", "keep-alive");
    response.flushHeaders();
    response.write(`data: ${JSON.stringify({ type: "connected", timestamp: now() })}\n\n`);
    context.events.addClient(response);
    request.on("close", () => response.end());
  });

  app.patch("/api/settings", (request, response) => {
    const input = z
      .object({
        companyName: z.string().trim().min(1).max(80).optional(),
        representativeName: z.string().trim().min(1).max(40).optional(),
        maxConcurrentTurns: z.number().int().min(1).max(3).optional(),
        activeView: z.enum(["office", "projects", "sales", "approvals", "operations"]).optional()
      })
      .parse(request.body);
    const state = context.store.update((current) => Object.assign(current.settings, input));
    context.events.emit("state.updated", state);
    response.json(state);
  });

  app.patch("/api/employees/:employeeId", (request, response) => {
    const input = employeeUpdateSchema.parse(request.body);
    const state = context.store.update((current) => {
      const employee = current.employees.find((candidate) => candidate.id === request.params.employeeId);
      if (!employee) throw Object.assign(new Error("직원을 찾을 수 없습니다."), { status: 404 });
      Object.assign(employee, input);
      activity(current, {
        type: "employee.updated",
        title: `${employee.name} 설정 변경`,
        employeeId: employee.id
      });
    });
    context.events.emit("state.updated", state);
    response.json(state);
  });

  app.post("/api/projects", (request, response) => {
    const input = projectSchema.parse(request.body);
    const rootPath = validateProjectRoot(input.rootPath);
    const createdAt = now();
    const project: Project = {
      id: id("project"),
      ...input,
      rootPath,
      stage: "discovery",
      progress: 5,
      risk: "low",
      recipes: [],
      createdAt,
      updatedAt: createdAt
    };
    const state = context.store.update((current) => {
      current.projects.push(project);
      activity(current, {
        type: "project.created",
        title: `${project.name} 프로젝트 등록`,
        detail: project.rootPath,
        projectId: project.id
      });
    });
    context.events.emit("state.updated", state);
    response.status(201).json({ state, project });
  });

  app.patch("/api/projects/:projectId", (request, response) => {
    const input = z
      .object({
        name: z.string().trim().min(1).max(120).optional(),
        client: z.string().trim().max(120).optional(),
        description: z.string().trim().max(5000).optional(),
        stage: z.enum([
          "opportunity",
          "proposal",
          "contracted",
          "discovery",
          "delivery",
          "qa",
          "acceptance",
          "release",
          "maintenance",
          "closed"
        ]).optional(),
        acceptanceCriteria: z.array(z.string().trim().min(1)).max(30).optional(),
        assignedEmployeeIds: z.array(z.string()).max(20).optional(),
        estimatedRevenue: z.number().min(0).optional(),
        estimatedCost: z.number().min(0).optional(),
        progress: z.number().min(0).max(100).optional(),
        risk: z.enum(["low", "medium", "high"]).optional()
      })
      .parse(request.body);
    const state = context.store.update((current) => {
      const project = current.projects.find((candidate) => candidate.id === request.params.projectId);
      if (!project) throw Object.assign(new Error("프로젝트를 찾을 수 없습니다."), { status: 404 });
      Object.assign(project, input, { updatedAt: now() });
      activity(current, {
        type: "project.updated",
        title: `${project.name} 상태 변경`,
        projectId: project.id
      });
    });
    context.events.emit("state.updated", state);
    response.json(state);
  });

  app.post("/api/projects/:projectId/recipes", (request, response) => {
    const input = recipeSchema.parse(request.body);
    const state = context.store.update((current) => {
      const project = current.projects.find((candidate) => candidate.id === request.params.projectId);
      if (!project) throw Object.assign(new Error("프로젝트를 찾을 수 없습니다."), { status: 404 });
      if (!isInsideRoot(input.cwd, project.rootPath)) {
        throw Object.assign(new Error("레시피 작업 폴더는 프로젝트 내부여야 합니다."), { status: 400 });
      }
      const recipe: ReleaseRecipe = { id: id("recipe"), ...input, cwd: canonicalPath(input.cwd) };
      project.recipes.push(recipe);
      project.updatedAt = now();
    });
    context.events.emit("state.updated", state);
    response.status(201).json(state);
  });

  app.post("/api/projects/:projectId/recipes/:recipeId/request", (request, response) => {
    let approval: Approval | undefined;
    const state = context.store.update((current) => {
      const project = current.projects.find((candidate) => candidate.id === request.params.projectId);
      const recipe = project?.recipes.find((candidate) => candidate.id === request.params.recipeId);
      if (!project || !recipe) throw Object.assign(new Error("실행 레시피를 찾을 수 없습니다."), { status: 404 });
      approval = {
        id: id("approval"),
        type: "release",
        status: "pending",
        title: `${project.name} · ${recipe.name}`,
        description: `${recipe.cwd}\n${recipe.command}`,
        projectId: project.id,
        recipeId: recipe.id,
        commandSnapshot: recipe.command,
        createdAt: now()
      };
      current.approvals.unshift(approval);
      activity(current, {
        type: "approval.requested",
        title: `${recipe.name} 실행 승인 요청`,
        projectId: project.id
      });
    });
    context.events.emit("state.updated", state);
    response.status(201).json({ state, approval });
  });

  app.post("/api/opportunities", (request, response) => {
    const input = opportunitySchema.parse(request.body);
    const opportunity: Opportunity = {
      id: id("opportunity"),
      ...input,
      status: "lead",
      createdAt: now()
    };
    const state = context.store.update((current) => {
      current.opportunities.unshift(opportunity);
      activity(current, {
        type: "opportunity.created",
        title: `${opportunity.client} 영업기회 등록`,
        detail: opportunity.title,
        employeeId: opportunity.ownerEmployeeId
      });
    });
    context.events.emit("state.updated", state);
    response.status(201).json({ state, opportunity });
  });

  app.patch("/api/opportunities/:opportunityId", (request, response) => {
    const input = z
      .object({
        status: z.enum(["lead", "qualified", "proposal", "won", "lost"]).optional(),
        probability: z.number().min(0).max(100).optional(),
        nextAction: z.string().trim().max(500).optional(),
        value: z.number().min(0).optional()
      })
      .parse(request.body);
    const state = context.store.update((current) => {
      const opportunity = current.opportunities.find(
        (candidate) => candidate.id === request.params.opportunityId
      );
      if (!opportunity) throw Object.assign(new Error("영업기회를 찾을 수 없습니다."), { status: 404 });
      Object.assign(opportunity, input);
    });
    context.events.emit("state.updated", state);
    response.json(state);
  });

  app.post("/api/chat", (request, response) => {
    const input = chatSchema.parse(request.body);
    let conversation: Conversation | undefined;
    let workItem: WorkItem | undefined;
    const state = context.store.update((current) => {
      const employee = current.employees.find((candidate) => candidate.id === input.employeeId);
      if (!employee) throw Object.assign(new Error("직원을 찾을 수 없습니다."), { status: 404 });
      if (input.projectId && !current.projects.some((project) => project.id === input.projectId)) {
        throw Object.assign(new Error("프로젝트를 찾을 수 없습니다."), { status: 404 });
      }
      conversation = findOrCreateConversation(current, input.employeeId, input.projectId);
      current.messages.push({
        id: id("message"),
        conversationId: conversation.id,
        role: "user",
        content: input.content,
        createdAt: now()
      });
      workItem = {
        id: id("work"),
        title: `${employee.name}에게 상담`,
        request: input.content,
        projectId: input.projectId,
        employeeIds: [employee.id],
        leadEmployeeId: employee.id,
        mode: "individual",
        kind: "chat",
        status: "queued",
        writeAccess: false,
        acceptanceCriteria: ["파일을 수정하지 않고 상담과 보고만 제공한다."],
        sourceConversationId: conversation.id,
        createdAt: now(),
        approvedAt: now()
      };
      current.workItems.push(workItem);
      conversation.updatedAt = now();
    });
    context.events.emit("state.updated", state);
    context.scheduler.kick();
    response.status(202).json({ state, conversation, workItem });
  });

  app.post("/api/work-items", (request, response) => {
    const input = workSchema.parse(request.body);
    const created: WorkItem[] = [];
    const approvals: Approval[] = [];
    const state = context.store.update((current) => {
      if (input.projectId && !current.projects.some((project) => project.id === input.projectId)) {
        throw Object.assign(new Error("프로젝트를 찾을 수 없습니다."), { status: 404 });
      }
      const unknown = input.employeeIds.find(
        (employeeId) => !current.employees.some((employee) => employee.id === employeeId)
      );
      if (unknown) throw Object.assign(new Error("선택한 직원을 찾을 수 없습니다."), { status: 404 });
      const groups = input.mode === "individual" ? input.employeeIds.map((employeeId) => [employeeId]) : [input.employeeIds];
      for (const employeeIds of groups) {
        const leadEmployeeId =
          input.mode === "individual" ? employeeIds[0] : input.leadEmployeeId;
        const workItem: WorkItem = {
          id: id("work"),
          ...input,
          employeeIds,
          leadEmployeeId,
          status: "awaiting_approval",
          createdAt: now()
        };
        const approval: Approval = {
          id: id("approval"),
          type: "work",
          status: "pending",
          title: `${workItem.title} 업무 승인`,
          description: `${workItem.request}\n\n담당: ${employeeIds
            .map((employeeId) => current.employees.find((employee) => employee.id === employeeId)?.name)
            .filter(Boolean)
            .join(", ")}`,
          workItemId: workItem.id,
          projectId: workItem.projectId,
          employeeId: workItem.leadEmployeeId,
          createdAt: now()
        };
        current.workItems.push(workItem);
        current.approvals.unshift(approval);
        for (const employee of current.employees.filter((candidate) =>
          employeeIds.includes(candidate.id)
        )) {
          employee.status = "waiting_approval";
          employee.position = { x: 27, y: 18 };
          employee.currentWorkItemId = workItem.id;
        }
        created.push(workItem);
        approvals.push(approval);
      }
      activity(current, {
        type: "work.proposed",
        title: `${input.title} 업무카드 생성`,
        projectId: input.projectId,
        employeeId: input.leadEmployeeId
      });
    });
    context.events.emit("state.updated", state);
    response.status(201).json({ state, workItems: created, approvals });
  });

  app.post("/api/work-items/:workItemId/retry", (request, response) => {
    const state = context.store.update((current) => {
      const item = current.workItems.find((candidate) => candidate.id === request.params.workItemId);
      if (!item) throw Object.assign(new Error("업무를 찾을 수 없습니다."), { status: 404 });
      if (!["failed", "interrupted", "cancelled"].includes(item.status)) {
        throw Object.assign(new Error("실패·중단된 업무만 다시 실행할 수 있습니다."), { status: 409 });
      }
      item.status = "queued";
      delete item.error;
      delete item.completedAt;
    });
    context.events.emit("state.updated", state);
    context.scheduler.kick();
    response.json(state);
  });

  app.post("/api/work-items/:workItemId/cancel", (request, response) => {
    const state = context.store.update((current) => {
      const item = current.workItems.find((candidate) => candidate.id === request.params.workItemId);
      if (!item) throw Object.assign(new Error("업무를 찾을 수 없습니다."), { status: 404 });
      if (!["awaiting_approval", "queued"].includes(item.status)) {
        throw Object.assign(new Error("대기 중인 업무만 취소할 수 있습니다."), { status: 409 });
      }
      item.status = "cancelled";
      item.completedAt = now();
      for (const approval of current.approvals.filter(
        (candidate) => candidate.workItemId === item.id && candidate.status === "pending"
      )) {
        approval.status = "rejected";
        approval.decidedAt = now();
      }
    });
    context.events.emit("state.updated", state);
    response.json(state);
  });

  app.post("/api/sensitive-read/request", (request, response) => {
    const input = z
      .object({
        path: z.string().trim().min(1),
        employeeId: z.string().min(1),
        workItemId: z.string().optional()
      })
      .parse(request.body);
    const targetPath = canonicalPath(input.path);
    if (!isSensitivePath(targetPath)) {
      response.status(400).json({ error: "민감 파일로 분류되지 않은 경로입니다." });
      return;
    }
    let approval: Approval | undefined;
    const state = context.store.update((current) => {
      approval = {
        id: id("approval"),
        type: "sensitive_read",
        status: "pending",
        title: "민감 파일 읽기 승인",
        description: targetPath,
        path: targetPath,
        employeeId: input.employeeId,
        workItemId: input.workItemId,
        createdAt: now()
      };
      current.approvals.unshift(approval);
    });
    context.events.emit("state.updated", state);
    response.status(201).json({ state, approval });
  });

  app.post("/api/approvals/:approvalId/approve", async (request, response, next) => {
    try {
      let approval: Approval | undefined;
      let project: Project | undefined;
      let recipe: ReleaseRecipe | undefined;
      let state = context.store.update((current) => {
        approval = current.approvals.find((candidate) => candidate.id === request.params.approvalId);
        if (!approval) throw Object.assign(new Error("승인 요청을 찾을 수 없습니다."), { status: 404 });
        if (approval.status !== "pending") {
          throw Object.assign(new Error("이미 처리된 승인 요청입니다."), { status: 409 });
        }
        approval.status = "approved";
        approval.decidedAt = now();
        if (approval.type === "work" && approval.workItemId) {
          const item = current.workItems.find((candidate) => candidate.id === approval?.workItemId);
          if (item) {
            item.approvedAt = now();
            const itemProject = item.projectId
              ? current.projects.find((candidate) => candidate.id === item.projectId)
              : undefined;
            if (item.writeAccess && itemProject) {
              for (const sensitivePath of discoverSensitivePaths(itemProject.rootPath, 100)) {
                const exists = current.approvals.some(
                  (candidate) =>
                    candidate.type === "sensitive_read" &&
                    candidate.workItemId === item.id &&
                    candidate.path === sensitivePath
                );
                if (!exists) {
                  current.approvals.unshift({
                    id: id("approval"),
                    type: "sensitive_read",
                    status: "pending",
                    title: `${path.basename(sensitivePath)} 읽기 승인`,
                    description: `쓰기 업무의 셸 실행 전에 민감 경로를 명시적으로 승인해야 합니다.\n${sensitivePath}`,
                    workItemId: item.id,
                    employeeId: item.leadEmployeeId,
                    projectId: item.projectId,
                    path: sensitivePath,
                    createdAt: now()
                  });
                }
              }
            }
            const waitingForSensitiveApproval = current.approvals.some(
              (candidate) =>
                candidate.type === "sensitive_read" &&
                candidate.workItemId === item.id &&
                candidate.status === "pending"
            );
            if (!waitingForSensitiveApproval) {
              item.status = "queued";
              for (const employee of current.employees.filter((candidate) =>
                item.employeeIds.includes(candidate.id)
              )) {
                employee.status = "idle";
                employee.position = { ...employee.homePosition };
                delete employee.currentWorkItemId;
              }
            }
          }
        }
        if (approval.type === "release" && approval.projectId && approval.recipeId) {
          project = current.projects.find((candidate) => candidate.id === approval?.projectId);
          recipe = project?.recipes.find((candidate) => candidate.id === approval?.recipeId);
          if (!project || !recipe || recipe.command !== approval.commandSnapshot) {
            throw Object.assign(new Error("레시피가 변경되어 승인이 무효입니다."), { status: 409 });
          }
        }
        activity(current, {
          type: "approval.approved",
          title: `${approval.title} 승인`,
          projectId: approval.projectId,
          employeeId: approval.employeeId,
          workItemId: approval.workItemId
        });
      });

      if (approval?.type === "sensitive_read" && approval.path && approval.employeeId) {
        await context.grants.grant({
          path: approval.path,
          employeeId: approval.employeeId,
          workItemId: approval.workItemId
        });
        if (approval.workItemId) {
          state = context.store.update((current) => {
            const item = current.workItems.find(
              (candidate) => candidate.id === approval?.workItemId
            );
            if (!item || item.status !== "awaiting_approval") return;
            const workApproved = current.approvals.some(
              (candidate) =>
                candidate.type === "work" &&
                candidate.workItemId === item.id &&
                candidate.status === "approved"
            );
            const sensitivePending = current.approvals.some(
              (candidate) =>
                candidate.type === "sensitive_read" &&
                candidate.workItemId === item.id &&
                candidate.status === "pending"
            );
            if (!workApproved || sensitivePending) return;
            item.status = "queued";
            for (const employee of current.employees.filter((candidate) =>
              item.employeeIds.includes(candidate.id)
            )) {
              employee.status = "idle";
              employee.position = { ...employee.homePosition };
              delete employee.currentWorkItemId;
            }
          });
        }
      }
      if (approval?.type === "release" && project && recipe) {
        const result = await executeApprovedCommand(recipe.command, recipe.cwd);
        state = context.store.update((current) => {
          const saved = current.approvals.find((candidate) => candidate.id === approval?.id);
          if (!saved) return;
          saved.status = result.exitCode === 0 ? "executed" : "failed";
          saved.result = result.output || `exitCode=${result.exitCode}`;
          activity(current, {
            type: result.exitCode === 0 ? "release.completed" : "release.failed",
            title: `${saved.title} ${result.exitCode === 0 ? "완료" : "실패"}`,
            detail: saved.result,
            projectId: saved.projectId
          });
        });
      }

      context.events.emit("state.updated", state);
      context.scheduler.kick();
      response.json(state);
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/approvals/:approvalId/reject", (request, response) => {
    const state = context.store.update((current) => {
      const approval = current.approvals.find((candidate) => candidate.id === request.params.approvalId);
      if (!approval) throw Object.assign(new Error("승인 요청을 찾을 수 없습니다."), { status: 404 });
      if (approval.status !== "pending") {
        throw Object.assign(new Error("이미 처리된 승인 요청입니다."), { status: 409 });
      }
      approval.status = "rejected";
      approval.decidedAt = now();
      if (approval.workItemId) {
        const item = current.workItems.find((candidate) => candidate.id === approval.workItemId);
        if (item?.status === "awaiting_approval") {
          item.status = "cancelled";
          item.completedAt = now();
          for (const employee of current.employees.filter((candidate) =>
            item.employeeIds.includes(candidate.id)
          )) {
            employee.status = "idle";
            employee.position = { ...employee.homePosition };
            delete employee.currentWorkItemId;
          }
        }
      }
    });
    context.events.emit("state.updated", state);
    response.json(state);
  });

  app.get("/api/files/list", async (request, response, next) => {
    try {
      const targetPath = z.string().min(1).parse(request.query.path);
      const service = new CompanyFileService(context.grants.filePath);
      response.json(await service.listDirectory(targetPath));
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/files/read", async (request, response, next) => {
    try {
      const targetPath = z.string().min(1).parse(request.query.path);
      const service = new CompanyFileService(context.grants.filePath);
      response.json(await service.readText(targetPath));
    } catch (error) {
      next(error);
    }
  });

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof z.ZodError) {
      response.status(400).json({ error: "입력값을 확인하세요.", issues: error.issues });
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    const status =
      typeof error === "object" && error && "status" in error
        ? Number((error as { status: number }).status)
        : message.startsWith("SENSITIVE_READ_APPROVAL_REQUIRED")
          ? 403
          : 500;
    response.status(status).json({ error: message });
  });

  return app;
}
