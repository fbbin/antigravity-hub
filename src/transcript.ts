import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { ActiveTool, AgyStdin, TodoItem, TranscriptData } from './types.js';

interface RawToolCall {
  name?: string;
  args?: Record<string, unknown>;
}

interface RawTranscriptLine {
  step_index?: number;
  source?: string;
  type?: string;
  status?: string;
  created_at?: string;
  input_tokens?: number;
  cache_read_tokens?: number;
  output_tokens?: number;
  tool_calls?: RawToolCall[];
}

function unquoteJsonString(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    (trimmed.startsWith('{') && trimmed.endsWith('}'))
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // fall through
    }
  }
  return trimmed;
}

function extractToolTarget(toolName: string, args?: Record<string, unknown>): string | undefined {
  if (!args) return undefined;
  const pathVal = unquoteJsonString(args.Path ?? args.path ?? args.AbsolutePath ?? args.TargetFile ?? args.SearchPath);
  if (pathVal) {
    return path.basename(pathVal);
  }
  const cmdVal = unquoteJsonString(args.CommandLine ?? args.command);
  if (cmdVal) {
    const first = cmdVal.split(/\s+/)[0] || cmdVal;
    return first.length > 24 ? first.slice(0, 23) + '…' : first;
  }
  const queryVal = unquoteJsonString(args.query ?? args.Query);
  if (queryVal) {
    return queryVal.length > 24 ? queryVal.slice(0, 23) + '…' : queryVal;
  }
  const roleVal = unquoteJsonString(args.Role ?? args.TypeName);
  if (roleVal && toolName === 'invoke_subagent') {
    return roleVal;
  }
  return undefined;
}

function parseStepsArg(args?: Record<string, unknown>): TodoItem[] | null {
  if (!args || args.steps === undefined) return null;
  let stepsVal = args.steps;
  if (typeof stepsVal === 'string') {
    try {
      stepsVal = JSON.parse(stepsVal);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(stepsVal)) return null;

  const items: TodoItem[] = [];
  for (const raw of stepsVal) {
    if (raw && typeof raw === 'object' && 'title' in raw && 'status' in raw) {
      const obj = raw as { title?: unknown; status?: unknown };
      if (typeof obj.title === 'string' && typeof obj.status === 'string') {
        items.push({ title: obj.title, status: obj.status });
      }
    }
  }
  return items.length > 0 ? items : null;
}

const TOOL_LABELS: Record<string, string> = {
  read_file: 'Read',
  write_file: 'Write',
  edit_file: 'Edit',
  run_command: 'Bash',
  search_web: 'WebSearch',
  grep_search: 'Grep',
  find_by_name: 'Glob',
  invoke_subagent: 'Agent',
  run_workflow: 'Workflow',
  ask_question: 'Ask',
};

export function formatToolName(rawName: string): string {
  return TOOL_LABELS[rawName] || rawName;
}

export function resolveTranscriptPath(stdin: AgyStdin): string | undefined {
  const candidates: string[] = [];

  if (stdin.transcript_path) {
    candidates.push(stdin.transcript_path);
    // In case transcript_path points to conversation dir instead of logs/transcript.jsonl
    candidates.push(path.join(stdin.transcript_path, '.system_generated', 'logs', 'transcript.jsonl'));
    candidates.push(path.join(path.dirname(stdin.transcript_path), '.system_generated', 'logs', 'transcript.jsonl'));
  }

  const convId = stdin.conversation_id || stdin.session_id;
  if (convId) {
    const brainDir = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain', convId);
    candidates.push(path.join(brainDir, '.system_generated', 'logs', 'transcript.jsonl'));
    candidates.push(path.join(brainDir, 'transcript.jsonl'));
  }

  for (const candidate of candidates) {
    try {
      if (candidate && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      // continue
    }
  }
  return stdin.transcript_path;
}

export function parseTranscript(transcriptPath?: string, agentState?: string): TranscriptData {
  const empty: TranscriptData = {
    runningTools: [],
    completedToolCounts: {},
    todos: [],
  };

  if (!transcriptPath) return empty;

  try {
    if (!fs.existsSync(transcriptPath)) return empty;
    const stat = fs.statSync(transcriptPath);
    if (stat.size === 0) return empty;

    let sessionStart: Date | undefined;
    let content: string;

    const MAX_TAIL_BYTES = 2 * 1024 * 1024; // 2MB tail cap for speed
    if (stat.size > MAX_TAIL_BYTES) {
      const fd = fs.openSync(transcriptPath, 'r');
      try {
        // Read first 4KB for session start timestamp
        const headBuf = Buffer.alloc(4096);
        const headRead = fs.readSync(fd, headBuf, 0, headBuf.length, 0);
        const firstLine = headBuf.subarray(0, headRead).toString('utf8').split('\n')[0];
        if (firstLine) {
          try {
            const parsed = JSON.parse(firstLine) as RawTranscriptLine;
            if (parsed.created_at) sessionStart = new Date(parsed.created_at);
          } catch {
            // ignore
          }
        }
        // Read tail
        const tailBuf = Buffer.alloc(MAX_TAIL_BYTES);
        const tailRead = fs.readSync(fd, tailBuf, 0, tailBuf.length, stat.size - MAX_TAIL_BYTES);
        const tailStr = tailBuf.subarray(0, tailRead).toString('utf8');
        const firstNewline = tailStr.indexOf('\n');
        content = firstNewline >= 0 ? tailStr.slice(firstNewline + 1) : tailStr;
      } finally {
        fs.closeSync(fd);
      }
    } else {
      content = fs.readFileSync(transcriptPath, 'utf8');
    }

    const lines = content.split('\n');
    const completedToolCounts: Record<string, number> = {};
    let runningTools: ActiveTool[] = [];
    let todos: TodoItem[] = [];
    let lastInputTokens: number | undefined;
    let lastCacheReadTokens: number | undefined;
    let lastOutputTokens: number | undefined;

    let lastPlannerToolCalls: RawToolCall[] = [];
    let lastLineWasPlanner = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      let entry: RawTranscriptLine;
      try {
        entry = JSON.parse(trimmed) as RawTranscriptLine;
      } catch {
        continue;
      }

      if (!sessionStart && entry.created_at) {
        const d = new Date(entry.created_at);
        if (!Number.isNaN(d.getTime())) sessionStart = d;
      }

      if (typeof entry.input_tokens === 'number') {
        lastInputTokens = entry.input_tokens;
        lastCacheReadTokens = entry.cache_read_tokens ?? 0;
        lastOutputTokens = entry.output_tokens ?? 0;
      }

      if (entry.type === 'PLANNER_RESPONSE' && Array.isArray(entry.tool_calls)) {
        lastPlannerToolCalls = entry.tool_calls;
        lastLineWasPlanner = true;

        const isRunning = entry.status !== 'DONE';
        runningTools = [];

        for (const tc of entry.tool_calls) {
          const name = tc.name || '';
          if (!name) continue;

          if (name === 'update_steps') {
            const parsedSteps = parseStepsArg(tc.args);
            if (parsedSteps) todos = parsedSteps;
            continue;
          }

          const label = formatToolName(name);
          if (isRunning) {
            runningTools.push({
              name: label,
              target: extractToolTarget(name, tc.args),
              status: 'running',
            });
          } else {
            completedToolCounts[label] = (completedToolCounts[label] ?? 0) + 1;
          }
        }
      } else {
        lastLineWasPlanner = false;
      }
    }

    // If agent_state explicitly says tool_use and last transcript line was a planner call,
    // surface those tools as running for live feedback
    if (
      runningTools.length === 0 &&
      agentState === 'tool_use' &&
      lastLineWasPlanner &&
      lastPlannerToolCalls.length > 0
    ) {
      for (const tc of lastPlannerToolCalls) {
        if (!tc.name || tc.name === 'update_steps') continue;
        runningTools.push({
          name: formatToolName(tc.name),
          target: extractToolTarget(tc.name, tc.args),
          status: 'running',
        });
      }
    }

    if (agentState && !['tool_use', 'working'].includes(agentState)) {
      runningTools = [];
    }

    return {
      sessionStart,
      runningTools,
      completedToolCounts,
      todos,
      lastInputTokens,
      lastCacheReadTokens,
      lastOutputTokens,
    };
  } catch {
    return empty;
  }
}
