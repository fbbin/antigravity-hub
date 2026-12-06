#!/usr/bin/env node
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CONFIG, getConfigPath, loadConfig, saveConfig } from './config.js';
import { getConfigCounts } from './counts.js';
import { getGitStatus } from './git.js';
import { renderHud } from './render/index.js';
import { getWorkingDir, readStdin } from './stdin.js';
import { computeSubscription, isValidExpiryDate } from './subscription.js';
import { parseTranscript, resolveTranscriptPath } from './transcript.js';
import type { AgyHubConfig, AgyStdin, RenderContext } from './types.js';

function printHelp(): void {
  const selfPath = fileURLToPath(import.meta.url);
  console.log(`agy-hub - Real-time statusline HUD for Antigravity CLI (agy)

Usage:
  agy-hub                          Read agy statusLine JSON from stdin and render HUD
  agy-hub --preview                Preview HUD with sample session data
  agy-hub init                     Create ~/.agy-hub/config.json and show agy setup command
  agy-hub config [options]         View or update HUD configuration

Config Options:
  --layout <expanded|compact>      Switch between two-line expanded and single-line compact layout
  --expires <YYYY-MM-DD>           Set subscription expiry date (e.g. 2027-01-04)
  --tier <name>                    Set subscription tier label (e.g. Pro, Ultra)
  --bar <blocks|dots|thin>         Set context progress bar style
  --path-levels <1-4>              Number of directory levels to display
  --toggle <feature>               Toggle a display feature:
                                   tools, subagents, todos, quota, git, counts,
                                   duration, sandbox, separators, subscription
  --reset                          Reset configuration to defaults

Quick Enable inside agy:
  /statusline ${selfPath}
`);
}

function handleConfigCommand(args: string[]): void {
  let config: AgyHubConfig = loadConfig();

  if (args.length === 0) {
    console.log(`Config file: ${getConfigPath()}\n`);
    console.log(JSON.stringify(config, null, 2));
    return;
  }

  let modified = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const next = args[i + 1];

    if (arg === '--reset') {
      config = structuredClone(DEFAULT_CONFIG);
      modified = true;
    } else if (arg === '--layout' && (next === 'expanded' || next === 'compact')) {
      config.lineLayout = next;
      modified = true;
      i++;
    } else if (arg === '--expires' && next) {
      if (!isValidExpiryDate(next)) {
        console.error('Invalid expiry date: expected a real calendar date in YYYY-MM-DD format');
        process.exitCode = 1;
        return;
      }
      config.subscription.expiresAt = next;
      config.subscription.enabled = true;
      modified = true;
      i++;
    } else if (arg === '--tier' && next) {
      config.subscription.tier = next;
      modified = true;
      i++;
    } else if (arg === '--bar' && (next === 'blocks' || next === 'dots' || next === 'thin')) {
      config.barStyle = next;
      modified = true;
      i++;
    } else if (arg === '--path-levels' && next) {
      const n = Number(next);
      if (Number.isInteger(n) && n >= 1 && n <= 4) {
        config.pathLevels = n;
        modified = true;
      } else {
        console.error('Invalid path levels: expected an integer from 1 to 4');
        process.exitCode = 1;
        return;
      }
      i++;
    } else if (arg === '--toggle' && next) {
      switch (next) {
        case 'tools':
          config.display.showTools = !config.display.showTools;
          break;
        case 'subagents':
          config.display.showSubagents = !config.display.showSubagents;
          break;
        case 'todos':
          config.display.showTodos = !config.display.showTodos;
          break;
        case 'quota':
          config.display.showQuota = !config.display.showQuota;
          break;
        case 'git':
          config.gitStatus.enabled = !config.gitStatus.enabled;
          break;
        case 'counts':
          config.display.showConfigCounts = !config.display.showConfigCounts;
          break;
        case 'duration':
          config.display.showDuration = !config.display.showDuration;
          break;
        case 'sandbox':
          config.display.showSandbox = !config.display.showSandbox;
          break;
        case 'separators':
          config.showSeparators = !config.showSeparators;
          break;
        case 'subscription':
          config.subscription.enabled = !config.subscription.enabled;
          break;
        default:
          console.error(`Unknown toggle target: ${next}`);
          process.exitCode = 1;
          return;
      }
      modified = true;
      i++;
    } else {
      console.error(`Unknown or incomplete option: ${arg}`);
      process.exitCode = 1;
      return;
    }
  }

  if (modified) {
    const savedPath = saveConfig(config);
    console.log(`Updated ${savedPath}`);
    console.log(JSON.stringify(config, null, 2));
  }
}

function handleInitCommand(): void {
  const config = loadConfig();
  const savedPath = saveConfig(config);
  const selfPath = fileURLToPath(import.meta.url);

  console.log(`✓ Saved config to: ${savedPath}`);
  console.log('\nEnable in Antigravity CLI (agy) by running this slash command inside agy:');
  console.log(`  /statusline ${selfPath}`);
  console.log('\nOr add to ~/.gemini/antigravity-cli/settings.json:');
  console.log(
    JSON.stringify(
      {
        statusLine: {
          type: 'command',
          command: selfPath,
          enabled: true,
          padding: 0,
          stack_with_default: false,
        },
      },
      null,
      2,
    ),
  );
}

function runPreview(): void {
  const config = loadConfig();
  const now = new Date();
  const sampleStdin: AgyStdin = {
    cwd: process.cwd(),
    title: 'agy-hub 开发',
    model: {
      id: 'gemini-4-neon-medium',
      display_name: 'Gemini 4 Neon (Medium)',
      effort: 'medium',
    },
    context_window: {
      context_window_size: 1_048_576,
      used_percentage: 26.0,
      remaining_percentage: 74.0,
      current_usage: {
        input_tokens: 210_000,
        cache_read_input_tokens: 62_000,
        output_tokens: 8_400,
      },
    },
    quota: {
      'pool-a-5h': { remaining_fraction: 1.0, reset_in_seconds: 0 },
      'pool-a-weekly': { remaining_fraction: 1.0, reset_in_seconds: 0 },
      'gemini-5h': {
        remaining_fraction: 0.46,
        reset_in_seconds: 8_280,
      },
      'gemini-weekly': {
        remaining_fraction: 0.85,
        reset_in_seconds: 594_000,
      },
    },
    agent_state: 'working',
    plan_tier: 'Pro',
    subscription: { expires_at: '2027-01-04' },
    sandbox: { enabled: true },
    artifact_count: 2,
    subagents: [
      { name: 'research', role: 'Codebase Researcher', status: 'running' },
      { name: 'tester', role: 'Test Runner', status: 'completed' },
    ],
  };

  const sampleCtx: RenderContext = {
    stdin: sampleStdin,
    config,
    git: getGitStatus(process.cwd()) ?? {
      branch: 'main',
      isDirty: true,
      ahead: 1,
      behind: 0,
      staged: 1,
      modified: 2,
      untracked: 0,
    },
    transcript: {
      sessionStart: new Date(now.getTime() - 14 * 60 * 1000),
      runningTools: [{ name: 'Edit', target: 'lines.ts', status: 'running' }],
      completedToolCounts: { Read: 6, Grep: 3, Bash: 2 },
      todos: [
        { title: 'Initialize agy-hub project structure', status: 'done' },
        { title: 'Implement data collectors and parsers', status: 'done' },
        { title: 'Implement modular HUD renderer', status: 'in_progress' },
        { title: 'Build, test, and verify live output', status: 'pending' },
      ],
    },
    counts: { rules: 2, skills: 12, mcps: 9, hooks: 4 },
    subscription: computeSubscription(sampleStdin, config, now),
    now,
  };

  console.log('=== Expanded Layout (Default) ===');
  console.log(renderHud({ ...sampleCtx, config: { ...config, lineLayout: 'expanded' } }));
  console.log('\n=== Compact Layout ===');
  console.log(renderHud({ ...sampleCtx, config: { ...config, lineLayout: 'compact' } }));
}

async function runStatusline(): Promise<void> {
  const stdin = (await readStdin()) ?? {};
  const config = loadConfig();
  const now = new Date();
  const cwd = getWorkingDir(stdin);

  const transcriptPath = resolveTranscriptPath(stdin);

  const ctx: RenderContext = {
    stdin,
    config,
    git: config.gitStatus.enabled ? getGitStatus(cwd) : null,
    transcript: parseTranscript(transcriptPath, stdin.agent_state),
    counts: config.display.showConfigCounts
      ? getConfigCounts(cwd)
      : { rules: 0, skills: 0, mcps: 0, hooks: 0 },
    subscription: computeSubscription(stdin, config, now),
    now,
  };

  const output = renderHud(ctx);
  if (output) {
    process.stdout.write(output + '\n');
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const cmd = args[0];

  if (cmd === '--help' || cmd === '-h' || cmd === 'help') {
    printHelp();
    return;
  }
  if (cmd === '--preview' || cmd === 'preview') {
    runPreview();
    return;
  }
  if (cmd === 'init') {
    handleInitCommand();
    return;
  }
  if (cmd === 'config') {
    handleConfigCommand(args.slice(1));
    return;
  }

  await runStatusline();
}

main().catch((err) => {
  const cmd = process.argv[2];
  if (cmd === 'init' || cmd === 'config' || cmd === '--preview' || cmd === 'preview') {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
});
