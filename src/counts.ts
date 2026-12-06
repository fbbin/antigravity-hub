import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { ConfigCounts } from './types.js';

function existsFile(p: string): boolean {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function countFilesInDir(dir: string, ext?: string): number {
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    let count = 0;
    for (const e of entries) {
      if (e.isFile() && (!ext || e.name.endsWith(ext))) {
        count++;
      }
    }
    return count;
  } catch {
    return 0;
  }
}

function collectSkillsInDir(dir: string, seen: Set<string>): void {
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      if (
        (e.isDirectory() || e.isSymbolicLink()) &&
        existsFile(path.join(dir, e.name, 'SKILL.md'))
      ) {
        seen.add(e.name);
      }
    }
  } catch {
    // ignore missing or unreadable dirs
  }
}

function collectMcpsInFile(filePath: string, seen: Set<string>): void {
  try {
    if (!existsFile(filePath)) return;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
      mcpServers?: Record<string, unknown>;
    };
    if (parsed.mcpServers && typeof parsed.mcpServers === 'object') {
      for (const key of Object.keys(parsed.mcpServers)) {
        seen.add(key);
      }
    }
  } catch {
    // ignore
  }
}

function countHooksInFile(filePath: string): number {
  try {
    if (!existsFile(filePath)) return 0;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
    const hooksObj = (parsed.hooks ?? parsed) as Record<string, unknown>;
    if (!hooksObj || typeof hooksObj !== 'object') return 0;

    let count = 0;
    for (const val of Object.values(hooksObj)) {
      if (Array.isArray(val)) {
        count += val.length;
      }
    }
    return count;
  } catch {
    return 0;
  }
}

export function getConfigCounts(cwd: string): ConfigCounts {
  let rules = 0;
  let hooks = 0;
  const skillNames = new Set<string>();
  const mcpNames = new Set<string>();
  const home = os.homedir();

  // Workspace-level rules, skills, MCPs, hooks
  if (existsFile(path.join(cwd, 'GEMINI.md'))) rules++;
  if (existsFile(path.join(cwd, 'AGENTS.md'))) rules++;
  if (existsFile(path.join(cwd, 'CLAUDE.md'))) rules++;

  for (const agentDir of ['.agents', '.agent']) {
    const base = path.join(cwd, agentDir);
    rules += countFilesInDir(path.join(base, 'rules'), '.md');
    collectSkillsInDir(path.join(base, 'skills'), skillNames);
    collectMcpsInFile(path.join(base, 'mcp_config.json'), mcpNames);
    hooks += countHooksInFile(path.join(base, 'hooks.json'));
  }

  collectMcpsInFile(path.join(cwd, '.mcp.json'), mcpNames);
  collectMcpsInFile(path.join(cwd, 'mcp_config.json'), mcpNames);
  hooks += countHooksInFile(path.join(cwd, 'hooks.json'));

  // Global Antigravity / Gemini / Agents directories
  const globalDirs = [
    path.join(home, '.gemini'),
    path.join(home, '.gemini', 'config'),
    path.join(home, '.gemini', 'antigravity-cli'),
    path.join(home, '.agents'),
  ];

  for (const dir of globalDirs) {
    if (existsFile(path.join(dir, 'GEMINI.md'))) rules++;
    if (existsFile(path.join(dir, 'AGENTS.md'))) rules++;
    rules += countFilesInDir(path.join(dir, 'rules'), '.md');
    collectSkillsInDir(path.join(dir, 'skills'), skillNames);
    collectMcpsInFile(path.join(dir, 'mcp_config.json'), mcpNames);
    hooks += countHooksInFile(path.join(dir, 'hooks.json'));
  }

  return {
    rules,
    skills: skillNames.size,
    mcps: mcpNames.size,
    hooks,
  };
}
