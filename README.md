# agy-hub

> A real-time, zero-dependency statusline HUD for **Antigravity CLI (`agy`)**, inspired by [`jarrodwatts/claude-hud`](https://github.com/jarrodwatts/claude-hud).

直接固定在 `agy` 输入框下方的实时状态仪表盘：一眼看清当前模型、**订阅到期倒计时（如 `Pro 剩29天(01-04)`）**、Git 状态、上下文进度条、5h / Weekly 配额进度条、配置计数、实时工具活动、子代理与任务步骤进度。

- **零运行时依赖**：单文件打包产物（~43KB），冷启动 < 30ms
- **纯本地运行**：仅读取 `agy` 原生 `statusLine` stdin 与本地 `transcript.jsonl`，无外部网络请求
- **双布局切换**：支持 `expanded`（多行完整 HUD）与 `compact`（紧凑模式）

---

## Preview

### Expanded Layout（默认）

```text
[Gemini 4 Neon (Medium) │ Pro 剩29天(01-04)] │ agy-hub git:(main* ↑1) │ agy-hub 开发 │ ⏱ 14m
Context ███░░░░░░░ 26% (272K/1.0M) │ Usage █████░░░░░ 54% (resets in 2h 18m) │ ██░░░░░░░░ 15% (resets in 6d 21h) │ ◐ working
2 GEMINI.md │ 12 skills │ 9 MCPs │ 4 hooks │ 🛡 sandbox │ 📄 2 artifacts
◐ Edit: lines.ts │ ✓ Read ×6 │ ✓ Grep ×3 │ ✓ Bash ×2
◐ Codebase Researcher (running) │ ✓ 1 subagent done
▸ Implement modular HUD renderer (2/4)
```

### Compact Layout

```text
[Gemini 4 Neon (Medium) │ Pro 剩29天(01-04)] │ agy-hub git:(main* ↑1) │ Context ███░░░░░░░ 26% │ Usage █████░░░░░ 54% │ ██░░░░░░░░ 15% │ ◐ working │ ⏱ 14m
◐ Edit: lines.ts │ ✓ Read ×6 │ ✓ Grep ×3 │ ✓ Bash ×2
◐ Codebase Researcher (running) │ ✓ 1 subagent done
▸ Implement modular HUD renderer (2/4)
```

---

## Features

| 行 | 内容 | 说明 |
| :--- | :--- | :--- |
| **Line 1** | 模型 + 订阅倒计时 + 项目/Git + 会话标题 + 时长 | `[Model │ Pro 剩29天(01-04)]`，自动计算本地日历剩余天数（≤7 天变黄，≤3 天变红）；Git 单次调用获取分支、脏状态 `*`、领先/落后 `↑ ↓` |
| **Line 2** | 上下文进度条 + Quota 配额条 + Agent 状态 | 动态变色进度条（`<60%` 绿 / `60-79%` 黄 / `>=80%` 红）；自动合并多额度池，展示活跃 5h / Weekly 已用比例与重置倒计时；显示 `idle / working / running tool / awaiting approval` |
| **Line 3** | 配置计数 & 环境徽标 | 自动统计项目与全局的 `GEMINI.md` / `skills` / `MCPs` / `hooks`，以及沙箱 `🛡 sandbox`、产物数、排队消息数 |
| **Line 4** | 工具实时活动 *(按需显示)* | 自动定位并解析 `transcript.jsonl`，运行中工具带 `◐` 与目标文件名，已完成工具按类型聚合计数（`✓ Read ×6`） |
| **Line 5** | 子代理 & 步骤进度 *(按需显示)* | 追踪运行中/已完成的 Subagents 与 `update_steps` 任务清单进度（`▸ Step (2/4)`） |

---

## Quick Start

### 1. 克隆并构建

要求：Node.js `>= 20` 与 [Bun](https://bun.sh/)（仅构建和测试需要）。

```bash
git clone git@github.com:fbbin/agy-hub.git
cd agy-hub
bun run build
```

构建完成后会生成可执行单文件 `./dist/index.js`。

### 2. 初始化配置

```bash
node ./dist/index.js init
```

会在 `~/.agy-hub/config.json` 创建默认配置，并输出启用指引。

### 3. 在 Antigravity CLI (`agy`) 中启用

**方式一：在 `agy` 输入框执行斜杠命令（推荐）**

```text
/statusline /path/to/agy-hub/dist/index.js
```

**方式二：写入全局配置 `~/.gemini/antigravity-cli/settings.json`**

```json
{
  "statusLine": {
    "type": "command",
    "command": "/path/to/agy-hub/dist/index.js",
    "enabled": true,
    "padding": 0,
    "stack_with_default": false
  }
}
```

> 提示：如果想同时保留 `agy` 默认状态栏，可将 `stack_with_default` 设为 `true`。

---

## CLI & Configuration

### 常用命令

```bash
# 预览展开/紧凑两种布局
node ./dist/index.js --preview

# 查看当前配置
node ./dist/index.js config

# 切换布局（expanded / compact）
node ./dist/index.js config --layout compact
node ./dist/index.js config --layout expanded

# 更新订阅等级与到期日期（自动计算剩余天数）
node ./dist/index.js config --expires 2027-01-04 --tier Pro

# 切换进度条样式（blocks / dots / thin）
node ./dist/index.js config --bar dots

# 设置显示目录层级（1-4）
node ./dist/index.js config --path-levels 2

# 单独开关模块
# 可选：tools, subagents, todos, quota, git, counts, duration, sandbox, separators, subscription
node ./dist/index.js config --toggle tools
node ./dist/index.js config --toggle separators

# 恢复默认配置
node ./dist/index.js config --reset
```

### 配置文件结构（`~/.agy-hub/config.json`）

也可通过环境变量 `AGY_HUB_CONFIG` 指定自定义配置文件路径。

```json
{
  "lineLayout": "expanded",
  "showSeparators": false,
  "pathLevels": 1,
  "subscription": {
    "enabled": true,
    "tier": "Pro",
    "expiresAt": "2027-01-04"
  },
  "gitStatus": {
    "enabled": true,
    "showDirty": true,
    "showAheadBehind": true,
    "showFileStats": false
  },
  "display": {
    "showModel": true,
    "showEffort": true,
    "showContextBar": true,
    "showContextTokens": true,
    "showQuota": true,
    "showAgentState": true,
    "showTools": true,
    "showSubagents": true,
    "showTodos": true,
    "showConfigCounts": true,
    "showDuration": true,
    "showSandbox": true,
    "showArtifacts": true,
    "showQueuedTasks": true
  },
  "barStyle": "blocks",
  "barWidth": 10
}
```

---

## Architecture

```text
src/
├── index.ts           # CLI 入口（stdin 状态栏模式 / preview / init / config）
├── types.ts           # agy statusLine JSON Schema 与配置类型定义
├── config.ts          # ~/.agy-hub/config.json 读取、合并与保存
├── stdin.ts           # 非阻塞 stdin JSON 读取、模型与上下文指标提取
├── subscription.ts    # Pro 订阅到期天数计算与分级告警
├── git.ts             # 单次 git status --porcelain=v2 --branch 采集
├── transcript.ts      # 自动定位并解析 transcript.jsonl（时长/工具/步骤）
├── counts.ts          # 规则/技能/MCP/Hooks 全局与工作区统计
├── render/
│   ├── index.ts       # 多行组合渲染入口
│   ├── lines.ts       # 各模块纯函数渲染器
│   ├── format.ts      # 进度条、Token、时长、倒计时格式化
│   └── colors.ts      # ANSI 颜色与阈值配色
└── agy-hub.test.ts    # 单元测试
```

---

## Troubleshooting

- **新开窗口没有生效**：检查 `~/.gemini/antigravity-cli/settings.json` 中 `statusLine.enabled` 是否为 `true`，或在 `agy` 中运行 `/statusline on`。
- **修改源码后如何生效**：运行 `bun run build` 覆盖 `dist/index.js` 即可，所有 `agy` 会话下次刷新自动生效。
- **不显示 `git:(...)`**：当前目录不是 Git 仓库时会自动隐藏；进入 Git 项目目录后自动显示。

---

## Development

```bash
# 构建单文件产物
bun run build

# 运行单元测试
bun test

# 本地预览输出
bun run preview
```

## License

[MIT](./LICENSE)
