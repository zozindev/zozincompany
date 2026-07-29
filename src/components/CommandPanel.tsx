import { FormEvent, useMemo, useState } from "react";
import { MessageSquareText, Play, UsersRound } from "lucide-react";
import type { Employee, Project } from "../../shared/types";
import { post } from "../lib/api";

interface CommandPanelProps {
  employees: Employee[];
  projects: Project[];
  selectedEmployeeIds: string[];
  onResponse(value: unknown): void;
  onError(message: string): void;
}

export function CommandPanel({
  employees,
  projects,
  selectedEmployeeIds,
  onResponse,
  onError
}: CommandPanelProps) {
  const [request, setRequest] = useState("");
  const [criteria, setCriteria] = useState("");
  const [projectId, setProjectId] = useState("");
  const [mode, setMode] = useState<"individual" | "collaboration">("collaboration");
  const [kind, setKind] = useState<"chat" | "task" | "review">("task");
  const [submitting, setSubmitting] = useState(false);
  const selectedEmployees = useMemo(
    () => employees.filter((employee) => selectedEmployeeIds.includes(employee.id)),
    [employees, selectedEmployeeIds]
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!request.trim() || selectedEmployees.length === 0) return;
    setSubmitting(true);
    try {
      let result: unknown;
      if (kind === "chat") {
        if (selectedEmployees.length !== 1) throw new Error("1:1 대화는 직원 한 명만 선택하세요.");
        result = await post("/api/chat", {
          employeeId: selectedEmployees[0].id,
          projectId: projectId || undefined,
          content: request
        });
      } else {
        result = await post("/api/work-items", {
          title: request.split("\n")[0].slice(0, 80),
          request,
          projectId: projectId || undefined,
          employeeIds: selectedEmployeeIds,
          leadEmployeeId: selectedEmployeeIds[0],
          mode: selectedEmployees.length === 1 ? "individual" : mode,
          kind,
          writeAccess: kind === "task" && Boolean(projectId),
          acceptanceCriteria: criteria
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
        });
      }
      onResponse(result);
      setRequest("");
      setCriteria("");
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <aside className="command-panel">
      <div className="panel-heading">
        <div>
          <small>대표 지시</small>
          <h2>업무 지시서</h2>
        </div>
        <UsersRound size={21} />
      </div>
      <div className="selected-people">
        {selectedEmployees.length ? (
          selectedEmployees.map((employee) => (
            <span key={employee.id}>{employee.name}</span>
          ))
        ) : (
          <p>사무실에서 직원을 선택하세요.</p>
        )}
      </div>
      <form onSubmit={submit}>
        <label>
          처리 방식
          <div className="segmented">
            <button
              className={kind === "chat" ? "active" : ""}
              onClick={() => setKind("chat")}
              type="button"
            >
              <MessageSquareText size={14} /> 1:1 대화
            </button>
            <button
              className={kind === "task" ? "active" : ""}
              onClick={() => setKind("task")}
              type="button"
            >
              업무
            </button>
            <button
              className={kind === "review" ? "active" : ""}
              onClick={() => setKind("review")}
              type="button"
            >
              검토
            </button>
          </div>
        </label>
        <label>
          프로젝트
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">회사 일반 업무 · 읽기 전용</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        {selectedEmployees.length > 1 && kind !== "chat" ? (
          <label>
            다중 지시
            <div className="segmented">
              <button
                className={mode === "collaboration" ? "active" : ""}
                onClick={() => setMode("collaboration")}
                type="button"
              >
                협업
              </button>
              <button
                className={mode === "individual" ? "active" : ""}
                onClick={() => setMode("individual")}
                type="button"
              >
                개별 처리
              </button>
            </div>
          </label>
        ) : null}
        <label>
          {kind === "chat" ? "대화 내용" : "업무 요청"}
          <textarea
            onChange={(event) => setRequest(event.target.value)}
            placeholder={
              kind === "chat"
                ? "의견이나 상황을 물어보세요. 파일은 수정하지 않습니다."
                : "직원이 수행할 업무와 범위를 구체적으로 작성하세요."
            }
            rows={5}
            value={request}
          />
        </label>
        {kind !== "chat" ? (
          <label>
            완료 조건 <small>한 줄에 하나</small>
            <textarea
              onChange={(event) => setCriteria(event.target.value)}
              placeholder={"예: npm run check 성공\n예: 변경 파일과 검증 결과 보고"}
              rows={3}
              value={criteria}
            />
          </label>
        ) : null}
        <button
          className="primary-action"
          disabled={submitting || selectedEmployees.length === 0 || !request.trim()}
        >
          <Play size={16} />
          {kind === "chat" ? "대화 시작" : "업무카드 생성"}
        </button>
        {kind !== "chat" ? <p className="form-hint">업무는 대표 승인 후 실행됩니다.</p> : null}
      </form>
    </aside>
  );
}
