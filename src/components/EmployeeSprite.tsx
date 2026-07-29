import { memo } from "react";
import type { Employee } from "../../shared/types";

const statusLabel: Record<Employee["status"], string> = {
  idle: "대기",
  chatting: "대화",
  planning: "기획",
  working: "업무 중",
  reviewing: "검토 중",
  deploying: "배포 중",
  waiting_approval: "승인 대기",
  supporting: "지원 중",
  offline: "퇴근"
};

interface EmployeeSpriteProps {
  employee: Employee;
  selected: boolean;
  onSelect(employeeId: string, additive: boolean): void;
}

export const EmployeeSprite = memo(function EmployeeSprite({
  employee,
  selected,
  onSelect
}: EmployeeSpriteProps) {
  const style = {
    "--employee-x": `${employee.position.x}%`,
    "--employee-y": `${employee.position.y}%`,
    "--employee-depth": employee.position.y,
    "--skin": employee.avatar.skin,
    "--hair": employee.avatar.hair,
    "--outfit": employee.avatar.outfit,
    "--accent": employee.avatar.accent
  } as React.CSSProperties;

  return (
    <button
      aria-label={`${employee.name}, ${employee.title}, ${statusLabel[employee.status]}`}
      className={`employee-sprite status-${employee.status}${selected ? " selected" : ""}`}
      onClick={(event) => onSelect(employee.id, event.shiftKey || event.ctrlKey || event.metaKey)}
      style={style}
      type="button"
    >
      <span className="employee-shadow" />
      <span className="pixel-person" aria-hidden="true">
        <span className="pixel-hair" />
        <span className="pixel-head">
          <span className="pixel-eye left" />
          <span className="pixel-eye right" />
        </span>
        <span className="pixel-body" />
        <span className="pixel-arm left" />
        <span className="pixel-arm right" />
        <span className="pixel-leg left" />
        <span className="pixel-leg right" />
        {employee.avatar.accessory !== "none" ? (
          <span className={`pixel-accessory ${employee.avatar.accessory}`} />
        ) : null}
      </span>
      <span className="employee-nameplate">
        <b>{employee.name}</b>
        <small>{statusLabel[employee.status]}</small>
      </span>
      {employee.status !== "idle" && employee.status !== "offline" ? (
        <span className="work-bubble" aria-hidden="true">
          {employee.status === "waiting_approval" ? "!" : "···"}
        </span>
      ) : null}
    </button>
  );
});
