import * as path from 'node:path';
import { getGitStatus } from '../git.js';
import { formatProjectPath, formatResetCountdown, formatTokens, progressBarParts } from '../render/format.js';
import type { AgyHubConfig, GitStatus } from '../types.js';

// Basic nodes supported by Codex CLI 0.174.0's statusline UI contract.
type Color = 'primary' | 'green' | 'yellow' | 'red' | 'status-model' | 'status-path' | 'status-branch' | 'status-state' | 'status-metadata';
export type UiNode = string | {
  type: 'text' | 'row' | 'col';
  props?: { color?: Color; weight?: 'bold'; gap?: number; wrap?: 'wrap' };
  children: UiNode[];
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function label(value: unknown): string {
  // Do not allow thread titles, model labels or branch names to inject terminal controls.
  return typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim() : '';
}

function text(value: string, color: Color = 'primary'): UiNode {
  return { type: 'text', props: { color }, children: [value] };
}

function row(children: UiNode[]): UiNode {
  return { type: 'row', props: { gap: 1, wrap: 'wrap' }, children };
}

function separated(items: UiNode[]): UiNode[] {
  return items.flatMap((item, index) => index === 0 ? [item] : [text('│', 'status-metadata'), item]);
}

function percentColor(percent: number): Color {
  return percent >= 80 ? 'red' : percent >= 60 ? 'yellow' : 'green';
}

function meter(name: string, percent: number, config: AgyHubConfig, suffix = ''): UiNode {
  // Config files are user editable; normalize numeric values before string repetition.
  const width = Number.isFinite(config.barWidth) ? Math.max(4, Math.min(24, Math.round(config.barWidth))) : 10;
  const { filled, empty } = progressBarParts(percent, width, config.barStyle);
  return {
    type: 'text',
    children: [
      `${name} `,
      text(filled, percentColor(percent)),
      text(empty, 'status-metadata'),
      text(` ${Math.round(percent)}%`, percentColor(percent)),
      ...(suffix ? [text(` ${suffix}`, 'status-metadata')] : []),
    ],
  };
}

interface Quota {
  name: string;
  used: number;
  reset?: number;
}

function quotas(account: Record<string, unknown>): Quota[] {
  const selected = new Map<string, Quota>();
  const limits = Array.isArray(account.rate_limits) ? account.rate_limits : [];
  for (const raw of limits) {
    const limit = record(raw);
    for (const key of ['primary_limit', 'secondary_limit']) {
      const window = record(limit[key]);
      const used = finite(window.used_percent);
      if (used === undefined || used < 0) continue;
      const minutes = finite(window.window_minutes);
      const name = minutes === 300 ? '5h' : minutes === 10_080 ? 'Weekly'
        : minutes && minutes > 0 ? `${minutes}m` : label(limit.limit_name) || 'Usage';
      const previous = selected.get(name);
      if (!previous || used > previous.used) {
        selected.set(name, { name, used, reset: finite(window.resets_at) });
      }
    }
  }
  const priority = (name: string) => name === '5h' ? 0 : name === 'Weekly' ? 1 : 2;
  return [...selected.values()].sort((a, b) => priority(a.name) - priority(b.name)).slice(0, 2);
}

export function renderCodexStatusline(
  snapshot: unknown,
  config: AgyHubConfig,
  now: Date = new Date(),
  collectGit: (cwd: string) => GitStatus | null = getGitStatus,
): UiNode | null {
  const state = record(snapshot);
  if (!state.thread || typeof state.thread !== 'object' || Array.isArray(state.thread)) return null;
  const thread = record(state.thread);
  const model = record(thread.model);
  const primary: UiNode[] = [];
  const metrics: UiNode[] = [];

  if (config.display.showModel) {
    let name = label(model.display_name) || label(model.id) || 'Codex';
    const effort = config.display.showEffort ? label(model.reasoning_level) : '';
    if (effort) name += ` (${effort})`;
    primary.push(text(`[${name}]`, 'status-model'));
  }

  const cwd = record(thread.workspace).cwd;
  if (typeof cwd === 'string' && path.isAbsolute(cwd)) {
    primary.push(text(label(formatProjectPath(cwd, Math.round(config.pathLevels))), 'status-path'));
    const git = config.gitStatus.enabled ? collectGit(cwd) : null;
    if (git) {
      let branch = label(git.branch);
      if (config.gitStatus.showDirty && git.isDirty) branch += '*';
      if (config.gitStatus.showAheadBehind) {
        if (git.ahead > 0) branch += ` ↑${git.ahead}`;
        if (git.behind > 0) branch += ` ↓${git.behind}`;
      }
      if (config.gitStatus.showFileStats && git.isDirty) {
        branch += ` +${git.staged} ~${git.modified} ?${git.untracked}`;
      }
      primary.push(text(`git:(${branch})`, 'status-branch'));
    }
  }
  const title = label(thread.name);
  if (title && config.lineLayout === 'expanded') {
    primary.push(text(title.length > 40 ? title.slice(0, 39) + '…' : title, 'status-metadata'));
  }

  if (config.display.showContextBar) {
    const context = record(record(thread.usage).context);
    const size = finite(context.context_window_size);
    const used = finite(context.used_tokens);
    const percent = finite(context.used_percentage)
      ?? (used !== undefined && size !== undefined && size > 0 ? used / size * 100 : undefined);
    if (percent !== undefined && percent >= 0) {
      const suffix = config.lineLayout === 'expanded' && config.display.showContextTokens
        && used !== undefined && used >= 0 && size !== undefined && size > 0
        ? `(${formatTokens(used)}/${formatTokens(size)})` : '';
      metrics.push(meter('Context', Math.min(100, percent), config, suffix));
    }
  }

  if (config.display.showQuota) {
    for (const quota of quotas(record(state.account))) {
      const reset = quota.reset === undefined ? ''
        : formatResetCountdown(Math.max(0, quota.reset - now.getTime() / 1000));
      metrics.push(meter(quota.name, quota.used, config,
        config.lineLayout === 'expanded' && reset && reset !== 'now' ? `(resets in ${reset})` : ''));
    }
  }
  if (config.display.showAgentState) {
    const agentState = label(record(thread.agent).state);
    if (agentState) metrics.push(text(agentState, 'status-state'));
  }

  // A Codex subscription is independent of the agy subscription config. Never fabricate it.
  if (config.lineLayout === 'compact') {
    return primary.length || metrics.length ? row(separated([...primary, ...metrics])) : null;
  }
  const rows = [primary, metrics].filter(items => items.length > 0).map(items => row(separated(items)));
  return rows.length ? { type: 'col', props: { gap: 0 }, children: rows } : null;
}
