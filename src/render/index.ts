import type { RenderContext } from '../types.js';
import { c } from './colors.js';
import {
  renderCountsLine,
  renderPrimaryLines,
  renderSubagentsLine,
  renderTodosLine,
  renderToolsLine,
} from './lines.js';

export function renderHud(ctx: RenderContext): string {
  const lines: string[] = [];

  lines.push(...renderPrimaryLines(ctx));

  // Dedicated config counts & environment line (like claude-hud's Line 3)
  if (ctx.config.lineLayout === 'expanded') {
    const countsLine = renderCountsLine(ctx);
    if (countsLine) lines.push(countsLine);
  }

  const activityLines: string[] = [];
  const toolsLine = renderToolsLine(ctx);
  if (toolsLine) activityLines.push(toolsLine);

  const subagentsLine = renderSubagentsLine(ctx);
  if (subagentsLine) activityLines.push(subagentsLine);

  const todosLine = renderTodosLine(ctx);
  if (todosLine) activityLines.push(todosLine);

  if (activityLines.length > 0) {
    if (ctx.config.showSeparators) {
      lines.push(c.gray('─'.repeat(40)));
    }
    lines.push(...activityLines);
  }

  return lines.join('\n');
}
