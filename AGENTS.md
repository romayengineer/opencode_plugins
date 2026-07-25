# @opencode_plugins

This repo hosts OpenCode plugins. It is currently empty scaffolding (just `.git/`) — use `../examples/oh-my-opencode/` as the canonical reference for layout, naming, and build conventions (`src/index.ts`, `package.json`, `tsconfig.json`, `bunfig.toml`, `bin/`).

## Plugin shape

OpenCode plugins are TypeScript modules that **default-export** an async `Plugin` factory from `@opencode-ai/plugin`, returning an object whose keys are the lifecycle hooks/tools you wire in:

- `tool` — named custom tools
- `chat.message` — pre-message transform
- `experimental.chat.messages.transform` — context injection
- `tool.execute.before` / `tool.execute.after` — wrap built-in tools
- `event` — global session events (`session.created`, `message.updated`, `session.error`, …)
- `config` — return OpenCode config (commonly Zod-validated against a JSON schema)

The full reference implementation is `examples/oh-my-opencode/src/index.ts`.

### Critical trap — single default export only

**Do NOT export anything else from the plugin entry file.** OpenCode invokes every export as a plugin instance, so a stray `export const foo = …` next to `export default` registers a second (broken) plugin. Internal helpers live in sibling modules and are imported.

## Toolchain conventions (mirror the example)

- **Bun only** — `bun`, `bunx`, `bun test`. Never `npm` / `yarn` / `pnpm`.
- Required deps: `@opencode-ai/plugin`, `@opencode-ai/sdk`. Add `@modelcontextprotocol/sdk` if embedding MCP servers; `zod` for config schemas; `commander` if shipping a CLI.
- `tsconfig.json`: `target: ESNext`, `module: ESNext`, `moduleResolution: bundler`, `strict: true`, `types: ["bun-types"]`. **Do not add `@types/node`.**
- `bunfig.toml` preloads the test setup (e.g. `[test]\npreload = ["./test-setup.ts"]`).
- Scripts (no lint by convention): `build`, `typecheck` (`tsc --noEmit`), `test` (`bun test`), `clean` (`rm -rf dist`), `prepublishOnly` running clean+build.
- Build command shape: `bun build src/index.ts --outdir dist --target bun --format esm --external <native-binaries>` followed by `tsc --emitDeclarationOnly`. Optional second `bun build` for `src/cli/*` if a CLI is shipped.

## Loading the plugin

Consumers register a plugin in their `~/.config/opencode/opencode.json` (or a project `opencode.json`):

```jsonc
{ "plugin": ["your-plugin-name"] }
```

Config lives at `.opencode/<plugin>.json` (project) or `~/.config/opencode/<plugin>.json` (user), validated against a JSON schema published at `<plugin>.schema.json`. See `examples/oh-my-opencode/assets/` and `docs/guide/installation.md` in the example for the full install flow.
