import {
  BriefcaseBusiness,
  Building2,
  CheckSquare2,
  KanbanSquare,
  RadioTower,
  UsersRound
} from "lucide-react";
import type { CompanySettings, RuntimeStatus } from "../../shared/types";

type View = CompanySettings["activeView"];

const navigation: Array<{ id: View; label: string; icon: typeof Building2 }> = [
  { id: "office", label: "사무실", icon: Building2 },
  { id: "projects", label: "프로젝트", icon: KanbanSquare },
  { id: "sales", label: "영업", icon: BriefcaseBusiness },
  { id: "approvals", label: "대표 승인", icon: CheckSquare2 },
  { id: "operations", label: "업무 현황", icon: UsersRound }
];

interface TopBarProps {
  activeView: View;
  companyName: string;
  runtime: RuntimeStatus;
  pendingApprovals: number;
  onViewChange(view: View): void;
}

export function TopBar({
  activeView,
  companyName,
  runtime,
  pendingApprovals,
  onViewChange
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark">ㅈ</span>
        <div>
          <strong>{companyName}</strong>
          <small>LOCAL SOFTWARE COMPANY</small>
        </div>
      </div>
      <nav aria-label="주요 화면">
        {navigation.map(({ id, label, icon: Icon }) => (
          <button
            className={activeView === id ? "nav-button active" : "nav-button"}
            key={id}
            onClick={() => onViewChange(id)}
            type="button"
          >
            <Icon size={16} />
            {label}
            {id === "approvals" && pendingApprovals > 0 ? (
              <span className="nav-count">{pendingApprovals}</span>
            ) : null}
          </button>
        ))}
      </nav>
      <div className="runtime-strip">
        <span className={runtime.codexAvailable ? "status-dot online" : "status-dot"} />
        <div>
          <b>{runtime.codexAvailable ? "Codex 연결됨" : "Codex 확인 필요"}</b>
          <small>
            실행 {runtime.activeTurns}/3 · 대기 {runtime.queuedItems}
          </small>
        </div>
        <RadioTower size={17} />
      </div>
    </header>
  );
}
