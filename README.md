# antigravity-hub

> A real-time, zero-dependency statusline HUD for **Antigravity CLI (`agy`) and Codex CLI**, inspired by [`jarrodwatts/claude-hud`](https://github.com/jarrodwatts/claude-hud).

项目仓库名为 **antigravity-hub**；Antigravity 命令名为 `agy-hub`，Codex MCP 入口为 `codex-hub`，共用配置目录 `~/.agy-hub`。

固定在 CLI 输入框下方的实时状态仪表盘。以下完整功能适用于 `agy`，Codex 支持范围见下方说明：一眼看清当前模型、**订阅到期倒计时（如 `Pro 剩29天(01-04)`）**、Git 状态、上下文进度条、5h / Weekly 配额进度条、配置计数、实时工具活动、子代理与任务步骤进度。

- **零运行时依赖**：每个 CLI 入口独立打包为单个 JavaScript 文件，运行时只需 Node.js
- **纯本地运行**：读取 `agy` 的 stdin 与本地会话记录，或 Codex 提供的会话快照，并采集本地配置与 Git 状态；HUD 自身不发起外部网络请求
- **双布局切换**：支持 `expanded`（多行完整 HUD）与 `compact`（紧凑模式）

| 客户端 | 接入方式 | 支持内容 |
| :--- | :--- | :--- |
| Antigravity CLI | 外部 `statusLine` 命令 | 以下完整 HUD 功能 |
| Codex CLI | 实验性 MCP 状态栏提供器 | 模型、思考档位、目录、Git、上下文、额度、会话标题、运行状态 |

[安装 Antigravity HUD](#安装与启用) · [安装 Codex HUD](#codex-cli-安装与启用)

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

## Codex CLI 安装与启用

Codex 使用独立的 MCP 协议接入；不能直接把 agy 的 `statusLine.command` 配置复制过去。此功能按 **Codex CLI 0.174.0** 的[官方协议与示例](https://github.com/openai/codex/blob/rust-v0.174.0/codex-rs/skills/src/assets/samples/create-statusline/SKILL.md)实现，该版本的自定义状态栏功能仍为实验性。

### 1. 构建并注册 MCP 服务

需要 Node.js 20+、Bun、Git 和 Codex CLI；仅使用 Codex HUD 无需安装 `agy`。首次安装可以直接执行：

```bash
git clone https://github.com/fbbin/antigravity-hub.git
cd antigravity-hub
bun run build
codex mcp add antigravity-hub -- node "$PWD/dist/codex.js"
codex features enable tui_extensions_statusline
```

如果已经克隆项目，进入已有目录，从 `bun run build` 开始执行即可。

`$PWD` 会在注册时展开为当前项目的绝对路径，路径包含空格也可用。注册命令把服务写入 Codex 用户配置；需在实际运行 Codex app-server 的机器上执行。如果 Codex 找不到 `node`，用 `command -v node` 获取绝对路径，再用它替换注册命令中的 `node`。

### 2. 重启 Codex 并选择提供器

退出并重新启动 Codex，可以新建会话，也可以恢复当前项目的上一次会话：

```bash
# 在你的项目目录执行，恢复该目录最近的会话
codex resume --last

# 或手动选择当前目录的历史会话
codex resume
```

找不到目标会话时，用 `codex resume --all` 查看所有目录的会话。恢复会话也会加载新注册的 MCP 服务，无需为启用 HUD 放弃原有上下文。

进入会话后，在 Codex 输入框执行 `/statusline`：

1. 选择 **Choose a status line provider**。
2. 选择 **Antigravity Hub · Codex HUD**。

这是 Codex 内部的斜杠命令，不是在终端 shell 中执行。

也可以在已有 `~/.codex/config.toml` 的 `[tui]` 段中加入以下一行，下一次启动生效：

```toml
[tui]
status_line_provider = { server = "antigravity-hub", tool = "statusline" }
```

不要重复创建已有的 `[tui]` 段，也不要覆盖其他配置。

### 3. 显示内容与配置

展开模式示意（数据仅为演示）：

```text
[GPT-6.1-Sol (medium)] │ antigravity-hub │ git:(main* ↑1) │ Codex HUD development
Context ███░░░░░░░ 26% (260K/1M) │ 5h █████░░░░░ 54% (resets in 2h 18m) │ Weekly ██░░░░░░░░ 15% (resets in 6d 21h) │ working
```

Codex 提供当前显示会话的快照，包含模型、思考档位、目录、上下文、可用额度和运行状态；Git 数据在该会话的工作目录本地采集。切换会话后使用新会话的快照，不读取其他会话的最近日志。多额度池按窗口时长分组，展示每组已用比例最高的一项；`5h` 与 `Weekly` 优先，最多两项。显示的是**已用比例**。

沿用 `~/.agy-hub/config.json` 的布局、进度条、Git 以及模型/思考档位/上下文/额度/状态开关：

```bash
node ./dist/index.js config --layout compact
node ./dist/index.js config --bar dots
node ./dist/index.js config --toggle quota
```

这些配置在下次资源刷新时读取。原生 UI 树会随终端主题配色，窄窗口自动换行；实际可显示的行数由 Codex 的底部空间决定。没有提供上下文或额度时隐藏对应模块。Codex 首版不展示工具活动、子代理、配置计数、时长或订阅到期日，也不会沿用 agy 的订阅日期。`--preview` 目前仅预览 agy 布局。

默认两边共用配置，切换布局、进度条或相关显示开关会同时影响 Antigravity 与 Codex。如需分开设置，可给 Codex MCP 服务指定独立配置路径：

```bash
# 在本项目目录执行；将 /absolute/path 替换为实际绝对路径
codex mcp add antigravity-hub --env AGY_HUB_CONFIG=/absolute/path/codex-hud.json -- node "$PWD/dist/codex.js"

# 使用同一路径初始化和修改 Codex 专用配置
AGY_HUB_CONFIG=/absolute/path/codex-hud.json node ./dist/index.js config --layout expanded
```

修改 MCP 注册后重启 Codex。后续调整这个独立配置文件即可，不会改变默认的 `~/.agy-hub/config.json`。

### 4. 排查与恢复默认状态栏

- 提供器未出现：确认 `codex --version`，用 `codex features list` 检查 `tui_extensions_statusline` 已开启，并确认重启后 `codex mcp list` 中服务存在。可在 `/experimental` 中查看 **Custom status line**。
- 服务启动失败：检查 Node.js 与 `dist/codex.js` 的绝对路径。协议诊断写入 stderr，stdout 仅用于 MCP JSON-RPC；不要在启动命令前插入会打印文字的脚本。
- 运行中报错：关闭 `/statusline` 选择窗口后按 F2 查看告警；修复问题后重新选择提供器。
- 更新代码：执行 `bun run build` 后需要重启 Codex 的 MCP 服务（通常重启 Codex）。修改 JSON 配置无需重新构建。
- 恢复内置状态栏：在 `/statusline` 选择默认提供器，或将 `[tui]` 下的 `status_line_provider` 设置为 `"default"`。卸载本项目服务使用 `codex mcp remove antigravity-hub`。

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
├── codex/             # Codex MCP stdio 入口、协议、原生 UI 渲染与测试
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

保持安装路径不变时，agy 下次状态栏刷新会使用新产物；Codex 需要重启其 MCP 服务。修改源码后也需要重新构建。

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
