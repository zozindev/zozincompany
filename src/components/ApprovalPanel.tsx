import { type FormEvent, useState } from "react";
import { Check, FileKey2, Plus, Rocket, ShieldAlert, X } from "lucide-react";
import type { Approval, Employee, Project, WorkItem } from "../../shared/types";
import { post } from "../lib/api";

interface ApprovalPanelProps {
  approvals: Approval[];
  employees: Employee[];
  projects: Project[];
  workItems: WorkItem[];
  onResponse(value: unknown): void;
  onError(message: string): void;
}

const typeInfo = {
  work: { label: "업무", icon: Check },
  sensitive_read: { label: "민감 파일", icon: FileKey2 },
  release: { label: "외부 실행", icon: Rocket },
  scope_change: { label: "범위 변경", icon: ShieldAlert }
};

export function ApprovalPanel({
  approvals,
  employees,
  projects,
  workItems,
  onResponse,
  onError
}: ApprovalPanelProps) {
  const [sensitivePath, setSensitivePath] = useState("");
  const [employeeId, setEmployeeId] = useState(employees[0]?.id || "");

  async function decide(approvalId: string, decision: "approve" | "reject") {
    try {
      onResponse(await post(`/api/approvals/${approvalId}/${decision}`));
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function requestSensitiveRead(event: FormEvent) {
    event.preventDefault();
    try {
      onResponse(
        await post("/api/sensitive-read/request", {
          path: sensitivePath,
          employeeId
        })
      );
      setSensitivePath("");
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const pending = approvals.filter((approval) => approval.status === "pending");
  const decided = approvals.filter((approval) => approval.status !== "pending").slice(0, 30);

  return (
    <section className="workspace-view">
      <div className="view-heading">
        <div>
          <small>REPRESENTATIVE GATE</small>
          <h1>대표 승인함</h1>
          <p>내부 업무, 민감 파일, push·배포를 정확한 범위로 승인합니다.</p>
        </div>
        <div className="headline-metric approval-metric">
          <ShieldAlert size={20} />
          <span>승인 대기</span>
          <b>{pending.length}건</b>
        </div>
      </div>

      <form className="sheet-form sensitive-request-form" onSubmit={requestSensitiveRead}>
        <label>
          읽을 직원
          <select value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name} · {employee.title}
              </option>
            ))}
          </select>
        </label>
        <label className="wide">
          민감 파일·폴더 절대 경로
          <input
            placeholder="예: C:\projects\my-app\.env"
            value={sensitivePath}
            onChange={(event) => setSensitivePath(event.target.value)}
          />
        </label>
        <button className="secondary-action" disabled={!employeeId || !sensitivePath.trim()}>
          <Plus size={15} /> 승인 요청 만들기
        </button>
      </form>

      <div className="approval-list">
        {pending.map((approval) => {
          const info = typeInfo[approval.type];
          const Icon = info.icon;
          const employee = employees.find((candidate) => candidate.id === approval.employeeId);
          const project = projects.find((candidate) => candidate.id === approval.projectId);
          const work = workItems.find((candidate) => candidate.id === approval.workItemId);
          return (
            <article className="approval-card pending" key={approval.id}>
              <div className="approval-icon"><Icon size={22} /></div>
              <div className="approval-content">
                <span>{info.label}</span>
                <h2>{approval.title}</h2>
                <p>{approval.description}</p>
                <small>
                  {project?.name || "회사 일반"} · {employee?.name || work?.title || "시스템"}
                </small>
              </div>
              <div className="approval-actions">
                <button className="approve" onClick={() => decide(approval.id, "approve")} type="button">
                  <Check size={16} /> 승인
                </button>
                <button className="reject" onClick={() => decide(approval.id, "reject")} type="button">
                  <X size={16} /> 거절
                </button>
              </div>
            </article>
          );
        })}
        {pending.length === 0 ? (
          <div className="empty-state">
            <Check size={30} />
            <h2>대기 중인 승인이 없습니다.</h2>
            <p>직원들은 승인된 범위 안에서 업무를 진행합니다.</p>
          </div>
        ) : null}
      </div>

      <div className="history-section">
        <div className="section-heading"><h2>최근 승인 기록</h2><span>{decided.length}건</span></div>
        <div className="history-table">
          {decided.map((approval) => (
            <div key={approval.id}>
              <span className={`approval-state ${approval.status}`}>{approval.status}</span>
              <b>{approval.title}</b>
              <small>{new Date(approval.decidedAt || approval.createdAt).toLocaleString("ko-KR")}</small>
              <p>{approval.result || approval.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
