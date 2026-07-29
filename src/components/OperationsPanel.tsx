import { CircleAlert, CircleCheckBig, Clock3, LoaderCircle, RotateCcw, X } from "lucide-react";
import type { ActivityEvent, Employee, Project, WorkItem } from "../../shared/types";
import { post } from "../lib/api";

interface OperationsPanelProps {
  workItems: WorkItem[];
  activities: ActivityEvent[];
  employees: Employee[];
  projects: Project[];
  onResponse(value: unknown): void;
  onError(message: string): void;
}

const statusIcon = {
  draft: Clock3,
  awaiting_approval: Clock3,
  queued: Clock3,
  running: LoaderCircle,
  completed: CircleCheckBig,
  failed: CircleAlert,
  interrupted: CircleAlert,
  cancelled: X
};

export function OperationsPanel({
  workItems,
  activities,
  employees,
  projects,
  onResponse,
  onError
}: OperationsPanelProps) {
  async function action(workItem: WorkItem, type: "retry" | "cancel") {
    try {
      onResponse(await post(`/api/work-items/${workItem.id}/${type}`));
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const ordered = [...workItems].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <section className="workspace-view">
      <div className="view-heading">
        <div>
          <small>COMPANY OPERATIONS</small>
          <h1>업무 현황</h1>
          <p>실행 중인 Codex 턴, 대기열, 완료 보고와 실패를 한곳에서 봅니다.</p>
        </div>
      </div>
      <div className="operations-layout">
        <div className="work-list">
          {ordered.map((item) => {
            const Icon = statusIcon[item.status];
            const project = projects.find((candidate) => candidate.id === item.projectId);
            const assigned = item.employeeIds
              .map((employeeId) => employees.find((employee) => employee.id === employeeId)?.name)
              .filter(Boolean)
              .join(", ");
            return (
              <article className={`work-row ${item.status}`} key={item.id}>
                <Icon className={item.status === "running" ? "spin" : ""} size={20} />
                <div className="work-main">
                  <span>{item.kind} · {item.mode}</span>
                  <h2>{item.title}</h2>
                  <p>{item.request}</p>
                  {item.result ? <pre>{item.result}</pre> : null}
                  {item.error ? <pre className="error-result">{item.error}</pre> : null}
                  <small>{project?.name || "회사 일반"} · {assigned}</small>
                </div>
                <div className="work-status">
                  <b>{item.status.replaceAll("_", " ")}</b>
                  {["failed", "interrupted", "cancelled"].includes(item.status) ? (
                    <button onClick={() => action(item, "retry")} type="button">
                      <RotateCcw size={13} /> 재실행
                    </button>
                  ) : null}
                  {["queued", "awaiting_approval"].includes(item.status) ? (
                    <button onClick={() => action(item, "cancel")} type="button">
                      <X size={13} /> 취소
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
          {ordered.length === 0 ? <p className="empty-copy">아직 생성된 업무가 없습니다.</p> : null}
        </div>
        <aside className="activity-feed">
          <div className="section-heading"><h2>회사 활동</h2><span>최근 {Math.min(activities.length, 40)}건</span></div>
          {activities.slice(0, 40).map((activity) => {
            const employee = employees.find((candidate) => candidate.id === activity.employeeId);
            return (
              <article key={activity.id}>
                <span />
                <div>
                  <b>{activity.title}</b>
                  <p>{activity.detail || employee?.name || activity.type}</p>
                  <small>{new Date(activity.createdAt).toLocaleString("ko-KR")}</small>
                </div>
              </article>
            );
          })}
        </aside>
      </div>
    </section>
  );
}
