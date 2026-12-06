---
name: agy-hub
description: Configure and preview the agy-hub statusline HUD for Antigravity CLI (agy), including layout (expanded/compact), subscription expiry countdown (e.g. Pro 剩29天(01-04)), progress bar style, and toggled modules.
---

# agy-hub Configuration Skill

Use this skill when the user asks to configure, preview, or update `agy-hub` (the `agy` statusline HUD).

## Commands

Run against `./dist/index.js` inside the `agy-hub` repository:

- Preview current HUD:
  ```bash
  node ./dist/index.js --preview
  ```
- Show current config (`~/.agy-hub/config.json`):
  ```bash
  node ./dist/index.js config
  ```
- Switch layout (`expanded` or `compact`):
  ```bash
  node ./dist/index.js config --layout compact
  ```
- Update subscription expiry date or tier:
  ```bash
  node ./dist/index.js config --expires YYYY-MM-DD --tier Pro
  ```
- Change progress bar style (`blocks`, `dots`, `thin`):
  ```bash
  node ./dist/index.js config --bar dots
  ```
- Toggle modules (`tools`, `subagents`, `todos`, `quota`, `git`, `counts`, `duration`, `sandbox`, `separators`, `subscription`):
  ```bash
  node ./dist/index.js config --toggle tools
  ```

After updating config, run `--preview` so the user can see the updated HUD immediately.
