import type { AgyStdin, TranscriptData } from './types.js';

export async function readStdin(timeoutMs = 200): Promise<AgyStdin | null> {
  if (process.stdin.isTTY) {
    return null;
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let settled = false;

    const finish = (val: AgyStdin | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      process.stdin.removeAllListeners();
      resolve(val);
    };

    const timer = setTimeout(() => {
      try {
        process.stdin.pause();
      } catch {
        // ignore
      }
      if (chunks.length > 0) {
        try {
          finish(JSON.parse(Buffer.concat(chunks).toString('utf8')) as AgyStdin);
          return;
        } catch {
          // fall through
        }
      }
      finish(null);
    }, timeoutMs);

    process.stdin.on('data', (chunk: Buffer | string) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    });

    process.stdin.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        finish(null);
        return;
      }
      try {
        finish(JSON.parse(raw) as AgyStdin);
      } catch {
        finish(null);
      }
    });

    process.stdin.on('error', () => finish(null));
    process.stdin.resume();
  });
}

export function getWorkingDir(stdin: AgyStdin): string {
  return stdin.workspace?.current_dir || stdin.cwd || stdin.workspace?.project_dir || process.cwd();
}

export function getModelDisplay(stdin: AgyStdin, showEffort: boolean): string | null {
  const model = stdin.model;
  if (!model) return null;

  const rawName = (model.display_name || model.id || '').trim();
  if (!rawName) return null;

  // Avoid duplicating effort if display_name already contains "(Medium)" etc.
  const effort = model.effort?.trim();
  if (showEffort && effort) {
    const hasEffort = new RegExp(`\\(${effort}\\)|\\b${effort}\\b`, 'i').test(rawName);
    if (!hasEffort) {
      const cap = effort.charAt(0).toUpperCase() + effort.slice(1).toLowerCase();
      return `${rawName} (${cap})`;
    }
  }
  return rawName;
}

export interface ContextMetrics {
  usedPercent: number;
  usedTokens: number;
  maxTokens: number;
  cacheReadTokens: number;
}

export function getContextMetrics(
  stdin: AgyStdin,
  transcript: TranscriptData,
): ContextMetrics | null {
  const cw = stdin.context_window;
  const maxTokens = cw?.context_window_size ?? 1_000_000;

  if (cw) {
    const currentInput = cw.current_usage?.input_tokens ?? 0;
    const currentCacheCreate = cw.current_usage?.cache_creation_input_tokens ?? 0;
    const currentCacheRead = cw.current_usage?.cache_read_input_tokens ?? 0;
    const currentTotal = currentInput + currentCacheCreate + currentCacheRead;

    let usedPercent: number;
    if (typeof cw.used_percentage === 'number' && Number.isFinite(cw.used_percentage)) {
      usedPercent = cw.used_percentage;
    } else if (typeof cw.remaining_percentage === 'number' && Number.isFinite(cw.remaining_percentage)) {
      usedPercent = Math.max(0, 100 - cw.remaining_percentage);
    } else if (currentTotal > 0 && maxTokens > 0) {
      usedPercent = (currentTotal / maxTokens) * 100;
    } else if (typeof cw.total_input_tokens === 'number' && maxTokens > 0) {
      usedPercent = (cw.total_input_tokens / maxTokens) * 100;
    } else {
      return null;
    }

    const usedTokens =
      currentTotal > 0
        ? currentTotal
        : Math.round((usedPercent / 100) * maxTokens);

    return {
      usedPercent: Math.max(0, Math.min(100, usedPercent)),
      usedTokens,
      maxTokens,
      cacheReadTokens: currentCacheRead,
    };
  }

  // Fallback to transcript tokens if context_window isn't provided
  if (typeof transcript.lastInputTokens === 'number' && transcript.lastInputTokens > 0) {
    const usedTokens = transcript.lastInputTokens + (transcript.lastCacheReadTokens ?? 0);
    const usedPercent = Math.min(100, (usedTokens / maxTokens) * 100);
    return {
      usedPercent,
      usedTokens,
      maxTokens,
      cacheReadTokens: transcript.lastCacheReadTokens ?? 0,
    };
  }

  return null;
}
