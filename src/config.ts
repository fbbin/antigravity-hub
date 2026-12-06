import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { AgyHubConfig } from './types.js';

export const DEFAULT_CONFIG: AgyHubConfig = {
  lineLayout: 'expanded',
  showSeparators: false,
  pathLevels: 1,
  subscription: {
    enabled: true,
    tier: 'Pro',
    expiresAt: '2027-01-04',
  },
  gitStatus: {
    enabled: true,
    showDirty: true,
    showAheadBehind: true,
    showFileStats: false,
  },
  display: {
    showModel: true,
    showEffort: true,
    showContextBar: true,
    showContextTokens: true,
    showQuota: true,
    showAgentState: true,
    showTools: true,
    showSubagents: true,
    showTodos: true,
    showConfigCounts: true,
    showDuration: true,
    showSandbox: true,
    showArtifacts: true,
    showQueuedTasks: true,
  },
  barStyle: 'blocks',
  barWidth: 10,
};

export function getConfigPath(): string {
  if (process.env.AGY_HUB_CONFIG) {
    return path.resolve(process.env.AGY_HUB_CONFIG);
  }
  return path.join(os.homedir(), '.agy-hub', 'config.json');
}

function mergeConfig(raw: Partial<AgyHubConfig>): AgyHubConfig {
  return {
    lineLayout: raw.lineLayout === 'compact' ? 'compact' : DEFAULT_CONFIG.lineLayout,
    showSeparators: raw.showSeparators ?? DEFAULT_CONFIG.showSeparators,
    pathLevels: typeof raw.pathLevels === 'number' && raw.pathLevels >= 1
      ? Math.min(raw.pathLevels, 4)
      : DEFAULT_CONFIG.pathLevels,
    subscription: {
      ...DEFAULT_CONFIG.subscription,
      ...(raw.subscription ?? {}),
    },
    gitStatus: {
      ...DEFAULT_CONFIG.gitStatus,
      ...(raw.gitStatus ?? {}),
    },
    display: {
      ...DEFAULT_CONFIG.display,
      ...(raw.display ?? {}),
    },
    barStyle: raw.barStyle === 'dots' || raw.barStyle === 'thin' ? raw.barStyle : DEFAULT_CONFIG.barStyle,
    barWidth: typeof raw.barWidth === 'number' && raw.barWidth >= 4 && raw.barWidth <= 24
      ? raw.barWidth
      : DEFAULT_CONFIG.barWidth,
  };
}

export function loadConfig(): AgyHubConfig {
  const configPath = getConfigPath();
  try {
    if (!fs.existsSync(configPath)) {
      return mergeConfig({});
    }
    const content = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(content) as Partial<AgyHubConfig>;
    return mergeConfig(parsed);
  } catch {
    return mergeConfig({});
  }
}

export function saveConfig(config: AgyHubConfig): string {
  const configPath = getConfigPath();
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
  return configPath;
}
