# @opencode_plugins

Bun-workspaces monorepo of OpenCode plugins. Each plugin ships as its own npm package; cross-plugin helpers live in `packages/shared/`. The canonical reference implementation is `examples/oh-my-opencode/` (preserved untouched, **not** part of the workspaces graph — for reading only).

## Layout

```
opencode_plugins/
├── package.json                            # workspace root (private); "workspaces": ["packages/*"]
├── tsconfig.base.json                      # shared TS config; per-package tsconfigs extend it
├── bunfig.toml                             # [test] preload = ["./test-setup.ts"]
├── bun.lock                                # committed
├── script/                                 # workspace-level build helpers (build-binaries.ts, …)
├── examples/oh-my-opencode/                # reference — DO NOT edit, NOT a workspace
└── packages/
    ├── shared/                             # @<scope>/opencode-plugins-shared (internal workspace)
    │   └── src/                            # plugin-factory, config-loader, logger, hook-guards, jsonc-parser, schema primitives
    └── <plugin-name>/                      # one Bun workspace per plugin; one npm package per plugin
        ├── package.json                    # name: "@<scope>/<plugin>", main: "dist/index.js"
        ├── tsconfig.json                   # extends ../../tsconfig.base.json
        ├── README.md
        ├── src/
        │   ├── index.ts                    # ONLY default export — the Plugin factory
        │   ├── plugin-config.ts            # Zod schema + loader (delegates to shared/config-loader)
        │   ├── hooks/                      # per-plugin hooks (optional; flat files or nested dirs)
        │   ├── tools/                      # per-plugin tools (optional)
        │   ├── features/                   # per-plugin feature subsystems (optional)
        │   ├── cli/                        # ONLY if this plugin ships a CLI
        │   └── shared-internal/            # per-plugin-private helpers
        ├── bin/<plugin-name>.js            # Node shim — ONLY if this plugin ships a CLI
        ├── postinstall.mjs                 # ONLY if this plugin ships a CLI
        ├── assets/<name>.schema.json       # committed JSON-Schema (optional, drives IDE autocomplete)
        └── packages/<plat>-<arch>/         # prebuilt CLI binaries (optional, one per OS/arch)
```

## Where to put new code

- New helper used in **one plugin** → `packages/<plugin>/src/shared-internal/`.
- New helper used in **≥2 plugins** → `packages/shared/src/`, imported as `@<scope>/opencode-plugins-shared`.
- New lifecycle hook → `packages/<plugin>/src/hooks/<hook>/` (or flat `<hook>.ts` if small).
- New tool → `packages/<plugin>/src/tools/<tool>/<index|tools|types|constants>.ts` — the four-file shape from `examples/oh-my-opencode/src/tools/`.
- New feature subsystem → `packages/<plugin>/src/features/<feature>/` (self-contained dir, own AGENTS.md if non-trivial).

## Plugin entry file — single default export only

`packages/<plugin>/src/index.ts` **only** `export default`s the async `Plugin` factory from `@opencode-ai/plugin`. Type re-exports are fine, but re-exporting **any function or value** causes OpenCode to instantiate it as a second (broken) plugin instance. Internal helpers and types live in sibling modules.

Read `examples/oh-my-opencode/src/index.ts` for the canonical wiring (it ends with the literal comment `// NOTE: Do NOT export functions from main index.ts!`). The factory returns an object with any subset of:

- `tool` — named custom tools
- `chat.message` — pre-message transform
- `experimental.chat.messages.transform` — context injection
- `tool.execute.before` / `tool.execute.after` — wrap built-in tools
- `event` — global session events (`session.created`, `message.updated`, `session.error`, …)
- `config` — return OpenCode config (commonly a Zod-validated JSON-schema body)

## CLI plugin variant

When a plugin needs a compiled CLI binary, its `package.json` declares `"binaries": true`, includes `bin/<plugin-name>.js` (the Node shim) and `postinstall.mjs` (binary-install smoke check). The workspace-level `script/build-binaries.ts` iterates those plugins and runs `bun build --compile --target bun-<triple> src/cli/index.ts --outfile packages/<plugin>/packages/<plat>-<arch>/bin/<plugin-name>` for each OS/arch/libc triple. The shim resolves the matching per-platform package at runtime and `spawnSync`s the compiled binary — mirror `examples/oh-my-opencode/bin/`.

## Toolchain (per package)

Each `packages/<plugin>/` is self-contained:

- `package.json` — `"type": "module"`, `"main": "dist/index.js"`, `"types": "dist/index.d.ts"`; deps include `@opencode-ai/plugin`, `@opencode-ai/sdk`, `@<scope>/opencode-plugins-shared` as `workspace:*`.
- `tsconfig.json` — 8 lines: `extends: "../../tsconfig.base.json"`, `include: ["src/**/*"]`, `outDir/declarationDir: "dist"`.
- Scripts (no `lint` step): `build`, `typecheck` (`tsc --noEmit`), `test` (`bun test`), `clean`, optional `build:binaries`.
- Tests: colocated `*.test.ts` next to source; `bunfig.toml` root preload runs the workspace `test-setup.ts` before each.

## Workspace publishing

Each `packages/<plugin>/` is published independently to npm under `@<scope>/<plugin-name>`. `packages/shared/` is internal (`private: true`) and not published. Per-platform binaries under `packages/<plugin>/packages/<plat>-<arch>/` are published as separate `@<scope>/<plugin-name>-<plat>-<arch>` packages and declared as `optionalDependencies` in the plugin's `package.json`.

## TypeScript / Bun conventions

- **Bun only** — `bun`, `bunx`, `bun test`. Never `npm` / `yarn` / `pnpm`.
- `tsconfig.base.json` is authoritative; don't duplicate compilerOptions per package.
- `types: ["bun"]` (from `@types/bun`) — **never** `@types/node`.

## Loading (consumer-side, for reference)

Consumers register any of your monorepo's plugins in their `~/.config/opencode/opencode.json`:

```jsonc
{ "plugin": ["@<scope>/<plugin-name>", "@<scope>/other-plugin"] }
```

Per-plugin config lives at `.opencode/<plugin-name>.json` (project) or `~/.config/opencode/<plugin-name>.json` (user), validated against each plugin's `assets/<name>.schema.json`. The schema is generated from the Zod source via `script/build-schema.ts` (mirror `examples/oh-my-opencode/script/build-schema.ts`).

## Anti-patterns

- Re-exporting anything besides the default plugin factory from `src/index.ts`.
- Promoting helpers to `packages/shared/` before a second consumer needs them.
- Editing anything under `examples/oh-my-opencode/` — it's reference only; copy its patterns into `packages/<plugin>/` instead.
- Adding `@types/node` to any `tsconfig`.
- Adding an ESLint/Prettier setup — the project's `tsc --noEmit` + `bun test` is the de-facto gate (matches `examples/oh-my-opencode/`).
- Manual version bumps / `bun publish` directly — version bumps happen via `script/publish.ts` or CI.
