# zozincompany

zozincompany is an unofficial local desktop app for running a small Codex-powered software team on your own machine.

It does not use an OpenAI API key by default and does not use the OpenAI Agents SDK. It uses the local Codex login configured on the user's computer, so usage may count against that user's ChatGPT/Codex plan limits.

Do not expose this app to the public internet. It is designed for localhost desktop use only.

## Current MVP

zozincompany currently focuses on a three-agent workflow:

- **PM**: turns the user request into requirements and developer instructions.
- **Developer**: works inside the project workspace and creates or edits files.
- **Reviewer**: reviews the result for bugs, missing work, security concerns, and verification gaps.

The runtime is intentionally limited to these three agents for the MVP. `config/agents.json` is array-based so more roles can be added later.

## Implemented Features

- Local Electron desktop app.
- Local Express server bound to `127.0.0.1`.
- React/Vite dashboard.
- Codex app-server probing before execution.
- `codex exec` fallback for MVP turn execution.
- Team-wide or individual-agent task targeting.
- Project creation and follow-up requests.
- Multi-round project history.
- Round-level logs, request text, target agent list, final result, and changed files.
- Workspace file snapshot comparison to detect added, modified, and deleted files.
- Changed-file preview for text files.
- Binary, deleted, and oversized-file preview safeguards.
- File path copy and local file-location opening.
- Project workspace file tree.
- Project notes saved to run data and `PROJECT.md`.
- Project notes and current workspace file list included in agent prompts.
- File reference insertion into follow-up requests.
- Failed/stopped round error display.
- Retry selected rounds as new rounds.
- Re-run the currently selected target agent or team for an existing round.
- Per-agent `model` setting.
- Per-agent `reasoningEffort` setting.
- Per-agent instruction editing through the UI.
- Default agent instructions shown and restorable.
- Pixel office UI with PM, Developer, Reviewer NPCs.
- Idle roaming animation and working desk state.
- Pixel avatar customization for boss and agents.
- Local observed token usage display.

## Not Implemented Yet

- Hosted web/SaaS deployment.
- Multi-user authentication.
- Real-time remaining ChatGPT/Codex plan quota.
- Full Codex app-server turn execution.
- Automatic reviewer-to-developer retry loop.
- Durable request queue while another run is active.
- Additional runtime roles beyond PM, Developer, and Reviewer.

## Requirements

- Windows, macOS, or Linux with Node.js 20 or newer.
- Codex CLI installed locally.
- A local Codex login using your own ChatGPT account.

Check Codex locally:

```powershell
codex.cmd --help
codex.cmd login status
codex.cmd app-server --help
```

On Windows PowerShell, use `codex.cmd` if `codex.ps1` is blocked by execution policy.

## Install

```powershell
npm install
```

## Run Desktop App

```powershell
npm run desktop
```

This builds the React UI, starts the local server inside Electron, and opens the app window.

## Development

```powershell
npm run dev
```

The development server binds locally:

```text
http://127.0.0.1:4317
```

## Build

```powershell
npm run build
```

## How To Use

1. Start the desktop app with `npm run desktop`.
2. Enter a project title and request from the boss desk.
3. Choose whether to assign the task to the whole team or a specific agent.
4. Adjust each agent's model and reasoning effort if needed.
5. Click **프로젝트 시작**.
6. Watch logs and results in the lower panels.
7. Add follow-up instructions to continue the same project.
8. Use the round tabs to inspect earlier requests, results, and changed files.
9. Click changed files or file-tree entries to preview text content.
10. Add project notes from **프로젝트 컨텍스트** so future rounds receive stable project context.
11. Use **참조 삽입** to add a file path into the next follow-up request.
12. Retry failed/stopped rounds or rerun the selected target from the round result panel.

## Agent Settings

Agent defaults live in:

```text
config/agents.json
```

Each agent can define:

- `id`
- `name`
- `roleLabel`
- `model`
- `reasoningEffort`
- `enabled`
- `runtimeEnabled`
- `avatar`
- `prompt`

Only these agent IDs are executed by the current MVP:

- `pm`
- `developer`
- `reviewer`

Additional agents can exist in the config, but they should keep `runtimeEnabled: false` until the runtime supports them.

## Instruction Editing

The UI lets users edit PM, Developer, and Reviewer instructions from a settings modal.

The app preserves the default instruction from `config/agents.json` as `defaultPrompt` in the client state, shows it to the user, and provides a default-restore button.

Custom instructions are stored locally in browser localStorage and are sent to the server when a project or follow-up run starts.

## Project Context

Each project workspace can maintain local context:

- File tree from the run workspace.
- Project notes edited in the UI.
- `PROJECT.md` written into the workspace.
- File references inserted into follow-up requests.

Project notes and a compact workspace file list are included in the prompt for later agent turns. This helps PM, Developer, and Reviewer keep project-specific constraints in view across multiple rounds.

## File Preview

The app exposes text-file preview through a workspace-scoped API:

```text
GET /api/runs/:runId/files?path=...
```

Safeguards:

- Absolute paths are rejected.
- Path traversal outside the run workspace is rejected.
- Binary files are not rendered as text.
- Files larger than the preview limit are not returned inline.
- Deleted files are shown as deleted instead of fetched.

The UI can also copy a file path or ask the local OS to open the file location.

## Codex Integration

Codex access is isolated in:

```text
server/codex-adapter.js
```

Current flow:

1. Probe `codex app-server --help`.
2. Probe `codex app-server generate-json-schema`.
3. Log app-server availability in the run.
4. Execute MVP turns with `codex exec`.

The app-server boundary is explicit so the implementation can move to app-server turn execution later without using API keys or the OpenAI Agents SDK.

## Data Storage

When running in development, local generated data is written under the project folder:

- `runs/`
- `workspace/`
- `assets/`

Project workspaces may contain:

- `REQUEST.md`
- `PROJECT.md`
- Files generated or modified by Codex runs

When running through Electron, generated data is written under the Electron app data directory.

Generated local data is ignored by Git.

## Security And Usage Notice

This app is intended for local desktop use only.

- Do not bind the server to `0.0.0.0`.
- Do not expose this dashboard or Codex app-server to the public internet.
- Do not commit Codex auth files, access tokens, API keys, Authorization headers, run logs, generated workspaces, or private assets.
- Do not point the app at folders you do not want local Codex to modify.
- Long tasks, many agents, or high reasoning effort may consume ChatGPT/Codex plan limits quickly.
- The usage panel shows tokens observed from local Codex run output. It is not a live remaining-plan quota.
- File preview and file-location APIs are intended for local use only and are scoped to each run workspace.

Ignored local data includes:

- `.env`
- `.env.*`
- `.codex/`
- `auth.json`
- `runs/`
- `workspace/`
- `assets/`
- `logs/`
- `*.log`
- `PLAN.md`

## Technology Stack

- Electron
- Node.js
- Express
- React
- Vite
- Lucide React
- Codex CLI
- Server-Sent Events
- Local JSON file storage

## Repository Notes

This is an unofficial local tool. It does not use OpenAI, ChatGPT, or Codex branding assets as product branding.

Public repo checklist:

- Commit source, config, public default assets, docs, and lockfile.
- Do not commit generated runs or workspaces.
- Do not commit local debug logs.
- Do not commit private planning notes such as `PLAN.md`.
- Review `docs/security-and-usage.md` before publishing.
