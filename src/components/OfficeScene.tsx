import { useMemo } from "react";
import type { Employee, Project } from "../../shared/types";
import { EmployeeSprite } from "./EmployeeSprite";

interface OfficeSceneProps {
  employees: Employee[];
  projects: Project[];
  selectedEmployeeIds: string[];
  onSelectEmployee(employeeId: string, additive: boolean): void;
}

const zones = [
  { name: "대표실", className: "zone-ceo" },
  { name: "영업·경영지원", className: "zone-business" },
  { name: "프로젝트 회의실", className: "zone-project" },
  { name: "개발팀", className: "zone-development" },
  { name: "디자인·QA", className: "zone-quality" },
  { name: "운영·서버실", className: "zone-operations" }
];

export function OfficeScene({
  employees,
  projects,
  selectedEmployeeIds,
  onSelectEmployee
}: OfficeSceneProps) {
  const selected = useMemo(() => new Set(selectedEmployeeIds), [selectedEmployeeIds]);
  const activeProjects = projects.filter((project) => project.stage !== "closed").length;
  const working = employees.filter((employee) => !["idle", "offline"].includes(employee.status)).length;

  return (
    <section className="office-shell" aria-label="조진컴퍼니 아이소메트릭 사무실">
      <div className="office-toolbar">
        <div>
          <span>출근</span>
          <b>{employees.filter((employee) => employee.enabled).length}</b>
        </div>
        <div>
          <span>업무 중</span>
          <b>{working}</b>
        </div>
        <div>
          <span>진행 프로젝트</span>
          <b>{activeProjects}</b>
        </div>
        <p>직원을 클릭해 대화 · Shift 클릭으로 여러 명 선택</p>
      </div>
      <div className="office-viewport">
        <div className="office-map">
          <div className="office-generated-art" aria-hidden="true" />
          <div className="floor-grid" aria-hidden="true" />
          {zones.map((zone) => (
            <div className={`office-zone ${zone.className}`} key={zone.name}>
              <span>{zone.name}</span>
            </div>
          ))}
          <div className="office-prop boss-desk" aria-hidden="true">
            <span className="monitor" />
            <span className="desk-top" />
          </div>
          <div className="office-prop meeting-table" aria-hidden="true">
            <span />
          </div>
          <div className="office-prop server-rack" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          {employees.map((employee) => (
            <EmployeeSprite
              employee={employee}
              key={employee.id}
              onSelect={onSelectEmployee}
              selected={selected.has(employee.id)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
