import { execFileSync } from 'node:child_process';
import type { GitStatus } from './types.js';

export function getGitStatus(cwd: string): GitStatus | null {
  try {
    const output = execFileSync(
      'git',
      ['status', '--porcelain=v2', '--branch', '--untracked-files=normal'],
      {
        cwd,
        encoding: 'utf8',
        timeout: 400,
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    );

    let branch = '';
    let headOid = '';
    let ahead = 0;
    let behind = 0;
    let staged = 0;
    let modified = 0;
    let untracked = 0;

    for (const line of output.split('\n')) {
      if (!line) continue;

      if (line.startsWith('# branch.head ')) {
        branch = line.slice('# branch.head '.length).trim();
      } else if (line.startsWith('# branch.oid ')) {
        headOid = line.slice('# branch.oid '.length).trim();
      } else if (line.startsWith('# branch.ab ')) {
        const match = /\+(\d+)\s+-(\d+)/.exec(line);
        if (match) {
          ahead = Number(match[1]);
          behind = Number(match[2]);
        }
      } else if (line.startsWith('1 ') || line.startsWith('2 ')) {
        const xy = line.slice(2, 4);
        if (xy[0] && xy[0] !== '.') staged++;
        if (xy[1] && xy[1] !== '.') modified++;
      } else if (line.startsWith('u ')) {
        modified++;
      } else if (line.startsWith('? ')) {
        untracked++;
      }
    }

    if (!branch || branch === '(detached)') {
      branch = headOid && headOid !== '(initial)' ? headOid.slice(0, 7) : 'detached';
    }

    return {
      branch,
      isDirty: staged > 0 || modified > 0 || untracked > 0,
      ahead,
      behind,
      staged,
      modified,
      untracked,
    };
  } catch {
    return null;
  }
}
