import * as path from 'node:path';
import type { AgyHubConfig } from '../types.js';
import { c, colorByPercentUsed } from './colors.js';

export function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    const val = tokens / 1_000_000;
    return val % 1 === 0 ? `${val.toFixed(0)}M` : `${val.toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    return `${Math.round(tokens / 1_000)}K`;
  }
  return String(tokens);
}

export function formatDuration(ms: number): string {
  if (ms < 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const totalMin = Math.floor(totalSec / 60);
  if (totalMin < 60) return `${totalMin}m`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatResetCountdown(seconds?: number, resetTime?: string, now: Date = new Date()): string {
  let secs = seconds;
  if (secs === undefined && resetTime) {
    const target = new Date(resetTime).getTime();
    if (!Number.isNaN(target)) {
      secs = Math.max(0, Math.floor((target - now.getTime()) / 1000));
    }
  }
  if (secs === undefined || !Number.isFinite(secs)) return '';
  if (secs <= 0) return 'now';

  const days = Math.floor(secs / 86400);
  const hours = Math.floor((secs % 86400) / 3600);
  const mins = Math.floor((secs % 3600) / 60);

  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  return `${Math.max(1, mins)}m`;
}

export function formatProjectPath(cwd: string, levels: number): string {
  const normalized = path.resolve(cwd);
  const parts = normalized.split(path.sep).filter(Boolean);
  if (parts.length === 0) return normalized;
  return parts.slice(-levels).join('/');
}

export function renderProgressBar(
  percent: number,
  width: number,
  style: AgyHubConfig['barStyle'],
): string {
  const { filled, empty } = progressBarParts(percent, width, style);
  return colorByPercentUsed(percent)(filled) + c.gray(empty);
}

/** Unstyled segments for renderers that supply their own colors (such as Codex UI trees). */
export function progressBarParts(
  percent: number,
  width: number,
  style: AgyHubConfig['barStyle'],
): { filled: string; empty: string } {
  const clamped = Math.max(0, Math.min(100, percent));
  const filledCount = Math.round((clamped / 100) * width);
  const emptyCount = Math.max(0, width - filledCount);

  const chars =
    style === 'dots'
      ? { filled: '●', empty: '○' }
      : style === 'thin'
        ? { filled: '━', empty: '─' }
        : { filled: '█', empty: '░' };

  return { filled: chars.filled.repeat(filledCount), empty: chars.empty.repeat(emptyCount) };
}

export function formatQuotaBucketName(key: string): string {
  const lower = key.toLowerCase();
  if (lower.includes('weekly') || lower.includes('week')) return 'Weekly';
  if (lower.includes('5h') || lower.includes('5-hour') || lower.includes('rolling')) return '5h';
  if (lower.includes('daily') || lower.includes('day')) return 'Daily';
  // Shorten long model bucket keys like "gemini-3-pro" -> "Pro"
  if (lower.includes('pro')) return 'Pro';
  if (lower.includes('flash')) return 'Flash';
  return key.length > 12 ? key.slice(0, 12) : key;
}
