# Codex MCP statusline

The user approved a native MCP footer for Codex CLI, initially showing model and reasoning level, project and Git status, context utilization, five-hour and weekly limits, and agent state.

## Contract

Target the official `rust-v0.174.0` statusline contract. Register a local stdio MCP server with one tool advertising an `openai/ui` statusline entrypoint. Codex reads its resource with the displayed thread's snapshot in `params._meta["com.openai/codex-statusline-state"]`. Respond with one JSON resource containing a native UI tree, not ANSI terminal output. Use basic text, row and column nodes and semantic theme colors.

Official references:

- https://github.com/openai/codex/blob/rust-v0.174.0/codex-rs/skills/src/assets/samples/create-statusline/SKILL.md
- https://github.com/openai/codex/blob/rust-v0.174.0/codex-rs/skills/src/assets/samples/create-statusline/references/statusline.d.ts

## Implementation

Add `src/codex/index.ts` as a separate build entry, with protocol handling and rendering in separate modules. Reuse the existing config, Git collection and formatting helpers. Preserve the existing agy entrypoint. Expanded layout uses two wrapping rows; compact uses one wrapping row. Respect the existing model, effort, Git, context and quota display toggles. Never interpret agy's subscription configuration as a Codex subscription.

Use only the snapshot's workspace to query Git; do not infer a thread from the most recent rollout. Missing context or account fields hide their modules. Non-finite or malformed metrics are ignored. Color bars by the existing 60%/80% thresholds; explicitly label quota windows. Avoid network calls and credentials. Do not expose ordinary assistant tools beyond a descriptive MCP entrypoint.

## Errors and validation

Keep stdout reserved for newline-delimited JSON-RPC, handle malformed requests with protocol errors, ignore notifications, and support multiple requests per process. Validate resource URIs and tool names. An absent snapshot clears the footer with a null tree. Test protocol discovery, resource reading, thread isolation, missing metrics, layout, quota selection and Git. Build both entrypoints and exercise the compiled provider over stdio. Verify registration and selection separately from visual verification inside a restarted Codex session.

## Installation

Document `codex mcp add`, `tui_extensions_statusline`, provider selection and rollback. The feature is experimental and was disabled in the user's local 0.174.0 installation at investigation time. No support for tools, subagents or subscription expiry is promised by this first version.
