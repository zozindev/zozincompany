import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, UserRoundCog, X } from "lucide-react";
import type { CompanySettings } from "../shared/types";
import { ApprovalPanel } from "./components/ApprovalPanel";
import { CommandPanel } from "./components/CommandPanel";
import { EmployeeDrawer } from "./components/EmployeeDrawer";
import { OfficeScene } from "./components/OfficeScene";
import { OperationsPanel } from "./components/OperationsPanel";
import { ProjectPanel } from "./components/ProjectPanel";
import { SalesPanel } from "./components/SalesPanel";
import { TopBar } from "./components/TopBar";
import { useCompany } from "./hooks/useCompany";

type View = CompanySettings["activeView"];

export function App() {
  const {
    state,
    runtime,
    models,
    error,
    loading,
    acceptResponse,
    setError
  } = useCompany();
  const [activeView, setActiveView] = useState<View>("office");
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>(["employee-01"]);
  const [inspectingEmployeeId, setInspectingEmployeeId] = useState("");
  const selectedEmployees = useMemo(
    () => state?.employees.filter((employee) => selectedEmployeeIds.includes(employee.id)) || [],
    [selectedEmployeeIds, state?.employees]
  );

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(""), 7000);
    return () => window.clearTimeout(timer);
  }, [error, setError]);

  if (loading || !state) {
    return (
      <main className="loading-screen">
        <div className="loading-logo">ㅈ</div>
        <h1>조진컴퍼니 출근 준비 중</h1>
        <p>로컬 데이터와 Codex 연결을 확인하고 있습니다.</p>
      </main>
    );
  }

  function selectEmployee(employeeId: string, additive: boolean) {
    setSelectedEmployeeIds((current) => {
      if (additive) {
        return current.includes(employeeId)
          ? current.filter((id) => id !== employeeId)
          : [...current, employeeId];
      }
      if (current.length === 1 && current[0] === employeeId) {
        setInspectingEmployeeId(employeeId);
      }
      return [employeeId];
    });
  }

  const pendingApprovals = state.approvals.filter((approval) => approval.status === "pending").length;
  const inspector = state.employees.find((employee) => employee.id === inspectingEmployeeId);

  return (
    <div className="app-shell">
      <TopBar
        activeView={activeView}
        companyName={state.settings.companyName}
        onViewChange={setActiveView}
        pendingApprovals={pendingApprovals}
        runtime={runtime}
      />
      <main className="app-main">
        {activeView === "office" ? (
          <div className="office-workspace">
            <div className="office-column">
              <OfficeScene
                employees={state.employees}
                onSelectEmployee={selectEmployee}
                projects={state.projects}
                selectedEmployeeIds={selectedEmployeeIds}
              />
              <div className="selection-strip">
                <div>
                  <UserRoundCog size={18} />
                  <span>선택된 직원</span>
                  <b>{selectedEmployees.length}명</b>
                </div>
                <div className="selection-chips">
                  {selectedEmployees.map((employee) => (
                    <button
                      key={employee.id}
                      onClick={() => setInspectingEmployeeId(employee.id)}
                      type="button"
                    >
                      {employee.name}
                      <small>{employee.title}</small>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <CommandPanel
              employees={state.employees}
              onError={setError}
              onResponse={acceptResponse}
              projects={state.projects}
              selectedEmployeeIds={selectedEmployeeIds}
            />
          </div>
        ) : null}
        {activeView === "projects" ? (
          <ProjectPanel
            employees={state.employees}
            onError={setError}
            onResponse={acceptResponse}
            projects={state.projects}
          />
        ) : null}
        {activeView === "sales" ? (
          <SalesPanel
            employees={state.employees}
            onError={setError}
            onResponse={acceptResponse}
            opportunities={state.opportunities}
          />
        ) : null}
        {activeView === "approvals" ? (
          <ApprovalPanel
            approvals={state.approvals}
            employees={state.employees}
            onError={setError}
            onResponse={acceptResponse}
            projects={state.projects}
            workItems={state.workItems}
          />
        ) : null}
        {activeView === "operations" ? (
          <OperationsPanel
            activities={state.activities}
            employees={state.employees}
            onError={setError}
            onResponse={acceptResponse}
            projects={state.projects}
            workItems={state.workItems}
          />
        ) : null}
      </main>
      <EmployeeDrawer
        conversations={state.conversations}
        employee={inspector}
        messages={state.messages}
        models={models}
        onClose={() => setInspectingEmployeeId("")}
        onError={setError}
        onResponse={acceptResponse}
        projects={state.projects}
      />
      {error ? (
        <div className="error-toast" role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
          <button aria-label="오류 닫기" onClick={() => setError("")} type="button">
            <X size={15} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
