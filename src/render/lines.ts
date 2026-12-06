import type { AgyQuotaBucket, RenderContext } from '../types.js';
import { getContextMetrics, getModelDisplay, getWorkingDir } from '../stdin.js';
import { c, colorByPercentUsed } from './colors.js';
import {
  formatDuration,
  formatProjectPath,
  formatResetCountdown,
  formatTokens,
  renderProgressBar,
} from './format.js';

const SEP = c.gray(' │ ');

function renderSubscriptionSegment(ctx: RenderContext): string | null {
  const sub = ctx.subscription;
  if (!sub) return null;
  if (sub.level === 'critical') return c.boldRed(sub.text);
  if (sub.level === 'warn') return c.boldYellow(sub.text);
  return c.brightYellow(sub.text);
}

function renderTitleSegment(ctx: RenderContext): string | null {
  const raw = ctx.stdin.title?.trim();
  if (!raw) return null;
  const maxLen = 28;
  const text = raw.length > maxLen ? raw.slice(0, maxLen - 1) + '…' : raw;
  return c.white(text);
}

function renderGitSegment(ctx: RenderContext): string | null {
  const { git, config } = ctx;
  if (!git || !config.gitStatus.enabled) return null;

  let text = `${c.magenta('git:(')}${c.brightMagenta(git.branch)}`;
  if (config.gitStatus.showDirty && git.isDirty) {
    text += c.brightYellow('*');
  }
  if (config.gitStatus.showAheadBehind) {
    if (git.ahead > 0) text += c.brightGreen(` ↑${git.ahead}`);
    if (git.behind > 0) text += c.brightRed(` ↓${git.behind}`);
  }
  if (config.gitStatus.showFileStats && git.isDirty) {
    const stats: string[] = [];
    if (git.staged > 0) stats.push(c.green(`+${git.staged}`));
    if (git.modified > 0) stats.push(c.yellow(`~${git.modified}`));
    if (git.untracked > 0) stats.push(c.gray(`?${git.untracked}`));
    if (stats.length > 0) text += ` ${stats.join(' ')}`;
  }
  text += c.magenta(')');
  return text;
}

function renderContextSegment(ctx: RenderContext, compact: boolean): string | null {
  if (!ctx.config.display.showContextBar) return null;
  const metrics = getContextMetrics(ctx.stdin, ctx.transcript);
  if (!metrics) return null;

  const bar = renderProgressBar(metrics.usedPercent, ctx.config.barWidth, ctx.config.barStyle);
  const pctStr = colorByPercentUsed(metrics.usedPercent)(`${Math.round(metrics.usedPercent)}%`);

  if (compact || !ctx.config.display.showContextTokens) {
    return `${c.dim('Context')} ${bar} ${pctStr}`;
  }

  const tokensStr = c.gray(`(${formatTokens(metrics.usedTokens)}/${formatTokens(metrics.maxTokens)})`);
  return `${c.dim('Context')} ${bar} ${pctStr} ${tokensStr}`;
}

interface QuotaEntry {
  windowType: '5h' | 'weekly' | 'other';
  key: string;
  usedPercent: number;
  resetText: string;
  hasActiveWindow: boolean;
}

function selectQuotaEntries(quota: Record<string, AgyQuotaBucket>, now: Date): QuotaEntry[] {
  const all: QuotaEntry[] = [];

  for (const [key, bucket] of Object.entries(quota)) {
    if (!bucket || bucket.disabled) continue;
    if (typeof bucket.remaining_fraction !== 'number' || !Number.isFinite(bucket.remaining_fraction)) {
      continue;
    }

    const lower = key.toLowerCase();
    const windowType: QuotaEntry['windowType'] =
      lower.includes('weekly') || lower.includes('week') || lower.includes('7d')
        ? 'weekly'
        : lower.includes('5h') || lower.includes('5-hour') || lower.includes('rolling') || lower.includes('hour')
          ? '5h'
          : 'other';

    const usedPercent = Math.max(0, Math.min(100, (1 - bucket.remaining_fraction) * 100));
    const resetText = formatResetCountdown(bucket.reset_in_seconds, bucket.reset_time, now);
    const hasActiveWindow = usedPercent > 0 || (resetText !== '' && resetText !== 'now');

    all.push({ windowType, key, usedPercent, resetText, hasActiveWindow });
  }

  // Pick the most active (highest usedPercent, or non-zero reset) bucket for 5h and weekly
  const pickBest = (entries: QuotaEntry[]): QuotaEntry | undefined => {
    if (entries.length === 0) return undefined;
    return entries.sort((a, b) => {
      if (b.usedPercent !== a.usedPercent) return b.usedPercent - a.usedPercent;
      if (a.hasActiveWindow !== b.hasActiveWindow) return a.hasActiveWindow ? -1 : 1;
      return 0;
    })[0];
  };

  const selected: QuotaEntry[] = [];
  const best5h = pickBest(all.filter((e) => e.windowType === '5h'));
  const bestWeekly = pickBest(all.filter((e) => e.windowType === 'weekly'));
  if (best5h) selected.push(best5h);
  if (bestWeekly) selected.push(bestWeekly);

  if (selected.length === 0) {
    const others = all.filter((e) => e.windowType === 'other').slice(0, 2);
    selected.push(...others);
  }

  return selected;
}

function renderUsageSegments(ctx: RenderContext, compact: boolean): string[] {
  if (!ctx.config.display.showQuota) return [];
  const quota = ctx.stdin.quota;
  if (!quota || typeof quota !== 'object') return [];

  const entries = selectQuotaEntries(quota, ctx.now);
  if (entries.length === 0) return [];

  return entries.map((entry, idx) => {
    const bar = renderProgressBar(entry.usedPercent, ctx.config.barWidth, ctx.config.barStyle);
    const pctStr = colorByPercentUsed(entry.usedPercent)(`${Math.round(entry.usedPercent)}%`);
    const prefix = idx === 0 ? `${c.dim('Usage')} ` : '';

    if (compact) {
      return `${prefix}${bar} ${pctStr}`;
    }

    const resetSuffix =
      entry.resetText && entry.resetText !== 'now'
        ? ` ${c.gray(`(resets in ${entry.resetText})`)}`
        : '';
    return `${prefix}${bar} ${pctStr}${resetSuffix}`;
  });
}

function renderAgentStateSegment(ctx: RenderContext): string | null {
  if (!ctx.config.display.showAgentState) return null;

  if (ctx.stdin.dialog_showing) {
    return c.boldYellow('⚠ awaiting approval');
  }

  const state = ctx.stdin.agent_state?.toLowerCase();
  if (!state) return null;

  switch (state) {
    case 'idle':
      return c.green('● idle');
    case 'working':
      return c.brightCyan('◐ working');
    case 'tool_use':
      return c.brightYellow('⚙ running tool');
    case 'reviewing':
      return c.brightMagenta('◎ reviewing');
    case 'initializing':
    case 'authenticating':
      return c.gray(`◌ ${state}`);
    case 'error':
      return c.boldRed('✖ error');
    default:
      return c.gray(`● ${state}`);
  }
}

function renderDurationSegment(ctx: RenderContext): string | null {
  if (!ctx.config.display.showDuration || !ctx.transcript.sessionStart) return null;
  const elapsed = ctx.now.getTime() - ctx.transcript.sessionStart.getTime();
  if (elapsed < 0) return null;
  return c.gray(`⏱ ${formatDuration(elapsed)}`);
}

export function renderPrimaryLines(ctx: RenderContext): string[] {
  const { config, stdin } = ctx;
  const modelName = config.display.showModel ? getModelDisplay(stdin, config.display.showEffort) : null;
  const subSeg = renderSubscriptionSegment(ctx);
  const project = formatProjectPath(getWorkingDir(stdin), config.pathLevels);
  const gitSeg = renderGitSegment(ctx);
  const titleSeg = renderTitleSegment(ctx);
  const durationSeg = renderDurationSegment(ctx);
  const contextSeg = renderContextSegment(ctx, config.lineLayout === 'compact');
  const usageSegs = renderUsageSegments(ctx, config.lineLayout === 'compact');
  const stateSeg = renderAgentStateSegment(ctx);

  // Model + Pro badge combined like claude-hud's `[Fable 5.2 | Team]`
  let identityBadge: string | null = null;
  if (modelName && subSeg) {
    identityBadge = `${c.boldCyan('[')}${c.boldCyan(modelName)} ${c.gray('│')} ${subSeg}${c.boldCyan(']')}`;
  } else if (modelName) {
    identityBadge = c.boldCyan(`[${modelName}]`);
  } else if (subSeg) {
    identityBadge = subSeg;
  }

  const projectSeg = gitSeg ? `${c.brightYellow(project)} ${gitSeg}` : c.brightYellow(project);

  if (config.lineLayout === 'compact') {
    const segs: string[] = [];
    if (identityBadge) segs.push(identityBadge);
    segs.push(projectSeg);
    if (contextSeg) segs.push(contextSeg);
    segs.push(...usageSegs);
    if (stateSeg) segs.push(stateSeg);
    if (durationSeg) segs.push(durationSeg);
    return [segs.join(SEP)];
  }

  // Expanded layout (claude-hud style)
  // Line 1: [Model │ Pro 剩29天(01-04)] │ project git:(branch*) │ Title │ ⏱ 14m
  const line1: string[] = [];
  if (identityBadge) line1.push(identityBadge);
  line1.push(projectSeg);
  if (titleSeg) line1.push(titleSeg);
  if (durationSeg) line1.push(durationSeg);

  // Line 2: Context ██░░ 8% (82K/1.0M) │ Usage █████░░ 54% (resets in 2h 18m) │ ██░░ 15% (resets in 6d 21h) │ ● idle
  const line2: string[] = [];
  if (contextSeg) line2.push(contextSeg);
  line2.push(...usageSegs);
  if (stateSeg) line2.push(stateSeg);

  const out: string[] = [];
  if (line1.length > 0) out.push(line1.join(SEP));
  if (line2.length > 0) out.push(line2.join(SEP));
  return out;
}

export function renderCountsLine(ctx: RenderContext): string | null {
  const { config, counts, stdin } = ctx;
  const parts: string[] = [];

  if (config.display.showConfigCounts) {
    if (counts.rules > 0) parts.push(c.gray(`${counts.rules} GEMINI.md`));
    if (counts.skills > 0) parts.push(c.gray(`${counts.skills} ${counts.skills === 1 ? 'skill' : 'skills'}`));
    if (counts.mcps > 0) parts.push(c.gray(`${counts.mcps} MCP${counts.mcps === 1 ? '' : 's'}`));
    if (counts.hooks > 0) parts.push(c.gray(`${counts.hooks} ${counts.hooks === 1 ? 'hook' : 'hooks'}`));
  }

  if (config.display.showSandbox && stdin.sandbox?.enabled) {
    parts.push(c.cyan('🛡 sandbox'));
  }
  if (config.display.showArtifacts && (stdin.artifact_count ?? 0) > 0) {
    parts.push(c.gray(`📄 ${stdin.artifact_count} ${stdin.artifact_count === 1 ? 'artifact' : 'artifacts'}`));
  }
  if (config.display.showQueuedTasks && (stdin.task_count ?? 0) > 0) {
    parts.push(c.yellow(`📥 ${stdin.task_count} queued`));
  }

  if (parts.length === 0) return null;
  return parts.join(SEP);
}

export function renderToolsLine(ctx: RenderContext): string | null {
  if (!ctx.config.display.showTools) return null;
  const { runningTools, completedToolCounts } = ctx.transcript;

  const parts: string[] = [];

  for (const tool of runningTools.slice(0, 3)) {
    const target = tool.target ? c.gray(`: ${tool.target}`) : '';
    parts.push(`${c.brightYellow('◐')} ${c.yellow(tool.name)}${target}`);
  }

  const completedEntries = Object.entries(completedToolCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  for (const [name, count] of completedEntries) {
    parts.push(`${c.green('✓')} ${c.white(name)} ${c.gray(`×${count}`)}`);
  }

  if (parts.length === 0) return null;
  return parts.join(SEP);
}

export function renderSubagentsLine(ctx: RenderContext): string | null {
  if (!ctx.config.display.showSubagents) return null;
  const subagents = ctx.stdin.subagents;
  if (!Array.isArray(subagents) || subagents.length === 0) return null;

  const parts: string[] = [];
  const running = subagents.filter((s) => s.status === 'running');
  const completed = subagents.filter((s) => s.status !== 'running');

  for (const agent of running.slice(0, 3)) {
    const label = agent.role || agent.name || 'subagent';
    parts.push(`${c.brightCyan('◐')} ${c.cyan(label)} ${c.gray('(running)')}`);
  }

  if (completed.length > 0) {
    parts.push(`${c.green('✓')} ${c.gray(`${completed.length} subagent${completed.length === 1 ? '' : 's'} done`)}`);
  }

  if (parts.length === 0) return null;
  return parts.join(SEP);
}

export function renderTodosLine(ctx: RenderContext): string | null {
  if (!ctx.config.display.showTodos) return null;
  const todos = ctx.transcript.todos;
  if (!todos || todos.length === 0) return null;

  const total = todos.length;
  const done = todos.filter((t) => t.status === 'done' || t.status === 'skipped').length;
  const active = todos.find((t) => t.status === 'in_progress');

  if (done === total) {
    return `${c.brightGreen('✓')} ${c.green('All steps complete')} ${c.gray(`(${done}/${total})`)}`;
  }

  if (active) {
    return `${c.brightCyan('▸')} ${c.white(active.title)} ${c.gray(`(${done}/${total})`)}`;
  }

  const next = todos.find((t) => t.status === 'pending');
  if (next) {
    return `${c.gray('○')} ${c.white(next.title)} ${c.gray(`(${done}/${total})`)}`;
  }

  return null;
}
