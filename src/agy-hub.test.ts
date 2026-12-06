import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DEFAULT_CONFIG } from './config.js';
import { renderHud } from './render/index.js';
import { computeSubscription, isValidExpiryDate } from './subscription.js';
import { parseTranscript } from './transcript.js';
import type { RenderContext } from './types.js';

const SAMPLE_CONFIG = {
  ...DEFAULT_CONFIG,
  subscription: { ...DEFAULT_CONFIG.subscription, expiresAt: '2027-01-04' },
};

function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[0-9;]*m/g, '');
}

describe('computeSubscription', () => {
  test('renders Pro 剩29天(01-04) on 2026-12-06 for 2027-01-04 expiry', () => {
    const now = new Date(2026, 11, 6, 10, 7, 33); // 2026-12-06 local
    const info = computeSubscription(
      { plan_tier: 'Google AI Pro' },
      SAMPLE_CONFIG,
      now,
    );
    expect(info).not.toBeNull();
    expect(info?.text).toBe('Pro 剩29天(01-04)');
    expect(info?.daysLeft).toBe(29);
    expect(info?.level).toBe('ok');
  });

  test('marks warn when <= 7 days and critical when <= 3 days', () => {
    const warnNow = new Date(2026, 11, 29, 12, 0, 0); // 6 days left
    expect(computeSubscription({}, SAMPLE_CONFIG, warnNow)?.level).toBe('warn');

    const critNow = new Date(2027, 0, 2, 12, 0, 0); // 2 days left
    expect(computeSubscription({}, SAMPLE_CONFIG, critNow)?.level).toBe('critical');
  });
});

describe('subscription validation', () => {
  test('does not invent an expiry for a fresh installation', () => {
    expect(computeSubscription({}, DEFAULT_CONFIG)).toBeNull();
    expect(computeSubscription({ subscription: { remaining_days: 5 } }, DEFAULT_CONFIG)?.daysLeft).toBe(5);
  });

  test('validates leap years and rejects impossible or malformed dates', () => {
    expect(isValidExpiryDate('2028-02-29')).toBe(true);
    for (const value of ['2027-02-29', '2027-04-31', '2027-00-10', '2027-13-10', '2027-01-00', '2027-01-04junk', '2027-1-4']) {
      expect(isValidExpiryDate(value)).toBe(false);
      expect(computeSubscription({ subscription: { expires_at: value } }, DEFAULT_CONFIG)).toBeNull();
    }
    expect(computeSubscription({ subscription: { expires_at: '2027-01-04T12:00:00Z' } }, DEFAULT_CONFIG)?.dateLabel).toBe('01-04');
  });

  test('reports expiry today and in the past', () => {
    expect(computeSubscription({}, SAMPLE_CONFIG, new Date(2027, 0, 4))?.text).toBe('Pro 今日到期(01-04)');
    expect(computeSubscription({}, SAMPLE_CONFIG, new Date(2027, 0, 5))?.text).toBe('Pro 已过期1天(01-04)');
  });

  test('invalid CLI options fail without changing the configuration', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-hub-cli-'));
    const configPath = path.join(dir, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify(DEFAULT_CONFIG));
    const original = fs.readFileSync(configPath, 'utf8');
    try {
      for (const args of [['--expires', '2027-02-29'], ['--path-levels', '1.5']]) {
        const result = spawnSync(process.execPath, ['run', path.join(import.meta.dir, 'index.ts'), 'config', ...args], {
          env: { ...process.env, AGY_HUB_CONFIG: configPath }, encoding: 'utf8',
        });
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Invalid');
        expect(fs.readFileSync(configPath, 'utf8')).toBe(original);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('parseTranscript', () => {
  test('clears running tools when a newer planner response completes', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-hub-transcript-'));
    const file = path.join(dir, 'transcript.jsonl');
    const running = { type: 'PLANNER_RESPONSE', status: 'RUNNING', tool_calls: [{ name: 'edit_file' }] };
    try {
      fs.writeFileSync(file, JSON.stringify(running) + '\n');
      expect(parseTranscript(file, 'tool_use').runningTools).toHaveLength(1);
      expect(parseTranscript(file, 'idle').runningTools).toEqual([]);
      fs.appendFileSync(file, JSON.stringify({ ...running, status: 'DONE' }) + '\n');
      const data = parseTranscript(file, 'working');
      expect(data.runningTools).toEqual([]);
      expect(data.completedToolCounts.Edit).toBe(1);
      fs.appendFileSync(file, JSON.stringify({ ...running, tool_calls: [] }) + '\n');
      expect(parseTranscript(file, 'working').runningTools).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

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
      cwd: '/tmp/agy-hub',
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
      config: SAMPLE_CONFIG,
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
      subscription: computeSubscription(stdin, SAMPLE_CONFIG, now),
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
