# cmd-rescue Roadmap

Last reviewed: 2026-05-23

## Current State

`cmd-rescue` is a small TypeScript CLI that runs a user command, sends failing output to OpenAI, and optionally runs a suggested fix command.

Two repository issues were fixed before this roadmap was written:

- [PR #1](https://github.com/dinakars777/cmd-rescue/pull/1): preserved wrapped command argv boundaries and added CLI regression tests.
- [PR #2](https://github.com/dinakars777/cmd-rescue/pull/2): repaired install metadata, removed tracked `node_modules`, added `.gitignore`, and cleared the lockfile audit advisory.

Verified current baseline:

- `npm ci`
- `npm test`
- `npm audit --audit-level=moderate`
- `npm ls --depth=0`

## Product Direction

The core product promise is useful: keep the user in their terminal, explain failures quickly, and make the next fix obvious. The next phase should make that promise safer, more reliable, and easier to ship.

## Prioritized Work

### P0: Safety and Correctness

1. Add a fix-command safety gate.

   Current behavior prompts with `initialValue: true` and then runs the model-provided `fixCommand` through `execaCommand`. That is convenient, but it makes the riskiest path the default. Change the prompt default to decline, classify dangerous commands before display, and require an explicit override for destructive operations such as recursive deletion, permission changes, force pushes, credential edits, or package-manager global changes.

2. Replace loose JSON mode with a typed diagnosis contract.

   `src/core.ts` asks for a JSON object and then parses `message.content`. Official OpenAI guidance says Structured Outputs should be used when schema adherence matters, and JSON mode only guarantees valid JSON rather than a specific schema. Move the diagnosis shape to a Zod schema or JSON Schema, validate refusals and missing fields explicitly, and add retry or fallback behavior for malformed responses.

   References:

   - [Structured model outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
   - [Text generation](https://developers.openai.com/api/docs/guides/text)

3. Capture failure context more completely.

   The CLI currently sends `stderr || stdout`, which drops one stream when both are present. Combine stdout, stderr, exit code, signal, command, working directory, and a bounded tail of output. Add tests for failures that write to both streams and for commands terminated by signal or timeout.

4. Redact secrets before sending output to the model.

   Terminal failures can contain tokens, URLs, `.env` values, npm auth lines, cloud keys, or database DSNs. Add redaction for common secret patterns before OpenAI calls and show the user when redaction happened.

### P1: Release Confidence

5. Add GitHub Actions CI.

   Run `npm ci`, `npm test`, `npm audit --audit-level=moderate`, and a generated-dist cleanliness check on pull requests. Use a Node LTS matrix first, then expand only if users report compatibility needs.

6. Decide the package artifact policy.

   `dist/index.js` is tracked today. Either keep it tracked and add CI that fails when `src` and `dist` diverge, or stop tracking `dist` and publish from a build step. The current mixed policy depends on manual discipline.

7. Add release automation.

   Add a repeatable npm release path with provenance, changelog generation, version tagging, and a dry-run publish check. This should happen before broader distribution because the package has executable behavior.

### P2: CLI UX and Control

8. Add explicit CLI flags.

   The dependency on `commander` is present but unused. Use it for `--model`, `--no-fix`, `--dry-run`, `--timeout`, `--cwd`, `--shell`, `--max-output`, and `--yes`. Keep the default path simple: `rescue <command>`.

9. Make shell behavior explicit.

   The argv-preserving path is now correct for normal commands, but shell features such as pipes, redirects, aliases, and glob expansion need an intentional mode. Add `--shell` for users who want shell parsing, and document the safety tradeoff.

10. Improve non-interactive behavior.

   In CI or piped environments, prompts can fail or hang. Detect non-TTY mode and print the diagnosis plus suggested command without prompting to execute it.

### P3: Intelligence Quality

11. Move to the Responses API when updating the OpenAI integration.

   OpenAI currently recommends the Responses API for new projects, and its text-generation guide points direct model requests to Responses. This migration pairs naturally with Structured Outputs and gives the CLI a cleaner path for future tool use or state handling.

   References:

   - [Migrate to the Responses API](https://developers.openai.com/api/docs/guides/migrate-to-responses)
   - [Text generation](https://developers.openai.com/api/docs/guides/text)

12. Add local heuristics before spending model tokens.

   Many failures are common and cheap to identify locally: missing command, package script not found, port in use, permission denied, module not found, git merge conflicts, npm peer dependency errors, Docker daemon unavailable. Run deterministic checks first and send the model a structured summary when heuristics are not enough.

13. Add eval fixtures.

   Create fixtures for representative failed commands with expected explanation quality, safe fix classification, and no-secret-leak assertions. Use these as regression tests before changing prompts, models, or safety policy.

## Milestones

### 30 Days

- Land fix-command safety gate.
- Add stdout plus stderr capture.
- Add redaction.
- Add CI for install, test, audit, and dist drift.

### 60 Days

- Add Commander-based flags.
- Add non-interactive behavior.
- Add schema-validated diagnosis responses.
- Add first 20 eval fixtures.

### 90 Days

- Migrate OpenAI integration to Responses API if the package keeps using OpenAI as the primary provider.
- Add release automation with provenance and dry-run publish.
- Add local heuristics for the top recurring failure categories.

## Success Metrics

- Clean install: `npm ci` passes on every PR.
- Safety: no model-provided fix command runs without explicit user confirmation.
- Reliability: tests cover successful commands, quoted arguments, failed commands, mixed stdout/stderr failures, and non-interactive mode.
- Privacy: secret-like values are redacted before API calls.
- Release quality: every published version is built from a tagged commit with passing CI.

## Open Questions

- Should `cmd-rescue` remain OpenAI-only, or support provider adapters?
- Should automatic fix execution exist at all, or should the product only copy or print suggested commands?
- Should `dist/` stay tracked for direct GitHub installs, or should npm publishing own all build artifacts?
- What is the minimum supported Node version for users?
