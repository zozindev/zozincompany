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

## Model Configuration

Model names are examples and may vary by local Codex version, account, and plan. If a model is unsupported, change the agent's model to `default` or another locally supported model. Unsupported model names must not silently switch to OpenAI API calls.
