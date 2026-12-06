export interface AgyModel {
  id?: string;
  display_name?: string;
  effort?: string;
}

export interface AgyWorkspace {
  current_dir?: string;
  project_dir?: string;
}

export interface AgyCurrentUsage {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
}

export interface AgyContextWindow {
  total_input_tokens?: number;
  total_output_tokens?: number;
  context_window_size?: number;
  used_percentage?: number;
  remaining_percentage?: number;
  current_usage?: AgyCurrentUsage;
}

export interface AgyQuotaBucket {
  remaining_fraction?: number;
  remaining_amount?: number;
  reset_time?: string;
  reset_in_seconds?: number;
  disabled?: boolean;
}

export interface AgySubagent {
  name?: string;
  role?: string;
  status?: 'running' | 'completed' | string;
}

export interface AgyStdin {
  product?: string;
  version?: string;
  cwd?: string;
  session_id?: string;
  conversation_id?: string;
  title?: string;
  transcript_path?: string;
  model?: AgyModel | null;
  workspace?: AgyWorkspace;
  context_window?: AgyContextWindow;
  quota?: Record<string, AgyQuotaBucket>;
  agent_state?: string;
  sandbox?: { enabled?: boolean };
  subagents?: AgySubagent[];
  artifact_count?: number;
  plan_tier?: string;
  email?: string;
  task_count?: number;
  dialog_showing?: boolean;
  subscription?: {
    tier?: string;
    expires_at?: string;
    remaining_days?: number;
  };
}

export interface AgyHubConfig {
  lineLayout: 'expanded' | 'compact';
  showSeparators: boolean;
  pathLevels: number;
  subscription: {
    enabled: boolean;
    tier: string;
    expiresAt: string; // YYYY-MM-DD
  };
  gitStatus: {
    enabled: boolean;
    showDirty: boolean;
    showAheadBehind: boolean;
    showFileStats: boolean;
  };
  display: {
    showModel: boolean;
    showEffort: boolean;
    showContextBar: boolean;
    showContextTokens: boolean;
    showQuota: boolean;
    showAgentState: boolean;
    showTools: boolean;
    showSubagents: boolean;
    showTodos: boolean;
    showConfigCounts: boolean;
    showDuration: boolean;
    showSandbox: boolean;
    showArtifacts: boolean;
    showQueuedTasks: boolean;
  };
  barStyle: 'blocks' | 'dots' | 'thin';
  barWidth: number;
}

export interface GitStatus {
  branch: string;
  isDirty: boolean;
  ahead: number;
  behind: number;
  staged: number;
  modified: number;
  untracked: number;
}

export interface ActiveTool {
  name: string;
  target?: string;
  status: 'running' | 'completed';
}

export interface TodoItem {
  title: string;
  status: 'pending' | 'in_progress' | 'done' | 'skipped' | 'failed' | string;
}

export interface TranscriptData {
  sessionStart?: Date;
  runningTools: ActiveTool[];
  completedToolCounts: Record<string, number>;
  todos: TodoItem[];
  lastInputTokens?: number;
  lastCacheReadTokens?: number;
  lastOutputTokens?: number;
}

export interface ConfigCounts {
  rules: number;
  skills: number;
  mcps: number;
  hooks: number;
}

export interface SubscriptionInfo {
  tier: string;
  daysLeft: number;
  dateLabel: string; // MM-DD
  text: string;      // e.g. "Pro 剩29天(01-04)"
  level: 'ok' | 'warn' | 'critical';
}

export interface RenderContext {
  stdin: AgyStdin;
  config: AgyHubConfig;
  git: GitStatus | null;
  transcript: TranscriptData;
  counts: ConfigCounts;
  subscription: SubscriptionInfo | null;
  now: Date;
}
