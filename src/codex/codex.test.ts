import { describe, expect, test } from 'bun:test';
import { DEFAULT_CONFIG } from '../config.js';
import type { GitStatus } from '../types.js';
import { handleRpcLine, STATE_META_KEY, STATUSLINE_URI } from './protocol.js';
import { renderCodexStatusline, type UiNode } from './render.js';

function plain(node: UiNode | null): string {
  if (node === null) return '';
  if (typeof node === 'string') return node;
  return node.children.map(plain).join(node.type === 'text' ? '' : ' ');
}

const now = new Date('2026-12-06T04:00:00Z');
const state = {
  app: { cli_version: '0.174.0', display_mode: 'standard' },
  account: { rate_limits: [{
    limit_id: 'codex', limit_name: 'Codex',
    primary_limit: { used_percent: 54, window_minutes: 300, resets_at: now.getTime() / 1000 + 8280 },
    secondary_limit: { used_percent: 15, window_minutes: 10080, resets_at: now.getTime() / 1000 + 594000 },
  }] },
  thread: {
    id: 'thread-a', name: 'Codex HUD development',
    model: { display_name: 'GPT-6.1-Sol', reasoning_level: 'medium', provider: 'OpenAI' },
    workspace: { cwd: '/tmp/antigravity-hub' },
    usage: { context: { context_window_size: 1000000, used_tokens: 260000, used_percentage: 26 } },
    agent: { state: 'working' },
  },
};
const git: GitStatus = { branch: 'main', isDirty: true, ahead: 1, behind: 2, staged: 1, modified: 2, untracked: 0 };

function rpc(method: string, params?: unknown, id: string | number = 1) {
  return handleRpcLine(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) }));
}

describe('Codex native UI', () => {
  test('renders two rows with real snapshot metrics and local Git', () => {
    const tree = renderCodexStatusline(state, DEFAULT_CONFIG, now, cwd => {
      expect(cwd).toBe('/tmp/antigravity-hub');
      return git;
    });
    expect(typeof tree === 'object' && tree?.type).toBe('col');
    expect(typeof tree === 'object' && tree?.children).toHaveLength(2);
    const output = plain(tree);
    for (const value of ['GPT-6.1-Sol (medium)', 'git:(main* ↑1 ↓2)', 'Context', '26%', '(260K/1M)', '5h', '54%', '2h 18m', 'Weekly', '15%', '6d 21h', 'working']) {
      expect(output).toContain(value);
    }
    expect(JSON.stringify(tree)).not.toContain('\\u001b');
  });

  test('compact mode and visibility toggles are shared without adding an agy subscription', () => {
    const config = structuredClone(DEFAULT_CONFIG);
    config.lineLayout = 'compact';
    config.subscription.expiresAt = '2027-01-04';
    config.gitStatus.enabled = false;
    config.display.showEffort = false;
    config.display.showQuota = false;
    const tree = renderCodexStatusline(state, config, now, () => { throw new Error('Git is disabled'); });
    expect(typeof tree === 'object' && tree?.type).toBe('row');
    const output = plain(tree);
    expect(output).toContain('GPT-6.1-Sol');
    expect(output).not.toContain('medium');
    expect(output).not.toContain('5h');
    expect(output).not.toContain('2027');
    expect(output).not.toContain('git:');
  });

  test('does not fabricate missing limits or context and clears absent snapshots', () => {
    for (const missing of [undefined, null, {}, { thread: [] }]) {
      expect(renderCodexStatusline(missing, DEFAULT_CONFIG)).toBeNull();
    }
    const tree = renderCodexStatusline({ thread: { model: { display_name: 'Offline' } } }, DEFAULT_CONFIG);
    expect(plain(tree)).toBe('[Offline]');
  });

  test('updates displayed thread data without caching another workspace', () => {
    const dirs: string[] = [];
    const collect = (cwd: string) => { dirs.push(cwd); return null; };
    renderCodexStatusline(state, DEFAULT_CONFIG, now, collect);
    const next = { ...state, thread: { ...state.thread, name: 'Second thread', workspace: { cwd: '/tmp/second' } } };
    const output = plain(renderCodexStatusline(next, DEFAULT_CONFIG, now, collect));
    expect(dirs).toEqual(['/tmp/antigravity-hub', '/tmp/second']);
    expect(output).toContain('second');
    expect(output).not.toContain('Codex HUD development');
  });

  test('normalizes invalid metrics, editable widths and terminal controls', () => {
    const malformed = {
      account: { rate_limits: [null, { primary_limit: { used_percent: Infinity } }] },
      thread: { model: { display_name: '\x1b[31mModel\nname' }, usage: { context: { used_percentage: NaN } } },
    };
    const tree = renderCodexStatusline(malformed, DEFAULT_CONFIG);
    expect(plain(tree)).not.toContain('\x1b');
    expect(plain(tree)).not.toContain('NaN');
    expect(plain(tree)).not.toContain('Infinity');
    expect(() => renderCodexStatusline(state, { ...DEFAULT_CONFIG, barWidth: 4.5 }, now, () => null)).not.toThrow();
  });

  test('derives context percentage and selects the most used limit per window', () => {
    const snapshot = structuredClone(state);
    delete (snapshot.thread.usage.context as { used_percentage?: number }).used_percentage;
    snapshot.account.rate_limits.push({
      limit_id: 'other', limit_name: 'Other',
      primary_limit: { used_percent: 120, window_minutes: 300, resets_at: now.getTime() / 1000 },
      secondary_limit: { used_percent: 10, window_minutes: 10080, resets_at: now.getTime() / 1000 },
    });
    const output = plain(renderCodexStatusline(snapshot, DEFAULT_CONFIG, now, () => null));
    expect(output).toContain('26%');
    expect(output).toContain('120%');
    expect(output).toContain('15%');
    expect(output).not.toContain('54%');
  });
});

describe('Codex MCP protocol', () => {
  test('initializes, discovers a statusline entrypoint and lists its resource', () => {
    expect(rpc('initialize')?.result).toMatchObject({ capabilities: { tools: {}, resources: {} } });
    expect(rpc('tools/list')?.result).toMatchObject({ tools: [{
      name: 'statusline', _meta: { 'openai/ui': { entrypoints: [{ type: 'statusline', resourceUri: STATUSLINE_URI }] } },
    }] });
    expect(rpc('resources/list')?.result).toMatchObject({ resources: [{ uri: STATUSLINE_URI, mimeType: 'application/json' }] });
    expect(rpc('resources/templates/list')?.result).toEqual({ resourceTemplates: [] });
  });

  test('reads exactly one JSON UI resource and clears absent snapshots', () => {
    const result = rpc('resources/read', { uri: STATUSLINE_URI, _meta: { [STATE_META_KEY]: state } }, 'read-1');
    expect(result?.id).toBe('read-1');
    const contents = (result?.result as { contents: { uri: string; mimeType: string; text: string }[] }).contents;
    expect(contents).toHaveLength(1);
    expect(contents[0].uri).toBe(STATUSLINE_URI);
    expect(contents[0].mimeType).toBe('application/json');
    expect(JSON.parse(contents[0].text)).not.toBeNull();
    const absent = rpc('resources/read', { uri: STATUSLINE_URI })?.result as { contents: { text: string }[] };
    expect(absent.contents[0].text).toBe('null');
  });

  test('returns protocol errors without crashing on malformed requests', () => {
    expect(handleRpcLine('{')?.error).toMatchObject({ code: -32700 });
    expect(handleRpcLine('[]')?.error).toMatchObject({ code: -32600 });
    expect(rpc('unknown')?.error).toMatchObject({ code: -32601 });
    expect(rpc('resources/read', { uri: 'file:///etc/passwd' })?.error).toMatchObject({ code: -32602 });
    expect(rpc('tools/call', { name: 'unknown' })?.error).toMatchObject({ code: -32602 });
    expect(rpc('ping', [])?.error).toMatchObject({ code: -32602 });
    expect(handleRpcLine('{"jsonrpc":"2.0","method":"notifications/initialized"}')).toBeNull();
    expect(rpc('ping', {}, 0)).toEqual({ jsonrpc: '2.0', id: 0, result: {} });
  });
});
