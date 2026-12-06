import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DEFAULT_CONFIG } from './config.js';
import { renderHud } from './render/index.js';
import { computeSubscription } from './subscription.js';
import { parseTranscript } from './transcript.js';
import type { RenderContext } from './types.js';

function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[0-9;]*m/g, '');
}

describe('computeSubscription', () => {
  test('renders Pro 剩29天(01-04) on 2026-12-06 for 2027-01-04 expiry', () => {
    const now = new Date(2026, 11, 6, 10, 7, 33); // 2026-12-06 local
    const info = computeSubscription(
      { plan_tier: 'Google AI Pro' },
      DEFAULT_CONFIG,
      now,
    );
    expect(info).not.toBeNull();
    expect(info?.text).toBe('Pro 剩29天(01-04)');
    expect(info?.daysLeft).toBe(29);
    expect(info?.level).toBe('ok');
  });

  test('marks warn when <= 7 days and critical when <= 3 days', () => {
    const warnNow = new Date(2026, 11, 29, 12, 0, 0); // 6 days left
    expect(computeSubscription({}, DEFAULT_CONFIG, warnNow)?.level).toBe('warn');

    const critNow = new Date(2027, 0, 2, 12, 0, 0); // 2 days left
    expect(computeSubscription({}, DEFAULT_CONFIG, critNow)?.level).toBe('critical');
  });
});

describe('parseTranscript', () => {
  test('parses session start, tool counts, running tools, and update_steps todos', () => {
    const tmpFile = path.join(os.tmpdir(), `agy-hub-test-${Date.now()}.jsonl`);
    const lines = [
      JSON.stringify({
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        status: 'DONE',
        created_at: '2026-12-06T02:00:00Z',
      }),
      JSON.stringify({
        step_index: 1,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        status: 'DONE',
        created_at: '2026-12-06T02:01:00Z',
        input_tokens: 12000,
        cache_read_tokens: 4000,
        output_tokens: 500,
        tool_calls: [
          { name: 'read_file', args: { Path: '"/tmp/a.ts"' } },
          { name: 'read_file', args: { Path: '"/tmp/b.ts"' } },
          {
            name: 'update_steps',
            args: {
              steps: JSON.stringify([
                { title: 'Step A', status: 'done' },
                { title: 'Step B', status: 'in_progress' },
              ]),
            },
          },
        ],
      }),
      JSON.stringify({
        step_index: 2,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        status: 'RUNNING',
        created_at: '2026-12-06T02:02:00Z',
        tool_calls: [{ name: 'edit_file', args: { Path: '"/tmp/lines.ts"' } }],
      }),
    ];
    fs.writeFileSync(tmpFile, lines.join('\n') + '\n', 'utf8');

    try {
      const data = parseTranscript(tmpFile, 'tool_use');
      expect(data.sessionStart?.toISOString()).toBe('2026-12-06T02:00:00.000Z');
      expect(data.completedToolCounts['Read']).toBe(2);
      expect(data.runningTools).toEqual([
        { name: 'Edit', target: 'lines.ts', status: 'running' },
      ]);
      expect(data.todos).toEqual([
        { title: 'Step A', status: 'done' },
        { title: 'Step B', status: 'in_progress' },
      ]);
      expect(data.lastInputTokens).toBe(12000);
    } finally {
      fs.unlinkSync(tmpFile);
    }
  });
});

describe('renderHud', () => {
  test('renders expanded multi-line HUD with Pro 剩29天(01-04)', () => {
    const now = new Date(2026, 11, 6, 10, 7, 33);
    const stdin = {
      cwd: '/Users/fbbin/projects/agy-hub',
      title: 'agy-hub 开发',
      model: { display_name: 'Gemini 4 Neon (Medium)', effort: 'medium' },
      context_window: {
        context_window_size: 1_000_000,
        used_percentage: 42,
      },
      quota: {
        'idle-5h': { remaining_fraction: 1.0, reset_in_seconds: 0 },
        'active-5h': { remaining_fraction: 0.46, reset_in_seconds: 8280 },
        'gemini-weekly': { remaining_fraction: 0.85, reset_in_seconds: 594000 },
      },
      agent_state: 'working',
      plan_tier: 'Pro',
      subagents: [{ name: 'research', role: 'Codebase Researcher', status: 'running' }],
    };

    const ctx: RenderContext = {
      stdin,
      config: DEFAULT_CONFIG,
      git: { branch: 'main', isDirty: true, ahead: 1, behind: 0, staged: 0, modified: 1, untracked: 0 },
      transcript: {
        sessionStart: new Date(now.getTime() - 10 * 60 * 1000),
        runningTools: [{ name: 'Edit', target: 'index.ts', status: 'running' }],
        completedToolCounts: { Read: 3 },
        todos: [
          { title: 'Build HUD', status: 'done' },
          { title: 'Verify output', status: 'in_progress' },
        ],
      },
      counts: { rules: 2, skills: 12, mcps: 9, hooks: 4 },
      subscription: computeSubscription(stdin, DEFAULT_CONFIG, now),
      now,
    };

    const plain = stripAnsi(renderHud(ctx));
    expect(plain).toContain('[Gemini 4 Neon (Medium) │ Pro 剩29天(01-04)]');
    expect(plain).toContain('agy-hub git:(main* ↑1)');
    expect(plain).toContain('agy-hub 开发');
    expect(plain).toContain('42%');
    expect(plain).toContain('Usage');
    expect(plain).toContain('54% (resets in 2h 18m)');
    expect(plain).toContain('15% (resets in 6d 21h)');
    expect(plain).toContain('2 GEMINI.md │ 12 skills │ 9 MCPs │ 4 hooks');
    expect(plain).toContain('◐ Edit: index.ts');
    expect(plain).toContain('✓ Read ×3');
    expect(plain).toContain('Codebase Researcher (running)');
    expect(plain).toContain('▸ Verify output (1/2)');
  });
});
