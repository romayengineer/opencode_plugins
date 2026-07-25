import { dirname } from "node:path"
import { findModuleDir, log } from "opencode-plugins-shared"

export type RunnerResult = { exitCode: number; stdout: string; stderr: string }
export type Runner = (cwd: string, args: string[]) => Promise<RunnerResult>

export type RunnerOptions = {
  directory: string
  runner?: Runner
  onOutput?: (line: string) => void
  debounceMs?: number
  sentinel?: string
  buildCommand?: string[]
  testCommand?: string[]
}

const DEFAULT_DEBOUNCE_MS = 400
const DEFAULT_SENTINEL = "go.mod"
const DEFAULT_BUILD_COMMAND = ["go", "build", "./..."]
const DEFAULT_TEST_COMMAND = ["go", "test", "./..."]

type ToolExecuteAfterInput = {
  tool: string
  args?: { filePath?: string }
}

export type HooksFromRunner = {
  "tool.execute.after": (input: ToolExecuteAfterInput) => Promise<void>
}

export function createRunnerHook(opts: RunnerOptions): HooksFromRunner {
  const {
    directory,
    runner = spawnRunner,
    onOutput = defaultOnOutput,
    debounceMs = DEFAULT_DEBOUNCE_MS,
    sentinel = DEFAULT_SENTINEL,
    buildCommand = DEFAULT_BUILD_COMMAND,
    testCommand = DEFAULT_TEST_COMMAND,
  } = opts

  const pendingByCwd = new Map<string, ReturnType<typeof setTimeout>>()

  return {
    "tool.execute.after": async (input) => {
      if (input.tool !== "write" && input.tool !== "edit") return
      const target = input.args?.filePath
      if (!target || !target.endsWith(".go")) return
      const cwd = findModuleDir(dirname(target), sentinel) ?? directory

      const existing = pendingByCwd.get(cwd)
      if (existing) clearTimeout(existing)
      const t = setTimeout(() => {
        pendingByCwd.delete(cwd)
        runCycle(cwd, { runner, onOutput, buildCommand, testCommand }).catch((err) => {
          onOutput(`cycle error: ${(err as Error).message}`)
        })
      }, debounceMs)
      pendingByCwd.set(cwd, t)
    },
  }
}

async function runCycle(
  cwd: string,
  ctx: {
    runner: Runner
    onOutput: (line: string) => void
    buildCommand: string[]
    testCommand: string[]
  },
): Promise<void> {
  ctx.onOutput(`$ ${ctx.buildCommand.join(" ")}  (cwd=${cwd})`)
  const build = await ctx.runner(cwd, ctx.buildCommand)
  ctx.onOutput(`build exit=${build.exitCode}`)
  if (build.stdout) ctx.onOutput(build.stdout)
  if (build.stderr) ctx.onOutput(build.stderr)
  if (build.exitCode !== 0) return
  ctx.onOutput(`$ ${ctx.testCommand.join(" ")}  (cwd=${cwd})`)
  const test = await ctx.runner(cwd, ctx.testCommand)
  ctx.onOutput(`test exit=${test.exitCode}`)
  if (test.stdout) ctx.onOutput(test.stdout)
  if (test.stderr) ctx.onOutput(test.stderr)
}

const spawnRunner: Runner = async (cwd, args) => {
  const proc = Bun.spawn(args, { cwd, stdout: "pipe", stderr: "pipe" })
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  return { exitCode, stdout, stderr }
}

function defaultOnOutput(line: string): void {
  log("builder-go", line)
}
