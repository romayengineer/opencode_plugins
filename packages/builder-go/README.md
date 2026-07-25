# opencode-plugins-builder-go

Runs `go build ./...` and `go test ./...` after every `write` or `edit` tool call that touches a `.go` file. The plugin executes in the nearest ancestor of the touched file that contains `go.mod`.

## Behavior

- **Hook**: `tool.execute.after` on the built-in `write` and `edit` tools.
- **Trigger**: any file path ending in `.go`.
- **Coalescing**: rapidly-edited files are debounced (default 400 ms) so a burst of tool calls runs one build + one test cycle.
- **Order**: `go build ./...` first; `go test ./...` only if build exits 0.
- **Logging**: tagged `[builder-go] ...` lines on the OpenCode stderr stream.

## Install

Add to `~/.config/opencode/opencode.json`:

```jsonc
{ "plugin": ["opencode-plugins-builder-go"] }
```

Then restart OpenCode.

## Configure (optional)

Per-project config at `<workspace>/.opencode/builder-go.json` (JSONC):

```jsonc
{
  "debounceMs": 400,                  // optional, default 400
  "buildCommand": ["go", "build", "./..."],
  "testCommand":  ["go", "test",  "./..."],
  "sentinel": "go.mod"                // optional, file to walk up to find module root
}
```

Per-user config at `~/.config/opencode/builder-go.json` is also read; project overrides user.
