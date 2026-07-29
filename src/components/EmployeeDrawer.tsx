import { FormEvent, useMemo, useState } from "react";
import { Save, X } from "lucide-react";
import type {
  CodexModel,
  Conversation,
  Employee,
  Message,
  Project
} from "../../shared/types";
import { patch } from "../lib/api";

interface EmployeeDrawerProps {
  employee?: Employee;
  conversations: Conversation[];
  messages: Message[];
  projects: Project[];
  models: CodexModel[];
  onClose(): void;
  onResponse(value: unknown): void;
  onError(message: string): void;
}

export function EmployeeDrawer({
  employee,
  conversations,
  messages,
  projects,
  models,
  onClose,
  onResponse,
  onError
}: EmployeeDrawerProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(employee?.name || "");
  const [personality, setPersonality] = useState(employee?.personality || "");
  const [instruction, setInstruction] = useState(employee?.instruction || "");
  const [model, setModel] = useState(employee?.model || "default");
  const [effort, setEffort] = useState(employee?.reasoningEffort || "medium");
  const employeeConversations = useMemo(
    () => conversations.filter((conversation) => conversation.employeeId === employee?.id),
    [conversations, employee?.id]
  );
  const conversationIds = useMemo(
    () => new Set(employeeConversations.map((conversation) => conversation.id)),
    [employeeConversations]
  );
  const employeeMessages = useMemo(
    () =>
      messages
        .filter((message) => conversationIds.has(message.conversationId))
        .slice(-12),
    [conversationIds, messages]
  );

  if (!employee) return null;
  const employeeId = employee.id;
  const rosterIndex = Math.max(0, Number(employee.id.split("-").at(-1)) - 1);
  const rosterColumn = rosterIndex % 5;
  const rosterRow = Math.floor(rosterIndex / 5);

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      const result = await patch(`/api/employees/${employeeId}`, {
        name,
        personality,
        instruction,
        model,
        reasoningEffort: effort
      });
      onResponse(result);
      setEditing(false);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  return (
    <div className="drawer-backdrop" role="presentation" onMouseDown={onClose}>
      <aside
        aria-label={`${employee.name} 직원 정보`}
        className="employee-drawer"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button aria-label="닫기" className="icon-button close" onClick={onClose} type="button">
          <X size={18} />
        </button>
        <div
          className="employee-portrait"
          style={
            {
              "--skin": employee.avatar.skin,
              "--hair": employee.avatar.hair,
              "--outfit": employee.avatar.outfit,
              "--accent": employee.avatar.accent
            } as React.CSSProperties
          }
        >
          <span
            className="generated-roster-portrait"
            style={{
              backgroundPosition: `${(rosterColumn / 4) * 100}% ${(rosterRow / 3) * 100}%`
            }}
          />
        </div>
        <div className="drawer-title">
          <span>{employee.department}</span>
          <h2>{employee.name}</h2>
          <p>{employee.title}</p>
        </div>
        <div className="strength-list">
          {employee.strengths.map((strength) => (
            <span key={strength}>{strength}</span>
          ))}
        </div>
        {editing ? (
          <form className="employee-edit-form" onSubmit={save}>
            <label>
              이름
              <input value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label>
              성격과 말투
              <textarea
                rows={2}
                value={personality}
                onChange={(event) => setPersonality(event.target.value)}
              />
            </label>
            <label>
              역할 지침
              <textarea
                rows={5}
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
              />
            </label>
            <div className="form-grid">
              <label>
                모델
                <select value={model} onChange={(event) => setModel(event.target.value)}>
                  <option value="default">Codex 기본 모델</option>
                  {models
                    .filter((entry) => entry.id !== "default")
                    .map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.displayName}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                추론 강도
                <select value={effort} onChange={(event) => setEffort(event.target.value)}>
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                  <option value="xhigh">xhigh</option>
                </select>
              </label>
            </div>
            <button className="primary-action">
              <Save size={15} /> 저장
            </button>
          </form>
        ) : (
          <>
            <p className="personality-copy">{employee.personality}</p>
            <button className="secondary-action" onClick={() => setEditing(true)} type="button">
              직원 설정 편집
            </button>
          </>
        )}
        <div className="drawer-section">
          <div className="section-heading">
            <h3>최근 대화</h3>
            <span>{employeeConversations.length}개 스레드</span>
          </div>
          <div className="message-preview-list">
            {employeeMessages.length ? (
              employeeMessages.map((message) => {
                const conversation = employeeConversations.find(
                  (candidate) => candidate.id === message.conversationId
                );
                const project = projects.find((candidate) => candidate.id === conversation?.projectId);
                return (
                  <article className={`message-preview ${message.role}`} key={message.id}>
                    <small>{project?.name || "회사 일반"} · {message.role === "user" ? "대표" : employee.name}</small>
                    <p>{message.content}</p>
                  </article>
                );
              })
            ) : (
              <p className="empty-copy">아직 나눈 대화가 없습니다.</p>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
