import { FormEvent, useState } from "react";
import { FolderOpen, Plus, Rocket, Save } from "lucide-react";
import type { Employee, Project, ProjectStage } from "../../shared/types";
import { patch, post } from "../lib/api";

const stages: Array<{ id: ProjectStage; label: string }> = [
  { id: "opportunity", label: "영업기회" },
  { id: "proposal", label: "제안" },
  { id: "contracted", label: "계약" },
  { id: "discovery", label: "요구분석" },
  { id: "delivery", label: "개발" },
  { id: "qa", label: "QA" },
  { id: "acceptance", label: "고객검수" },
  { id: "release", label: "배포" },
  { id: "maintenance", label: "운영" },
  { id: "closed", label: "종료" }
];

interface ProjectPanelProps {
  projects: Project[];
  employees: Employee[];
  onResponse(value: unknown): void;
  onError(message: string): void;
}

export function ProjectPanel({ projects, employees, onResponse, onError }: ProjectPanelProps) {
  const [showCreate, setShowCreate] = useState(projects.length === 0);
  const [name, setName] = useState("");
  const [client, setClient] = useState("");
  const [rootPath, setRootPath] = useState("");
  const [description, setDescription] = useState("");
  const [recipeProjectId, setRecipeProjectId] = useState("");
  const [recipeName, setRecipeName] = useState("검사");
  const [recipeCommand, setRecipeCommand] = useState("npm.cmd run check");
  const [recipeKind, setRecipeKind] = useState<"check" | "build" | "push" | "deploy" | "custom">("check");
  const [busy, setBusy] = useState(false);

  async function selectDirectory() {
    const selected = await window.zozinDesktop?.selectProjectDirectory();
    if (selected) setRootPath(selected);
  }

  async function createProject(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await post("/api/projects", {
        name,
        client: client || "내부 프로젝트",
        rootPath,
        description,
        acceptanceCriteria: [],
        assignedEmployeeIds: [],
        estimatedRevenue: 0,
        estimatedCost: 0
      });
      onResponse(result);
      setName("");
      setClient("");
      setDescription("");
      setRootPath("");
      setShowCreate(false);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function changeStage(project: Project, stage: ProjectStage) {
    try {
      const index = stages.findIndex((candidate) => candidate.id === stage);
      const result = await patch(`/api/projects/${project.id}`, {
        stage,
        progress: stage === "closed" ? 100 : Math.max(project.progress, index * 10)
      });
      onResponse(result);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function addRecipe(event: FormEvent) {
    event.preventDefault();
    const project = projects.find((candidate) => candidate.id === recipeProjectId);
    if (!project) return;
    try {
      const result = await post(`/api/projects/${project.id}/recipes`, {
        name: recipeName,
        kind: recipeKind,
        command: recipeCommand,
        cwd: project.rootPath,
        requiresNetwork: ["push", "deploy"].includes(recipeKind)
      });
      onResponse(result);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function requestRecipe(projectId: string, recipeId: string) {
    try {
      onResponse(await post(`/api/projects/${projectId}/recipes/${recipeId}/request`));
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  return (
    <section className="workspace-view">
      <div className="view-heading">
        <div>
          <small>PROJECT DELIVERY</small>
          <h1>프로젝트 포트폴리오</h1>
          <p>영업 이후 요구분석부터 납품·운영까지 한 흐름으로 관리합니다.</p>
        </div>
        <button className="primary-action compact" onClick={() => setShowCreate((value) => !value)} type="button">
          <Plus size={16} /> 프로젝트 등록
        </button>
      </div>

      {showCreate ? (
        <form className="sheet-form project-create" onSubmit={createProject}>
          <label>
            프로젝트 이름
            <input required value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            고객
            <input value={client} onChange={(event) => setClient(event.target.value)} />
          </label>
          <label className="wide">
            로컬 프로젝트 폴더
            <div className="path-input">
              <input
                required
                value={rootPath}
                onChange={(event) => setRootPath(event.target.value)}
                placeholder="C:\projects\my-app"
              />
              <button onClick={selectDirectory} type="button">
                <FolderOpen size={16} /> 선택
              </button>
            </div>
          </label>
          <label className="wide">
            목표와 범위
            <textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <button className="primary-action compact" disabled={busy}>
            <Save size={15} /> 등록
          </button>
        </form>
      ) : null}

      <div className="project-grid">
        {projects.map((project) => (
          <article className="project-card" key={project.id}>
            <header>
              <span className={`risk risk-${project.risk}`}>{project.risk.toUpperCase()}</span>
              <small>{project.client}</small>
              <h2>{project.name}</h2>
              <p>{project.description || "프로젝트 설명이 없습니다."}</p>
            </header>
            <div className="progress-track">
              <span style={{ width: `${project.progress}%` }} />
            </div>
            <div className="project-metrics">
              <div><span>진행률</span><b>{project.progress}%</b></div>
              <div><span>담당</span><b>{project.assignedEmployeeIds.length}명</b></div>
              <div><span>비용 위험</span><b>{project.risk}</b></div>
            </div>
            <label>
              프로젝트 단계
              <select
                value={project.stage}
                onChange={(event) => changeStage(project, event.target.value as ProjectStage)}
              >
                {stages.map((stage) => (
                  <option key={stage.id} value={stage.id}>{stage.label}</option>
                ))}
              </select>
            </label>
            <div className="assigned-avatars">
              {project.assignedEmployeeIds.map((employeeId) => {
                const employee = employees.find((candidate) => candidate.id === employeeId);
                return employee ? <span key={employee.id} title={employee.name}>{employee.name.slice(-1)}</span> : null;
              })}
            </div>
            <div className="recipe-list">
              {project.recipes.map((recipe) => (
                <button key={recipe.id} onClick={() => requestRecipe(project.id, recipe.id)} type="button">
                  <Rocket size={13} /> {recipe.name} 승인 요청
                </button>
              ))}
            </div>
          </article>
        ))}
        {projects.length === 0 ? (
          <div className="empty-state">
            <FolderOpen size={30} />
            <h2>등록된 프로젝트가 없습니다.</h2>
            <p>새 폴더를 만들거나 기존 로컬 저장소를 연결하세요.</p>
          </div>
        ) : null}
      </div>

      {projects.length ? (
        <form className="sheet-form recipe-form" onSubmit={addRecipe}>
          <div className="section-heading wide">
            <div><small>대표 승인 후 실행</small><h2>프로젝트 명령 레시피</h2></div>
          </div>
          <label>
            프로젝트
            <select required value={recipeProjectId} onChange={(event) => setRecipeProjectId(event.target.value)}>
              <option value="">선택</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </label>
          <label>
            종류
            <select value={recipeKind} onChange={(event) => setRecipeKind(event.target.value as typeof recipeKind)}>
              <option value="check">검사</option>
              <option value="build">빌드</option>
              <option value="push">Git push</option>
              <option value="deploy">배포</option>
              <option value="custom">기타</option>
            </select>
          </label>
          <label>
            이름
            <input value={recipeName} onChange={(event) => setRecipeName(event.target.value)} />
          </label>
          <label className="wide">
            실행 명령
            <input value={recipeCommand} onChange={(event) => setRecipeCommand(event.target.value)} />
          </label>
          <button className="primary-action compact"><Plus size={15} /> 레시피 저장</button>
        </form>
      ) : null}
    </section>
  );
}
