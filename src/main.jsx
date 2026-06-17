import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  BriefcaseBusiness,
  CircleStop,
  Clipboard,
  Crown,
  FileText,
  FolderOpen,
  Save,
  Play,
  RotateCcw,
  Settings,
  UserRoundCog,
  Users
} from "lucide-react";
import "./styles.css";

const statusLabel = {
  created: "접수",
  planning: "분석",
  building: "구현",
  reviewing: "리뷰",
  completed: "완료",
  failed: "실패",
  stopped: "중지",
  queued: "대기",
  running: "작업 중",
  done: "완료",
  idle: "대기"
};

const fileStatusLabel = {
  added: "추가",
  modified: "수정",
  deleted: "삭제"
};

const modelPresets = ["default", "gpt-5.5", "gpt-5.4", "gpt-5.4-mini"];
const efforts = ["low", "medium", "high", "xhigh"];
const agentSeatPositions = {
  pm: { left: "20%", top: "34%" },
  developer: { left: "50%", top: "33%" },
  reviewer: { left: "80%", top: "36%" }
};

const avatarOptions = {
  headwear: ["none", "cap", "beanie", "crown", "headset", "hardhat", "beret"],
  expression: ["neutral", "smile", "focus", "serious", "sleepy", "spark"],
  skin: ["warm", "light", "tan", "brown", "olive", "rose"],
  outfit: ["manager", "hoodie", "jacket", "lab", "review", "suit", "overalls", "cardigan"],
  badge: ["none", "gold", "blue", "green", "red", "star"]
};

const skinColors = {
  warm: "#e0a16d",
  light: "#f0c99a",
  tan: "#c98254",
  brown: "#8f563b",
  olive: "#b58f5a",
  rose: "#e5a0a0"
};

const outfitColors = {
  manager: "#d89b3d",
  hoodie: "#3f9e70",
  jacket: "#4d86c6",
  lab: "#edf2e9",
  review: "#6f7b86",
  suit: "#2d382f",
  overalls: "#7d6ad8",
  cardigan: "#b95f4d"
};

const defaultAvatars = {
  boss: { headwear: "crown", expression: "smile", skin: "warm", outfit: "suit", badge: "gold" },
  pm: { headwear: "cap", expression: "smile", skin: "warm", outfit: "manager", badge: "gold" },
  developer: { headwear: "headset", expression: "focus", skin: "tan", outfit: "hoodie", badge: "green" },
  reviewer: { headwear: "beret", expression: "serious", skin: "light", outfit: "jacket", badge: "blue" }
};

function avatarFor(agent) {
  return { ...(defaultAvatars[agent.id] || defaultAvatars.pm), ...(agent.avatar || {}) };
}

function PixelAvatar({ avatar }) {
  const skin = skinColors[avatar.skin] || skinColors.warm;
  const outfit = outfitColors[avatar.outfit] || outfitColors.manager;
  const dark = "#20251f";
  const hair = "#3b2a1b";

  return (
    <svg className="pixel-avatar" viewBox="0 0 64 72" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="14" y="46" width="36" height="22" fill={outfit} />
      <rect x="22" y="46" width="20" height="8" fill={avatar.outfit === "lab" ? "#ffffff" : "#f7f8f4"} />
      <rect x="28" y="46" width="8" height="22" fill={avatar.outfit === "suit" ? "#d89b3d" : "#263027"} />
      <rect x="8" y="52" width="8" height="14" fill={outfit} />
      <rect x="48" y="52" width="8" height="14" fill={outfit} />
      <rect x="18" y="18" width="28" height="26" fill={skin} />
      <rect x="16" y="14" width="32" height="8" fill={hair} />
      <rect x="20" y="10" width="24" height="8" fill={hair} />
      {avatar.headwear === "cap" && <><rect x="16" y="8" width="30" height="8" fill="#2f5f48" /><rect x="40" y="14" width="12" height="4" fill="#2f5f48" /></>}
      {avatar.headwear === "beanie" && <><rect x="18" y="6" width="28" height="10" fill="#7d6ad8" /><rect x="24" y="2" width="16" height="4" fill="#7d6ad8" /></>}
      {avatar.headwear === "crown" && <><rect x="18" y="8" width="28" height="6" fill="#f2c94c" /><rect x="20" y="4" width="6" height="6" fill="#f2c94c" /><rect x="30" y="2" width="6" height="8" fill="#f2c94c" /><rect x="40" y="4" width="6" height="6" fill="#f2c94c" /></>}
      {avatar.headwear === "headset" && <><rect x="14" y="18" width="4" height="18" fill="#111810" /><rect x="46" y="18" width="4" height="18" fill="#111810" /><rect x="18" y="10" width="28" height="4" fill="#111810" /><rect x="42" y="36" width="8" height="4" fill="#111810" /></>}
      {avatar.headwear === "hardhat" && <><rect x="16" y="8" width="32" height="8" fill="#f2c94c" /><rect x="20" y="4" width="24" height="6" fill="#f2c94c" /><rect x="30" y="4" width="4" height="12" fill="#d89b3d" /></>}
      {avatar.headwear === "beret" && <><rect x="14" y="8" width="34" height="8" fill="#4d4a55" /><rect x="22" y="4" width="20" height="6" fill="#4d4a55" /></>}
      {avatar.expression === "smile" && <><rect x="22" y="28" width="6" height="4" fill={dark} /><rect x="38" y="28" width="6" height="4" fill={dark} /><rect x="26" y="38" width="12" height="4" fill="#7e2f2f" /></>}
      {avatar.expression === "neutral" && <><rect x="22" y="28" width="6" height="4" fill={dark} /><rect x="38" y="28" width="6" height="4" fill={dark} /><rect x="28" y="38" width="10" height="3" fill="#7e2f2f" /></>}
      {avatar.expression === "focus" && <><rect x="20" y="27" width="10" height="4" fill={dark} /><rect x="36" y="27" width="10" height="4" fill={dark} /><rect x="30" y="38" width="8" height="3" fill="#7e2f2f" /></>}
      {avatar.expression === "serious" && <><rect x="20" y="28" width="10" height="4" fill={dark} /><rect x="36" y="28" width="10" height="4" fill={dark} /><rect x="24" y="38" width="16" height="3" fill="#7e2f2f" /></>}
      {avatar.expression === "sleepy" && <><rect x="22" y="30" width="8" height="2" fill={dark} /><rect x="38" y="30" width="8" height="2" fill={dark} /><rect x="30" y="38" width="8" height="3" fill="#7e2f2f" /></>}
      {avatar.expression === "spark" && <><rect x="22" y="27" width="6" height="6" fill="#ffffff" /><rect x="24" y="29" width="2" height="2" fill={dark} /><rect x="38" y="27" width="6" height="6" fill="#ffffff" /><rect x="40" y="29" width="2" height="2" fill={dark} /><rect x="26" y="38" width="12" height="4" fill="#7e2f2f" /></>}
      <rect x="30" y="34" width="6" height="3" fill="#8b5a35" />
      {avatar.badge !== "none" && <rect x="42" y="52" width="6" height="6" fill={avatar.badge === "gold" ? "#f2c94c" : avatar.badge === "blue" ? "#4d86c6" : avatar.badge === "green" ? "#3f9e70" : avatar.badge === "red" ? "#b94343" : "#ffffff"} />}
      {avatar.badge === "star" && <rect x="44" y="50" width="2" height="10" fill="#f2c94c" />}
    </svg>
  );
}

function App() {
  const [agents, setAgents] = useState([]);
  const [runs, setRuns] = useState([]);
  const [usage, setUsage] = useState(null);
  const [activeRun, setActiveRun] = useState(null);
  const [projectTitle, setProjectTitle] = useState("새 프로젝트");
  const [request, setRequest] = useState("");
  const [followUpRequest, setFollowUpRequest] = useState("");
  const [target, setTarget] = useState("team");
  const [bossAvatar, setBossAvatar] = useState(defaultAvatars.boss);
  const [avatarModal, setAvatarModal] = useState(null);
  const [instructionModal, setInstructionModal] = useState(null);
  const [selectedRound, setSelectedRound] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [filePreview, setFilePreview] = useState(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileNotice, setFileNotice] = useState("");
  const [fileTree, setFileTree] = useState([]);
  const [projectNotes, setProjectNotes] = useState("");
  const [notesStatus, setNotesStatus] = useState("");

  const runnableAgents = useMemo(
    () => agents.filter((agent) => ["pm", "developer", "reviewer"].includes(agent.id)),
    [agents]
  );
  const activeStatuses = ["created", "planning", "building", "reviewing"];
  const isRunActive = activeRun && activeStatuses.includes(activeRun.status);
  const isOfficeWorking = Boolean(isRunActive);
  const visibleAgents = useMemo(() => {
    const source = activeRun?.agents?.length ? activeRun.agents : runnableAgents;
    return source.map((agent) => {
      const currentAgent = agents.find((item) => item.id === agent.id);
      return {
        ...agent,
        ...(currentAgent || {}),
        status: agent.status
      };
    });
  }, [activeRun?.agents, agents, runnableAgents]);
  const rounds = activeRun?.rounds?.length
    ? activeRun.rounds
    : activeRun
      ? [{
          round: activeRun.round || 1,
          type: "initial",
          request: activeRun.currentRequest || activeRun.request,
          targetAgentIds: activeRun.targetAgentIds || ["team"],
          status: activeRun.status,
          changedFiles: activeRun.artifacts?.filter((artifact) => artifact.type === "file") || [],
          finalResult: activeRun.finalResult || ""
        }]
      : [];
  const selectedRoundNumber = selectedRound || activeRun?.round || rounds.at(-1)?.round || 1;
  const selectedRoundData = rounds.find((round) => round.round === selectedRoundNumber) || rounds.at(-1);
  const messages = (activeRun?.messages || []).filter(
    (message) => !selectedRoundData || (message.meta?.round || 1) === selectedRoundData.round
  );
  const visibleMessages = messages.slice(-80);
  const selectedTargetIds = target === "team" ? ["team"] : [target];
  const canRetryRound = Boolean(activeRun && selectedRoundData && !isRunActive);

  function targetLabel(targetAgentIds = ["team"]) {
    if (targetAgentIds.includes("team")) return "팀 전체";
    return targetAgentIds
      .map((id) => runnableAgents.find((agent) => agent.id === id)?.name || id)
      .join(", ");
  }

  useEffect(() => {
    fetch("/api/agents")
      .then((res) => res.json())
      .then((serverAgents) => {
        const saved = JSON.parse(localStorage.getItem("zozincompany.agents") || "null");
        if (!Array.isArray(saved)) {
          setAgents(serverAgents.map((agent) => ({ ...agent, defaultPrompt: agent.prompt })));
          return;
        }
        setAgents(
          serverAgents.map((agent) => {
            const savedAgent = saved.find((item) => item.id === agent.id);
            return {
              ...agent,
              ...(savedAgent || {}),
              defaultPrompt: agent.prompt,
              prompt: savedAgent?.prompt ?? agent.prompt
            };
          })
        );
      })
      .catch(() => setAgents([]));

    fetch("/api/runs")
      .then((res) => res.json())
      .then(setRuns)
      .catch(() => setRuns([]));

    fetch("/api/usage")
      .then((res) => res.json())
      .then(setUsage)
      .catch(() => setUsage(null));
  }, []);

  useEffect(() => {
    if (agents.length > 0) {
      localStorage.setItem("zozincompany.agents", JSON.stringify(agents));
    }
  }, [agents]);

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem("zozincompany.bossAvatar") || "null");
    if (saved) setBossAvatar({ ...defaultAvatars.boss, ...saved });
  }, []);

  useEffect(() => {
    localStorage.setItem("zozincompany.bossAvatar", JSON.stringify(bossAvatar));
  }, [bossAvatar]);

  useEffect(() => {
    if (!activeRun?.runId) return;
    const source = new EventSource(`/api/runs/${activeRun.runId}/events`);
    source.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.run) {
        setActiveRun(data.run);
        setRuns((items) => [data.run, ...items.filter((item) => item.runId !== data.run.runId)]);
        fetch("/api/usage")
          .then((res) => res.json())
          .then(setUsage)
          .catch(() => {});
      }
    };
    return () => source.close();
  }, [activeRun?.runId]);

  useEffect(() => {
    if (!activeRun) {
      setSelectedRound(null);
      return;
    }
    setSelectedRound(activeRun.round || rounds.at(-1)?.round || 1);
  }, [activeRun?.runId, activeRun?.round]);

  useEffect(() => {
    setFilePreview(null);
    setFileNotice("");
  }, [activeRun?.runId, selectedRoundData?.round]);

  useEffect(() => {
    if (!activeRun?.runId) {
      setFileTree([]);
      return;
    }

    fetch(`/api/runs/${activeRun.runId}/tree`)
      .then((res) => res.json())
      .then((data) => setFileTree(data.tree || []))
      .catch(() => setFileTree([]));
  }, [activeRun?.runId, activeRun?.updatedAt]);

  useEffect(() => {
    if (!activeRun?.runId) {
      setProjectNotes("");
      setNotesStatus("");
      return;
    }

    fetch(`/api/runs/${activeRun.runId}/notes`)
      .then((res) => res.json())
      .then((data) => setProjectNotes(data.notes || ""))
      .catch(() => setProjectNotes(""));
  }, [activeRun?.runId]);

  function updateAgent(id, field, value) {
    setAgents((items) =>
      items.map((agent) => (agent.id === id ? { ...agent, [field]: value } : agent))
    );
  }

  function updateAvatar(id, field, value) {
    if (id === "boss") {
      setBossAvatar((avatar) => ({ ...avatar, [field]: value }));
      return;
    }
    setAgents((items) =>
      items.map((agent) =>
        agent.id === id
          ? { ...agent, avatar: { ...avatarFor(agent), [field]: value } }
          : agent
      )
    );
  }

  async function startRun(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectTitle,
          request,
          agents: runnableAgents,
          targetAgentIds: selectedTargetIds
        })
      });
      const run = await res.json();
      if (!res.ok) throw new Error(run.error || "실행 시작 실패");
      setActiveRun(run);
      setRuns((items) => [run, ...items]);
      setSelectedRound(run.round || 1);
      setRequest("");
    } finally {
      setSubmitting(false);
    }
  }

  async function continueRun(event) {
    event.preventDefault();
    if (!activeRun || !followUpRequest.trim()) return;
    setContinuing(true);
    try {
      const res = await fetch(`/api/runs/${activeRun.runId}/continue`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request: followUpRequest,
          agents: runnableAgents,
          targetAgentIds: selectedTargetIds
        })
      });
      const run = await res.json();
      if (!res.ok) throw new Error(run.error || "추가 요청 실패");
      setActiveRun(run);
      setRuns((items) => [run, ...items.filter((item) => item.runId !== run.runId)]);
      setSelectedRound(run.round || 1);
      setFollowUpRequest("");
    } finally {
      setContinuing(false);
    }
  }

  async function retrySelectedRound(targetAgentIds) {
    if (!activeRun || !selectedRoundData) return;
    setRetrying(true);
    try {
      const res = await fetch(`/api/runs/${activeRun.runId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          round: selectedRoundData.round,
          agents: runnableAgents,
          targetAgentIds
        })
      });
      const run = await res.json();
      if (!res.ok) throw new Error(run.error || "재실행 실패");
      setActiveRun(run);
      setRuns((items) => [run, ...items.filter((item) => item.runId !== run.runId)]);
      setSelectedRound(run.round || 1);
    } finally {
      setRetrying(false);
    }
  }

  async function previewFile(file) {
    if (!activeRun || !file?.path) return;
    setFileNotice("");
    if (file.status === "deleted") {
      setFilePreview({
        path: file.path,
        status: "deleted",
        message: "삭제된 파일이라 미리볼 수 없습니다."
      });
      return;
    }

    setFileLoading(true);
    try {
      const res = await fetch(`/api/runs/${activeRun.runId}/files?path=${encodeURIComponent(file.path)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "파일을 읽지 못했습니다.");
      setFilePreview(data);
    } catch (error) {
      setFilePreview({
        path: file.path,
        error: error.message
      });
    } finally {
      setFileLoading(false);
    }
  }

  function insertFileReference(filePath = filePreview?.path) {
    if (!filePath) return;
    const line = `\n\n참조 파일: ${filePath}\n`;
    if (activeRun) {
      setFollowUpRequest((value) => `${value}${line}`);
    } else {
      setRequest((value) => `${value}${line}`);
    }
  }

  async function saveProjectNotes() {
    if (!activeRun) return;
    setNotesStatus("저장 중...");
    try {
      const res = await fetch(`/api/runs/${activeRun.runId}/notes`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: projectNotes })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "메모 저장 실패");
      setNotesStatus("저장됨");
      fetch(`/api/runs/${activeRun.runId}/tree`)
        .then((treeRes) => treeRes.json())
        .then((treeData) => setFileTree(treeData.tree || []))
        .catch(() => {});
    } catch (error) {
      setNotesStatus(error.message);
    }
  }

  async function copyFilePath() {
    if (!filePreview?.absolutePath && !filePreview?.path) return;
    const value = filePreview.absolutePath || filePreview.path;
    try {
      await navigator.clipboard.writeText(value);
      setFileNotice("경로를 복사했습니다.");
    } catch {
      setFileNotice(value);
    }
  }

  async function openFileLocation() {
    if (!activeRun || !filePreview?.path) return;
    setFileNotice("");
    try {
      const res = await fetch(`/api/runs/${activeRun.runId}/open-file-location`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: filePreview.path })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "파일 위치를 열지 못했습니다.");
      setFileNotice("파일 위치를 열었습니다.");
    } catch (error) {
      setFileNotice(error.message);
    }
  }

  async function stopRun() {
    if (!activeRun) return;
    await fetch(`/api/runs/${activeRun.runId}/stop`, { method: "POST" });
  }

  const editingAvatar =
    avatarModal === "boss"
      ? { id: "boss", name: "Boss", avatar: bossAvatar }
      : runnableAgents.find((agent) => agent.id === avatarModal);
  const editingInstruction = runnableAgents.find((agent) => agent.id === instructionModal);

  function renderTree(nodes, depth = 0) {
    return nodes.map((node) => (
      <div className="tree-node" key={node.path} style={{ "--depth": depth }}>
        {node.type === "directory" ? (
          <>
            <div className="tree-directory">
              <FolderOpen size={13} />
              <span>{node.name}</span>
            </div>
            {node.children?.length ? renderTree(node.children, depth + 1) : null}
          </>
        ) : (
          <button className="tree-file" onClick={() => previewFile(node)} type="button">
            <FileText size={13} />
            <span>{node.name}</span>
          </button>
        )}
      </div>
    ));
  }

  return (
    <main className="office-app">
      <section className="office-stage">
        <header className="topbar">
          <div className="brand">
            <BriefcaseBusiness size={22} />
            <div>
              <strong>zozincompany</strong>
              <span>local Codex office</span>
            </div>
          </div>
          <div className="run-chip">
            {activeRun ? `${activeRun.projectTitle} · Round ${selectedRoundData?.round || activeRun.round || 1}` : "프로젝트 대기"}
          </div>
        </header>

        <div className={`office-scene ${isOfficeWorking ? "working" : "roaming"}`}>
          <div className="window-strip" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="board-wall">
            <span>STATUS</span>
            <strong>{statusLabel[activeRun?.status] || "대기"}</strong>
          </div>

          {visibleAgents.map((agent) => (
            <button
              className={`npc ${agent.id} ${agent.status || "idle"} ${target === agent.id ? "selected" : ""}`}
              key={agent.id}
              style={isOfficeWorking ? agentSeatPositions[agent.id] : undefined}
              onClick={() => setTarget(agent.id)}
              type="button"
              title={`${agent.name}에게 지시`}
            >
              <span className="npc-avatar">
                <PixelAvatar avatar={avatarFor(agent)} />
              </span>
              <span className="npc-name">{agent.name}</span>
              <span className="npc-status">{statusLabel[agent.status] || "대기"}</span>
            </button>
          ))}

          <button
            className={`team-zone ${target === "team" ? "selected" : ""}`}
            onClick={() => setTarget("team")}
            type="button"
          >
            <Users size={20} />
            팀 전체
          </button>

          <form className="boss-desk" onSubmit={activeRun ? continueRun : startRun}>
            <div className="boss-seat">
              <PixelAvatar avatar={bossAvatar} />
              <span>사장석</span>
            </div>
            <div className="command-fields">
              {!activeRun && (
                <input
                  value={projectTitle}
                  onChange={(event) => setProjectTitle(event.target.value)}
                  placeholder="프로젝트 이름"
                />
              )}
              <textarea
                value={activeRun ? followUpRequest : request}
                onChange={(event) =>
                  activeRun ? setFollowUpRequest(event.target.value) : setRequest(event.target.value)
                }
                placeholder={
                  target === "team"
                    ? "팀 전체에 지시할 업무를 입력하세요."
                    : `${visibleAgents.find((agent) => agent.id === target)?.name || "에이전트"}에게 지시할 업무를 입력하세요.`
                }
                rows={4}
                disabled={Boolean(isRunActive)}
              />
            </div>
            <div className="command-actions">
              <button
                className="primary"
                disabled={
                  isRunActive ||
                  submitting ||
                  continuing ||
                  !(activeRun ? followUpRequest.trim() : request.trim())
                }
              >
                <Play size={16} />
                {activeRun ? "수정 지시" : "프로젝트 시작"}
              </button>
              <button type="button" className="secondary" onClick={stopRun} disabled={!isRunActive}>
                <CircleStop size={16} />
                중지
              </button>
            </div>
          </form>
        </div>

        <section className="operations">
          <div className="log-console">
            <div className="section-title">
              <Activity size={16} />
              Round {selectedRoundData?.round || 1} 작업 로그
            </div>
            <div className="messages">
              {messages.length === 0 ? (
                <p className="empty">사장석에서 업무를 지시하면 로그가 표시됩니다.</p>
              ) : (
                visibleMessages.map((message, index) => (
                  <div className={`message ${message.agentId}`} key={`${message.timestamp}-${index}`}>
                    <span>{message.agentId}</span>
                    <p>{message.content}</p>
                    <time>{new Date(message.timestamp).toLocaleTimeString()}</time>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="result-panel">
            <div className="section-title">라운드 결과</div>
            {activeRun ? (
              <div className="round-tabs">
                {rounds.map((round) => (
                  <button
                    className={round.round === selectedRoundData?.round ? "selected" : ""}
                    key={round.round}
                    onClick={() => setSelectedRound(round.round)}
                    type="button"
                  >
                    R{round.round}
                    <span>{statusLabel[round.status] || round.status}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <div className="round-summary">
              <div>
                <b>요청</b>
                <p>{selectedRoundData?.request || "프로젝트 실행 후 요청이 표시됩니다."}</p>
              </div>
              <div>
                <b>대상</b>
                <p>{targetLabel(selectedRoundData?.targetAgentIds || ["team"])}</p>
              </div>
            </div>
            {selectedRoundData?.errorMessage ? (
              <div className="round-error">
                <b>실패/중지 원인</b>
                <p>
                  {selectedRoundData.failedAgentId ? `${selectedRoundData.failedAgentId}: ` : ""}
                  {selectedRoundData.errorMessage}
                </p>
              </div>
            ) : null}
            {activeRun ? (
              <div className="run-controls">
                <button
                  className="secondary"
                  disabled={!canRetryRound || retrying}
                  onClick={() => retrySelectedRound(selectedRoundData?.targetAgentIds || ["team"])}
                  type="button"
                >
                  <RotateCcw size={15} />
                  선택 라운드 재시도
                </button>
                <button
                  className="secondary"
                  disabled={!canRetryRound || retrying}
                  onClick={() => retrySelectedRound(selectedTargetIds)}
                  type="button"
                >
                  {target === "team" ? "팀 전체 다시 실행" : `${targetLabel(selectedTargetIds)}만 재실행`}
                </button>
              </div>
            ) : null}
            <pre>{selectedRoundData?.finalResult || activeRun?.finalResult || "완료된 실행 결과가 여기에 표시됩니다."}</pre>
            <div className="file-list">
              <b>변경 파일</b>
              {selectedRoundData?.changedFiles?.length ? (
                selectedRoundData.changedFiles.map((file) => (
                  <button
                    className={`file-row ${filePreview?.path === file.path ? "selected" : ""}`}
                    key={`${file.status}-${file.path}`}
                    onClick={() => previewFile(file)}
                    type="button"
                  >
                    <span>{fileStatusLabel[file.status] || file.status}</span>
                    <code>{file.path}</code>
                  </button>
                ))
              ) : (
                <p className="empty-light">기록된 변경 파일이 없습니다.</p>
              )}
            </div>
            <div className="file-preview">
              <div className="file-preview-head">
                <b>
                  <FileText size={14} />
                  파일 미리보기
                </b>
                <div>
                  <button className="secondary" disabled={!filePreview} onClick={copyFilePath} type="button">
                    <Clipboard size={14} />
                    경로 복사
                  </button>
                  <button className="secondary" disabled={!filePreview?.path} onClick={openFileLocation} type="button">
                    <FolderOpen size={14} />
                    위치 열기
                  </button>
                  <button className="secondary" disabled={!filePreview?.path} onClick={() => insertFileReference()} type="button">
                    참조 삽입
                  </button>
                </div>
              </div>
              {fileLoading ? (
                <p className="empty-light">파일을 읽는 중입니다.</p>
              ) : filePreview?.content !== undefined ? (
                <pre>{filePreview.content}</pre>
              ) : filePreview?.tooLarge ? (
                <p className="empty-light">
                  파일이 너무 큽니다. {filePreview.size?.toLocaleString()} bytes, 최대 {filePreview.maxPreviewBytes?.toLocaleString()} bytes까지 미리볼 수 있습니다.
                </p>
              ) : filePreview?.binary ? (
                <p className="empty-light">바이너리 파일이라 앱 안에서 미리볼 수 없습니다.</p>
              ) : filePreview?.message || filePreview?.error ? (
                <p className="empty-light">{filePreview.message || filePreview.error}</p>
              ) : (
                <p className="empty-light">변경 파일을 클릭하면 내용이 표시됩니다.</p>
              )}
              {fileNotice ? <p className="file-notice">{fileNotice}</p> : null}
            </div>
            <div className="artifact-path">{activeRun?.workspacePath || "workspace 경로 대기 중"}</div>
          </div>
        </section>
      </section>

      <aside className="control-panel">
        <div className="notice">
          로컬 Codex 로그인 세션을 사용합니다. 실행량은 이 PC 사용자의 ChatGPT/Codex 플랜 한도에 포함될 수 있습니다.
        </div>

        <section className="target-panel">
          <h2>사용량</h2>
          <div className="usage-card">
            <strong>{usage?.totalTokens?.toLocaleString() || "0"}</strong>
            <span>이 앱에서 관측한 누적 tokens used</span>
            <p>플랜 잔량이 아니라 로컬 실행 로그 기준 추정치입니다.</p>
          </div>
        </section>

        <section className="target-panel">
          <h2>지시 대상</h2>
          <div className="target-grid">
            <button className={target === "team" ? "selected" : ""} onClick={() => setTarget("team")}>
              팀 전체
            </button>
            {runnableAgents.map((agent) => (
              <button
                className={target === agent.id ? "selected" : ""}
                key={agent.id}
                onClick={() => setTarget(agent.id)}
              >
                {agent.name}
              </button>
            ))}
          </div>
        </section>

        <section className="project-context">
          <h2>
            <FileText size={16} />
            프로젝트 컨텍스트
          </h2>
          <label>
            프로젝트 메모
            <textarea
              disabled={!activeRun}
              onChange={(event) => setProjectNotes(event.target.value)}
              placeholder="프로젝트 목적, 주의사항, 금지사항을 적어두면 다음 실행부터 에이전트 프롬프트에 포함됩니다."
              rows={5}
              value={projectNotes}
            />
          </label>
          <div className="context-actions">
            <button className="secondary" disabled={!activeRun} onClick={saveProjectNotes} type="button">
              <Save size={14} />
              메모 저장
            </button>
            <span>{notesStatus}</span>
          </div>
          <div className="file-tree">
            <b>파일 트리</b>
            {activeRun ? (
              fileTree.length ? renderTree(fileTree) : <p className="empty-light">파일이 없습니다.</p>
            ) : (
              <p className="empty-light">프로젝트를 선택하면 파일 트리가 표시됩니다.</p>
            )}
          </div>
        </section>

        <section className="settings-panel">
          <h2>
            <Settings size={16} />
            모델 설정
          </h2>
          {runnableAgents.map((agent) => (
            <div className="agent-config" key={agent.id}>
              <div className="agent-config-head">
                <strong>{agent.name}</strong>
                <label className="checkline">
                  <input
                    type="checkbox"
                    checked={agent.enabled !== false}
                    onChange={(event) => updateAgent(agent.id, "enabled", event.target.checked)}
                  />
                  실행
                </label>
              </div>
              <p className="agent-prompt-preview">{agent.prompt}</p>
              <label>
                model
                <select value={agent.model} onChange={(event) => updateAgent(agent.id, "model", event.target.value)}>
                  {modelPresets.map((model) => (
                    <option value={model} key={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                reasoning effort
                <select
                  value={agent.reasoningEffort}
                  onChange={(event) => updateAgent(agent.id, "reasoningEffort", event.target.value)}
                >
                  {efforts.map((effort) => (
                    <option value={effort} key={effort}>
                      {effort}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ))}
          <button className="secondary" onClick={() => setAvatarModal("boss")} type="button">
            <UserRoundCog size={16} />
            보스 아바타 설정
          </button>
          <div className="avatar-buttons">
            {runnableAgents.map((agent) => (
              <button className="secondary" key={agent.id} onClick={() => setAvatarModal(agent.id)} type="button">
                {agent.name} 외형
              </button>
            ))}
          </div>
          <div className="avatar-buttons">
            {runnableAgents.map((agent) => (
              <button className="secondary" key={agent.id} onClick={() => setInstructionModal(agent.id)} type="button">
                {agent.name} 지침
              </button>
            ))}
          </div>
        </section>

        <section className="run-history">
          <h2>
            <RotateCcw size={16} />
            프로젝트
          </h2>
          <div className="run-list">
            {runs.map((run) => (
              <button key={run.runId} onClick={() => setActiveRun(run)}>
                <span>{run.projectTitle}</span>
                <b>{statusLabel[run.status] || run.status} · R{run.round || 1}</b>
              </button>
            ))}
          </div>
        </section>
      </aside>
      {editingAvatar && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setAvatarModal(null)}>
          <section className="avatar-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <header>
              <h2>{editingAvatar.name} 아바타 설정</h2>
              <button className="secondary" onClick={() => setAvatarModal(null)} type="button">닫기</button>
            </header>
            <div className="avatar-editor">
              <div className="avatar-preview large">
                <PixelAvatar avatar={avatarFor(editingAvatar)} />
              </div>
              <div className="avatar-fields">
                {Object.entries(avatarOptions).map(([field, options]) => (
                  <label key={field}>
                    {field}
                    <select
                      value={avatarFor(editingAvatar)[field]}
                      onChange={(event) => updateAvatar(editingAvatar.id, field, event.target.value)}
                    >
                      {options.map((option) => (
                        <option value={option} key={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
      {editingInstruction && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setInstructionModal(null)}>
          <section className="avatar-modal instruction-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <header>
              <h2>{editingInstruction.name} 지침 설정</h2>
              <button className="secondary" onClick={() => setInstructionModal(null)} type="button">닫기</button>
            </header>
            <div className="instruction-editor">
              <label>
                현재 지침
                <textarea
                  value={editingInstruction.prompt || ""}
                  onChange={(event) => updateAgent(editingInstruction.id, "prompt", event.target.value)}
                  rows={8}
                />
              </label>
              <div className="default-instruction">
                <div>
                  <b>디폴트 지침</b>
                  <p>{editingInstruction.defaultPrompt || "기본 지침이 없습니다."}</p>
                </div>
                <button
                  className="secondary"
                  onClick={() => updateAgent(editingInstruction.id, "prompt", editingInstruction.defaultPrompt || "")}
                  type="button"
                >
                  기본값 복원
                </button>
              </div>
              <div className="prompt-tips">
                <b>지침 작성 팁</b>
                <ul>
                  <li>역할이 해야 할 일과 하지 말아야 할 일을 같이 적으세요.</li>
                  <li>산출물 형식, 검증 기준, 파일 수정 범위를 구체적으로 적으면 안정적입니다.</li>
                  <li>비밀키, 외부 배포, 결제, 삭제처럼 위험한 행동은 확인 없이 하지 말라고 적어두세요.</li>
                  <li>너무 긴 지침보다 반복해서 지킬 수 있는 3~7개 규칙이 잘 동작합니다.</li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
