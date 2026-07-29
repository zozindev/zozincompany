import { FormEvent, useState } from "react";
import { BadgeDollarSign, Plus, TrendingUp } from "lucide-react";
import type { Employee, Opportunity } from "../../shared/types";
import { patch, post } from "../lib/api";

interface SalesPanelProps {
  opportunities: Opportunity[];
  employees: Employee[];
  onResponse(value: unknown): void;
  onError(message: string): void;
}

const columns: Array<{ id: Opportunity["status"]; label: string }> = [
  { id: "lead", label: "문의·리드" },
  { id: "qualified", label: "검토 완료" },
  { id: "proposal", label: "제안 중" },
  { id: "won", label: "수주" },
  { id: "lost", label: "종료" }
];

export function SalesPanel({ opportunities, employees, onResponse, onError }: SalesPanelProps) {
  const salesPeople = employees.filter((employee) => employee.department === "영업");
  const [title, setTitle] = useState("");
  const [client, setClient] = useState("");
  const [value, setValue] = useState(0);
  const [ownerEmployeeId, setOwnerEmployeeId] = useState(salesPeople[0]?.id || "");
  const [nextAction, setNextAction] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const result = await post("/api/opportunities", {
        title,
        client,
        value,
        probability: 30,
        ownerEmployeeId,
        nextAction
      });
      onResponse(result);
      setTitle("");
      setClient("");
      setValue(0);
      setNextAction("");
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function move(opportunity: Opportunity, status: Opportunity["status"]) {
    try {
      const probability = status === "won" ? 100 : status === "lost" ? 0 : opportunity.probability;
      onResponse(await patch(`/api/opportunities/${opportunity.id}`, { status, probability }));
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const pipelineValue = opportunities
    .filter((opportunity) => !["won", "lost"].includes(opportunity.status))
    .reduce((total, opportunity) => total + opportunity.value * (opportunity.probability / 100), 0);

  return (
    <section className="workspace-view">
      <div className="view-heading">
        <div>
          <small>SALES PIPELINE</small>
          <h1>영업 현황</h1>
          <p>실제 프로젝트로 이어질 기회와 다음 행동을 관리합니다.</p>
        </div>
        <div className="headline-metric">
          <TrendingUp size={20} />
          <span>가중 파이프라인</span>
          <b>{pipelineValue.toLocaleString("ko-KR")}원</b>
        </div>
      </div>

      <form className="sheet-form sales-form" onSubmit={submit}>
        <label>
          고객
          <input required value={client} onChange={(event) => setClient(event.target.value)} />
        </label>
        <label>
          기회 이름
          <input required value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label>
          예상 매출
          <input
            min={0}
            type="number"
            value={value}
            onChange={(event) => setValue(Number(event.target.value))}
          />
        </label>
        <label>
          담당자
          <select value={ownerEmployeeId} onChange={(event) => setOwnerEmployeeId(event.target.value)}>
            {salesPeople.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
          </select>
        </label>
        <label className="wide">
          다음 행동
          <input value={nextAction} onChange={(event) => setNextAction(event.target.value)} />
        </label>
        <button className="primary-action compact"><Plus size={15} /> 영업기회 등록</button>
      </form>

      <div className="sales-board">
        {columns.map((column) => (
          <section className="sales-column" key={column.id}>
            <header>
              <h2>{column.label}</h2>
              <span>{opportunities.filter((opportunity) => opportunity.status === column.id).length}</span>
            </header>
            {opportunities
              .filter((opportunity) => opportunity.status === column.id)
              .map((opportunity) => {
                const owner = employees.find((employee) => employee.id === opportunity.ownerEmployeeId);
                return (
                  <article className="opportunity-card" key={opportunity.id}>
                    <BadgeDollarSign size={17} />
                    <small>{opportunity.client}</small>
                    <h3>{opportunity.title}</h3>
                    <b>{opportunity.value.toLocaleString("ko-KR")}원</b>
                    <p>{opportunity.nextAction || "다음 행동 미정"}</p>
                    <footer>
                      <span>{owner?.name || "미지정"}</span>
                      <select
                        aria-label={`${opportunity.title} 상태`}
                        value={opportunity.status}
                        onChange={(event) => move(opportunity, event.target.value as Opportunity["status"])}
                      >
                        {columns.map((status) => <option key={status.id} value={status.id}>{status.label}</option>)}
                      </select>
                    </footer>
                  </article>
                );
              })}
          </section>
        ))}
      </div>
    </section>
  );
}
