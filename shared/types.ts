export type EmployeeStatus =
  | "idle"
  | "chatting"
  | "planning"
  | "working"
  | "reviewing"
  | "deploying"
  | "waiting_approval"
  | "supporting"
  | "offline";

export type WorkStatus =
  | "draft"
  | "awaiting_approval"
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "interrupted"
  | "cancelled";

export type ProjectStage =
  | "opportunity"
  | "proposal"
  | "contracted"
  | "discovery"
  | "delivery"
  | "qa"
  | "acceptance"
  | "release"
  | "maintenance"
  | "closed";

export type CommandMode = "individual" | "collaboration";
export type WorkKind = "chat" | "task" | "review" | "release";

export interface AvatarProfile {
  skin: string;
  hair: string;
  outfit: string;
  accent: string;
  accessory: "none" | "glasses" | "headset" | "cap" | "beanie";
  portrait?: string;
}

export interface Employee {
  id: string;
  name: string;
  department: string;
  role: string;
  title: string;
  personality: string;
  strengths: string[];
  instruction: string;
  model: string;
  reasoningEffort: string;
  status: EmployeeStatus;
  currentWorkItemId?: string;
  position: { x: number; y: number };
  homePosition: { x: number; y: number };
  avatar: AvatarProfile;
  enabled: boolean;
}

export interface ReleaseRecipe {
  id: string;
  name: string;
  kind: "check" | "build" | "push" | "deploy" | "custom";
  command: string;
  cwd: string;
  requiresNetwork: boolean;
}

export interface Project {
  id: string;
  name: string;
  client: string;
  rootPath: string;
  stage: ProjectStage;
  description: string;
  acceptanceCriteria: string[];
  assignedEmployeeIds: string[];
  estimatedRevenue: number;
  estimatedCost: number;
  progress: number;
  risk: "low" | "medium" | "high";
  recipes: ReleaseRecipe[];
  createdAt: string;
  updatedAt: string;
}

export interface Opportunity {
  id: string;
  title: string;
  client: string;
  value: number;
  probability: number;
  status: "lead" | "qualified" | "proposal" | "won" | "lost";
  ownerEmployeeId: string;
  nextAction: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  employeeId: string;
  projectId?: string;
  threadId?: string;
  title: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: "user" | "employee" | "system";
  employeeId?: string;
  content: string;
  workItemId?: string;
  createdAt: string;
}

export interface WorkItem {
  id: string;
  title: string;
  request: string;
  projectId?: string;
  employeeIds: string[];
  leadEmployeeId: string;
  mode: CommandMode;
  kind: WorkKind;
  status: WorkStatus;
  writeAccess: boolean;
  acceptanceCriteria: string[];
  result?: string;
  error?: string;
  sourceConversationId?: string;
  createdAt: string;
  approvedAt?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface Approval {
  id: string;
  type: "work" | "sensitive_read" | "release" | "scope_change";
  status: "pending" | "approved" | "rejected" | "executed" | "failed";
  title: string;
  description: string;
  workItemId?: string;
  employeeId?: string;
  projectId?: string;
  path?: string;
  recipeId?: string;
  commandSnapshot?: string;
  createdAt: string;
  decidedAt?: string;
  result?: string;
}

export interface MemoryRecord {
  id: string;
  scope: "company" | "employee" | "project";
  scopeId?: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface ActivityEvent {
  id: string;
  type: string;
  title: string;
  detail?: string;
  employeeId?: string;
  projectId?: string;
  workItemId?: string;
  createdAt: string;
}

export interface CompanySettings {
  companyName: string;
  representativeName: string;
  maxConcurrentTurns: number;
  activeView: "office" | "projects" | "sales" | "approvals" | "operations";
}

export interface CompanyState {
  schemaVersion: 1;
  settings: CompanySettings;
  employees: Employee[];
  projects: Project[];
  opportunities: Opportunity[];
  conversations: Conversation[];
  messages: Message[];
  workItems: WorkItem[];
  approvals: Approval[];
  memories: MemoryRecord[];
  activities: ActivityEvent[];
}

export interface CodexModel {
  id: string;
  displayName: string;
  isDefault?: boolean;
  defaultReasoningEffort?: string;
  supportedReasoningEfforts?: Array<{ reasoningEffort: string; description?: string }>;
}

export interface RuntimeStatus {
  codexAvailable: boolean;
  codexMode: "app-server" | "unavailable" | "starting";
  codexDetail: string;
  activeTurns: number;
  queuedItems: number;
  writableProjects: string[];
}

export interface BootstrapPayload {
  state: CompanyState;
  runtime: RuntimeStatus;
  models: CodexModel[];
}

export interface ServerEvent {
  type: string;
  payload: unknown;
  timestamp: string;
}
