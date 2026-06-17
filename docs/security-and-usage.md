# Security And Usage Notice

zozincompany is a local-first dashboard for personal Codex workflow orchestration. It is not an official OpenAI or Codex product.

## Defaults

- The server binds to `127.0.0.1` by default.
- The app does not require `OPENAI_API_KEY`.
- The app does not use the OpenAI Agents SDK.
- The app expects the user to already be logged in to local Codex with their own ChatGPT account.
- Usage may count against the user's ChatGPT/Codex plan limits.

## Do Not Commit

Never commit:

- Codex auth files.
- API keys.
- Access tokens.
- Authorization headers.
- `.env` files.
- `runs/` logs.
- Generated `workspace/` contents.
- Private project outputs.

## Do Not Expose Publicly

Do not expose this app to the public internet. Remote access, multi-user auth, and production hardening are outside the Phase 1/2 MVP scope.

## Workspace File Access

The app can preview text files from a run workspace and can ask the local OS to open a file location.

- File preview accepts only relative paths inside the selected run workspace.
- Absolute paths and `..` traversal outside the workspace are rejected.
- Binary files are not rendered as text.
- Oversized files are not returned inline.
- Deleted files are reported as deleted instead of read from disk.

These APIs are safe only under the local desktop assumption. Do not expose them over a network.

## Project Notes

Project notes are stored in the run JSON and written to `PROJECT.md` inside the generated workspace. Do not put private credentials, API keys, access tokens, or client secrets in project notes.

## Model Configuration

Model names are examples and may vary by local Codex version, account, and plan. If a model is unsupported, change the agent's model to `default` or another locally supported model. Unsupported model names must not silently switch to OpenAI API calls.
