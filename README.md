# antigravity-hub

> A real-time, zero-dependency statusline HUD for **Antigravity CLI (`agy`)**, inspired by [`jarrodwatts/claude-hud`](https://github.com/jarrodwatts/claude-hud).

项目仓库名为 **antigravity-hub**；命令名仍为 `agy-hub`，配置目录仍为 `~/.agy-hub`。

直接固定在 `agy` 输入框下方的实时状态仪表盘：一眼看清当前模型、**订阅到期倒计时（如 `Pro 剩29天(01-04)`）**、Git 状态、上下文进度条、5h / Weekly 配额进度条、配置计数、实时工具活动、子代理与任务步骤进度。

- **零运行时依赖**：构建为单个 JavaScript 文件，运行时只需 Node.js
- **纯本地运行**：读取 `agy` 的 `statusLine` stdin、本地会话记录、配置与 Git 状态，无外部网络请求
- **双布局切换**：支持 `expanded`（多行完整 HUD）与 `compact`（紧凑模式）

---

## Preview

以下模型名、日期与数值均为演示数据；实际显示取决于 `agy` 提供的字段与本地配置。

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
| **Line 2** | 上下文进度条 + Quota 配额条 + Agent 状态 | 动态变色进度条（`<60%` 绿 / `60-79%` 黄 / `>=80%` 红）；分别从 5h / Weekly 额度池中选取已用比例最高的一项，展示已用比例与重置倒计时；显示 `idle / working / running tool / awaiting approval` |
| **Line 3** | 配置计数 & 环境徽标 | 自动统计项目与全局的 `GEMINI.md` / `skills` / `MCPs` / `hooks`，以及沙箱 `🛡 sandbox`、产物数、排队消息数 |
| **Line 4** | 工具实时活动 *(按需显示)* | 自动定位并解析 `transcript.jsonl`，运行中工具带 `◐` 与目标文件名，已完成工具按类型聚合计数（`✓ Read ×6`） |
| **Line 5** | 子代理 & 步骤进度 *(按需显示)* | 追踪运行中/已完成的 Subagents 与 `update_steps` 任务清单进度（`▸ Step (2/4)`） |

---

## 安装与启用

### 1. 准备环境

- Node.js **20 或更新版本**：运行 HUD 所需。
- Bun：构建与测试所需；本项目验证使用 Bun 1.4.4。
- Git：克隆项目与展示 Git 状态所需。
- 已安装并能运行的 Antigravity CLI（`agy`），且支持 `/statusline` 自定义命令。
- 以下安装命令面向 macOS / Linux；其他系统尚未验证。终端需支持 ANSI 颜色与 Unicode 字符。

先确认命令可用：

```bash
node --version
bun --version
git --version
agy --help
```

若缺少运行环境，先按 [Node.js 官方说明](https://nodejs.org/en/download) 与 [Bun 官方说明](https://bun.sh/docs/installation) 安装。

### 2. 克隆、构建并预览

使用 HTTPS 克隆公开仓库，无需配置 GitHub SSH 密钥：

```bash
git clone https://github.com/fbbin/antigravity-hub.git
cd antigravity-hub
bun run build
node ./dist/index.js --preview
```

本项目没有第三方依赖，无需先执行 `bun install`。`dist/` 不提交到 Git，克隆后需要先构建。预览会输出展开与紧凑两种布局，使用演示会话数据和当前 HUD 配置，不需要启动 `agy`。

### 3. 生成配置并接入 agy

```bash
node ./dist/index.js init
```

这会创建或保存 `~/.agy-hub/config.json`，并打印包含**当前安装绝对路径**的接入命令。`init` 不会自动修改 `agy` 设置。复制其输出的 `/statusline ...` 整行，在 **agy 会话输入框**执行，例如：

```text
/statusline /absolute/path/antigravity-hub/dist/index.js
```

请使用 `init` 输出的真实路径，不要照抄示例中的 `/absolute/path`。保持项目目录存在；移动目录后需要重新设置命令。

也可以把下面的 `statusLine` 对象合并到 `~/.gemini/antigravity-cli/settings.json`，保留文件中的其他设置：

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"/absolute/path/antigravity-hub/dist/index.js\"",
    "enabled": true,
    "padding": 0,
    "stack_with_default": false
  }
}
```

上面的 `command` 显式调用 Node.js，并给脚本路径加引号，适合安装路径包含空格的情况。将示例路径替换为实际绝对路径。想保留默认状态栏，可把 `stack_with_default` 设为 `true`。

### 4. 按需设置订阅到期日

```bash
# 示例日期，请替换成你的真实到期日
node ./dist/index.js config --expires 2027-01-04 --tier Pro
```

默认不预设到期日，也不会联网查询订阅。到期日优先使用 `agy` 传入的 `subscription.expires_at`，否则读取本地 `subscription.expiresAt`；两者都没有时，可使用 `agy` 传入的 `remaining_days`，否则隐藏倒计时。剩余天数按本地日历计算，到期当天显示“今日到期”。

### 5. 验证实际显示

在 `agy` 发起一次对话，检查模型、上下文等内容是否出现。没有配额、子代理或会话记录等数据时，对应模块会自动隐藏；预览中的全部模块不一定都会出现在真实会话中。

---

## CLI & Configuration

### 常用命令

所有命令均在克隆后的项目目录中执行：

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

以下为默认配置。`config` 修改后，下次状态栏刷新读取新配置。无效 JSON 或无法读取的配置文件会回退到默认值。

也可通过环境变量 `AGY_HUB_CONFIG` 指定自定义配置文件路径；`init`、`config` 与状态栏进程必须使用相同的环境变量。例如：

```bash
AGY_HUB_CONFIG=/absolute/path/hud.json node ./dist/index.js config
```

```json
{
  "lineLayout": "expanded",
  "showSeparators": false,
  "pathLevels": 1,
  "subscription": {
    "enabled": true,
    "tier": "Pro",
    "expiresAt": ""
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

## 故障排查

| 现象 | 检查方法 |
| :--- | :--- |
| 找不到 `dist/index.js` | 在项目目录执行 `bun run build`；构建依赖 Bun，运行依赖 Node.js。 |
| 状态栏没有出现 | 先运行 `node ./dist/index.js --preview`，再检查 `statusLine.enabled` 与命令绝对路径；在 `agy` 中尝试 `/statusline on`。 |
| 预览正常，真实会话不显示 | 检查 `agy` 的运行环境能否找到 `node`；必要时在 `statusLine.command` 使用 Node.js 的绝对路径。路径含空格时使用上面的带引号配置。 |
| 订阅日期不正确 | 用 `config` 查看生效路径与到期日；设置真实日期。已有配置不会因更新代码而重置。关闭该模块可用 `config --toggle subscription`。 |
| 不显示 `git:(...)` | 确认当前工作目录是 Git 仓库、Git 已安装且 `gitStatus.enabled` 为 `true`；Git 查询超时或失败时会隐藏。 |
| 不显示工具、任务或时长 | 需要 `agy` 提供 `transcript_path` 或会话 ID，并且对应本地 `transcript.jsonl` 可读。 |
| 不显示额度或上下文 | 依赖 `agy` 传入相关字段；HUD 不会自行请求服务端获取额度。 |
| 工具计数少于完整会话 | 为限制读取开销，大于 2 MiB 的 transcript 只解析尾部记录，计数和步骤可能只反映近期活动。 |

状态栏模式遇到未处理错误会静默退出以避免干扰 `agy`；排查时先使用 `--preview`，该模式会报告错误。

---

## 更新与停用

```bash
# 在项目目录更新源码，再重新构建
git pull --ff-only
bun run build
```

保持安装路径不变时，下次状态栏刷新会使用新产物。修改源码后也需要重新构建。

停用时，在 `agy` 中执行 `/statusline off`，或将设置中的 `statusLine.enabled` 改为 `false`。个人配置保存在 `~/.agy-hub/config.json`；停用不会自动删除配置。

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
