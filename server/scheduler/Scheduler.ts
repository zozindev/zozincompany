import path from "node:path";
import type {
  CompanyState,
  Conversation,
  Employee,
  Project,
  WorkItem
} from "../../shared/types.js";
import { AppServerClient } from "../codex/AppServerClient.js";
import { CompanyEventBus } from "../events.js";
import { CompanyStore } from "../store.js";
import { id, now } from "../utils/ids.js";

function truncate(value: string, max = 20_000): string {
  return value.length > max ? `${value.slice(0, max)}\n\n[이전 결과 일부 생략]` : value;
}

function workStatus(item: WorkItem): Employee["status"] {
  if (item.kind === "chat") return "chatting";
  if (item.kind === "review") return "reviewing";
  if (item.kind === "release") return "deploying";
  return "working";
}

function workPosition(employee: Employee, item: WorkItem): Employee["position"] {
  if (item.kind === "chat") return { x: 25, y: 19 };
  if (item.mode === "collaboration") return { x: 40, y: 31 };
  if (item.kind === "review") return { x: 45, y: 54 };
  if (item.kind === "release") return { x: 77, y: 45 };
  return { ...employee.homePosition };
}

export class Scheduler {
  private readonly active = new Map<string, Promise<void>>();
  private readonly writeLocks = new Set<string>();
  private scheduled = false;

  constructor(
    private readonly store: CompanyStore,
    private readonly events: CompanyEventBus,
    private readonly codex: AppServerClient,
    private readonly appRoot: string
  ) {}

  stats(): { activeTurns: number; queuedItems: number } {
    const state = this.store.load();
    return {
      activeTurns: this.active.size,
      queuedItems: state.workItems.filter((item) => item.status === "queued").length
    };
  }

  recover(): void {
    const state = this.store.update((current) => {
      for (const item of current.workItems) {
        if (item.status === "running") {
          item.status = "interrupted";
          item.error = "앱 재시작으로 실행이 중단되었습니다. 다시 실행할 수 있습니다.";
          item.completedAt = now();
        }
      }
      for (const employee of current.employees) {
        employee.status = "idle";
        delete employee.currentWorkItemId;
        employee.position = { ...employee.homePosition };
      }
    });
    this.events.emit("state.updated", state);
    this.kick();
  }

  kick(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.drain();
    });
  }

  private drain(): void {
    const state = this.store.load();
    const limit = state.settings.maxConcurrentTurns;
    while (this.active.size < limit) {
      const next = state.workItems.find((item) => this.canStart(item, state));
      if (!next) break;
      if (next.writeAccess && next.projectId) {
        const project = state.projects.find((candidate) => candidate.id === next.projectId);
        if (project) this.writeLocks.add(path.resolve(project.rootPath).toLowerCase());
      }
      const execution = this.run(next.id).finally(() => {
        this.active.delete(next.id);
        const latest = this.store.load();
        const finished = latest.workItems.find((item) => item.id === next.id);
        if (finished?.projectId) {
          const project = latest.projects.find((candidate) => candidate.id === finished.projectId);
          if (project) this.writeLocks.delete(path.resolve(project.rootPath).toLowerCase());
        }
        this.events.emit("runtime.updated", this.stats());
        this.kick();
      });
      this.active.set(next.id, execution);
      next.status = "running";
    }
    this.events.emit("runtime.updated", this.stats());
  }

  private canStart(item: WorkItem, state: CompanyState): boolean {
    if (item.status !== "queued" || this.active.has(item.id)) return false;
    if (item.employeeIds.some((employeeId) => this.employeeBusy(employeeId, state))) return false;
    if (!item.writeAccess || !item.projectId) return true;
    const project = state.projects.find((candidate) => candidate.id === item.projectId);
    if (!project) return false;
    return !this.writeLocks.has(path.resolve(project.rootPath).toLowerCase());
  }

  private employeeBusy(employeeId: string, state: CompanyState): boolean {
    return state.workItems.some(
      (item) =>
        item.status === "running" &&
        item.employeeIds.includes(employeeId)
    );
  }

  private employeePrompt(
    state: CompanyState,
    employee: Employee,
    item: WorkItem,
    project: Project | undefined,
    handoff: string
  ): string {
    const companyMemory = state.memories
      .filter((memory) => memory.scope === "company")
      .map((memory) => `${memory.title}: ${memory.content}`)
      .join("\n");
    const employeeMemory = state.memories
      .filter((memory) => memory.scope === "employee" && memory.scopeId === employee.id)
      .map((memory) => `${memory.title}: ${memory.content}`)
      .join("\n");
    const projectMemory = project
      ? state.memories
          .filter((memory) => memory.scope === "project" && memory.scopeId === project.id)
          .map((memory) => `${memory.title}: ${memory.content}`)
          .join("\n")
      : "";
    const projectContext = project
      ? `프로젝트: ${project.name}
루트: ${project.rootPath}
단계: ${project.stage}
설명: ${project.description}
완료조건: ${project.acceptanceCriteria.join("; ") || "업무카드 기준"}`
      : "연결된 프로젝트 없음. 파일을 수정하지 말고 상담과 보고만 수행한다.";

    return `당신은 조진컴퍼니의 ${employee.title} ${employee.name}입니다.
성격: ${employee.personality}
강점: ${employee.strengths.join(", ")}
역할 지침: ${employee.instruction}

회사 규칙:
- 대표가 승인한 업무 범위만 수행한다.
- 등록 프로젝트 밖에는 절대 쓰지 않는다.
- 민감 파일은 company_files 도구가 승인 요구를 반환하면 읽지 말고 대표 승인을 요청한다.
- push, 배포, 외부 서비스 변경, 네트워크 명령은 실행하지 말고 승인 가능한 실행안을 제시한다.
- 요구되지 않은 리팩터링이나 기능을 추가하지 않는다.
- 완료 전 가능한 검증을 실행하고 근거를 보고한다.

회사 기억:
${companyMemory || "없음"}

직원 기억:
${employeeMemory || "없음"}

${projectContext}

프로젝트 기억:
${projectMemory || "없음"}

이번 업무:
${item.request}

완료조건:
${item.acceptanceCriteria.join("\n") || "- 요청을 정확히 처리하고 결과와 검증을 보고한다."}

이전 담당자 인수인계:
${handoff || "없음"}

결과는 대표에게 보고하는 한국어로 작성하세요.`;
  }

  private findConversation(
    state: CompanyState,
    employeeId: string,
    projectId?: string,
    preferredId?: string
  ): Conversation {
    const preferred = preferredId
      ? state.conversations.find((conversation) => conversation.id === preferredId)
      : undefined;
    if (preferred) return preferred;
    const existing = state.conversations.find(
      (conversation) =>
        conversation.employeeId === employeeId &&
        conversation.projectId === projectId
    );
    if (existing) return existing;
    const conversation: Conversation = {
      id: id("conversation"),
      employeeId,
      projectId,
      title: projectId ? "프로젝트 업무" : "1:1 대화",
      updatedAt: now()
    };
    state.conversations.push(conversation);
    return conversation;
  }

  private async run(workItemId: string): Promise<void> {
    let state = this.store.update((current) => {
      const item = current.workItems.find((candidate) => candidate.id === workItemId);
      if (!item) return;
      item.status = "running";
      item.startedAt = now();
      for (const employee of current.employees.filter((candidate) => item.employeeIds.includes(candidate.id))) {
        employee.status = workStatus(item);
        employee.position = workPosition(employee, item);
        employee.currentWorkItemId = item.id;
      }
      current.activities.unshift({
        id: id("activity"),
        type: "work.started",
        title: `${item.title} 시작`,
        workItemId: item.id,
        projectId: item.projectId,
        employeeId: item.leadEmployeeId,
        createdAt: now()
      });
    });
    this.events.emit("state.updated", state);

    const item = state.workItems.find((candidate) => candidate.id === workItemId);
    if (!item) return;
    const project = item.projectId
      ? state.projects.find((candidate) => candidate.id === item.projectId)
      : undefined;

    try {
      let handoff = "";
      const outputs: string[] = [];
      const executionOrder =
        item.mode === "collaboration" ? item.employeeIds : [item.leadEmployeeId];

      for (const employeeId of executionOrder) {
        state = this.store.load();
        const employee = state.employees.find((candidate) => candidate.id === employeeId);
        if (!employee) continue;
        const conversation = this.findConversation(
          state,
          employee.id,
          item.projectId,
          item.sourceConversationId
        );
        this.store.save(state);
        const result = await this.codex.runTurn({
          threadId: conversation.threadId,
          employeeId: employee.id,
          workItemId: item.id,
          prompt: this.employeePrompt(state, employee, item, project, truncate(handoff)),
          cwd: project?.rootPath || this.appRoot,
          writableRoot: item.writeAccess ? project?.rootPath : undefined,
          model: employee.model,
          effort: employee.reasoningEffort
        });
        handoff = `${employee.name} (${employee.title}) 보고:\n${result.content}`;
        outputs.push(handoff);
        this.store.update((current) => {
          const savedConversation = current.conversations.find(
            (candidate) => candidate.id === conversation.id
          );
          if (savedConversation) {
            savedConversation.threadId = result.threadId;
            savedConversation.updatedAt = now();
          }
          current.messages.push({
            id: id("message"),
            conversationId: conversation.id,
            role: "employee",
            employeeId: employee.id,
            content: result.content,
            workItemId: item.id,
            createdAt: now()
          });
          const savedEmployee = current.employees.find((candidate) => candidate.id === employee.id);
          if (savedEmployee) {
            savedEmployee.status = workStatus(item);
            savedEmployee.position = workPosition(savedEmployee, item);
          }
        });
        this.events.emit("work.progress", {
          workItemId: item.id,
          employeeId: employee.id,
          content: result.content
        });
      }

      state = this.store.update((current) => {
        const saved = current.workItems.find((candidate) => candidate.id === item.id);
        if (!saved) return;
        saved.status = "completed";
        saved.result = outputs.join("\n\n---\n\n");
        saved.completedAt = now();
        for (const employee of current.employees.filter((candidate) => saved.employeeIds.includes(candidate.id))) {
          employee.status = "idle";
          employee.position = { ...employee.homePosition };
          delete employee.currentWorkItemId;
        }
        current.activities.unshift({
          id: id("activity"),
          type: "work.completed",
          title: `${saved.title} 완료`,
          workItemId: saved.id,
          projectId: saved.projectId,
          employeeId: saved.leadEmployeeId,
          createdAt: now()
        });
      });
      this.events.emit("state.updated", state);
    } catch (error) {
      state = this.store.update((current) => {
        const saved = current.workItems.find((candidate) => candidate.id === item.id);
        if (!saved) return;
        saved.status = "failed";
        saved.error = error instanceof Error ? error.message : String(error);
        saved.completedAt = now();
        for (const employee of current.employees.filter((candidate) => saved.employeeIds.includes(candidate.id))) {
          employee.status = "idle";
          employee.position = { ...employee.homePosition };
          delete employee.currentWorkItemId;
        }
        current.activities.unshift({
          id: id("activity"),
          type: "work.failed",
          title: `${saved.title} 실패`,
          detail: saved.error,
          workItemId: saved.id,
          createdAt: now()
        });
      });
      this.events.emit("state.updated", state);
    }
  }
}
