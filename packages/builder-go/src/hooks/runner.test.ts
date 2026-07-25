import { describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createRunnerHook, type Runner } from "./runner"

function makeTempProject(): { root: string; nestedGoFile: string; topGoFile: string; nonGoFile: string } {
  const root = mkdtempSync(join(tmpdir(), "builder-go-test-"))
  mkdirSync(join(root, "internal", "sub"), { recursive: true })
  writeFileSync(join(root, "go.mod"), "module example.com/test\n\ngo 1.22\n")
  writeFileSync(join(root, "main.go"), "package main\n")
  writeFileSync(join(root, "internal", "sub", "thing.go"), "package sub\n")
  const nestedGoFile = join(root, "internal", "sub", "thing.go")
  const topGoFile = join(root, "main.go")
  const nonGoFile = join(root, "README.md")
  writeFileSync(nonGoFile, "hello\n")
  return { root, nestedGoFile, topGoFile, nonGoFile }
}

function fakeRunner(): { runner: Runner; calls: string[] } {
  const calls: string[] = []
  const runner: Runner = async (_cwd, args) => {
    calls.push(args.join(" "))
    return { exitCode: 0, stdout: "", stderr: "" }
  }
  return { runner, calls }
}

describe("createRunnerHook", () => {
  // #given a hook wired with a fake runner
  // #when tool.execute.after is fired against a non-.go path
  // #then the runner is never invoked
  test("ignores non-.go paths", async () => {
    const { root, nonGoFile } = makeTempProject()
    const { runner, calls } = fakeRunner()
    const hook = createRunnerHook({
      directory: "/tmp",
      runner,
      onOutput: () => {},
      debounceMs: 10,
    })
    await hook["tool.execute.after"]({ tool: "write", args: { filePath: nonGoFile } })
    await new Promise((r) => setTimeout(r, 30))
    expect(calls).toEqual([])
    rmSync(root, { recursive: true, force: true })
  })

  // #given a hook wired with a fake runner
  // #when tool.execute.after is fired against a .go file inside a module
  // #then both go build and go test are invoked once in the module directory
  test("schedules build then test in go.mod directory", async () => {
    const { root, nestedGoFile } = makeTempProject()
    const { runner, calls } = fakeRunner()
    const hook = createRunnerHook({
      directory: "/tmp",
      runner,
      onOutput: () => {},
      debounceMs: 10,
    })
    await hook["tool.execute.after"]({ tool: "write", args: { filePath: nestedGoFile } })
    await new Promise((r) => setTimeout(r, 30))
    expect(calls).toEqual(["go build ./...", "go test ./..."])
    expect(calls.length).toBe(2)
    rmSync(root, { recursive: true, force: true })
  })

  // #given a hook wired with a fake runner
  // #when tool.execute.after is fired against a top-level .go file
  // #then build+test run in the project root
  test("handles write tool against top-level .go file", async () => {
    const { root, topGoFile } = makeTempProject()
    const { runner, calls } = fakeRunner()
    const hook = createRunnerHook({
      directory: root,
      runner,
      onOutput: () => {},
      debounceMs: 10,
    })
    await hook["tool.execute.after"]({ tool: "write", args: { filePath: topGoFile } })
    await new Promise((r) => setTimeout(r, 30))
    expect(calls).toEqual(["go build ./...", "go test ./..."])
    rmSync(root, { recursive: true, force: true })
  })

  // #given a hook wired with a fake runner
  // #when the same .go path is written 5 times in quick succession
  // #then only one scheduled cycle runs (debounceMs coalesces)
  test("debounces rapid edits to one cycle", async () => {
    const { root, nestedGoFile } = makeTempProject()
    const { runner, calls } = fakeRunner()
    const hook = createRunnerHook({
      directory: "/tmp",
      runner,
      onOutput: () => {},
      debounceMs: 40,
    })
    for (let i = 0; i < 5; i++) {
      await hook["tool.execute.after"]({ tool: "write", args: { filePath: nestedGoFile } })
    }
    await new Promise((r) => setTimeout(r, 120))
    expect(calls).toEqual(["go build ./...", "go test ./..."])
    rmSync(root, { recursive: true, force: true })
  })

  // #given a fake runner that makes build fail
  // #when tool.execute.after is fired against a .go file
  // #then go test is NOT invoked (skipped on build failure)
  test("skips test when build fails", async () => {
    const { root, nestedGoFile } = makeTempProject()
    const calls: string[] = []
    const runner: Runner = async (_cwd, args) => {
      calls.push(args.join(" "))
      if (args[1] === "build") return { exitCode: 1, stdout: "", stderr: "build failure" }
      return { exitCode: 0, stdout: "", stderr: "" }
    }
    const hook = createRunnerHook({
      directory: "/tmp",
      runner,
      onOutput: () => {},
      debounceMs: 10,
    })
    await hook["tool.execute.after"]({ tool: "write", args: { filePath: nestedGoFile } })
    await new Promise((r) => setTimeout(r, 30))
    expect(calls).toEqual(["go build ./..."])
    rmSync(root, { recursive: true, force: true })
  })

  // #given a hook wired with a fake runner
  // #when tool.execute.after is fired by a non-write/edit tool against a .go file
  // #then the runner is not invoked (we only react to write/edit)
  test("ignores tools other than write/edit", async () => {
    const { root, nestedGoFile } = makeTempProject()
    const { runner, calls } = fakeRunner()
    const hook = createRunnerHook({
      directory: "/tmp",
      runner,
      onOutput: () => {},
      debounceMs: 10,
    })
    await hook["tool.execute.after"]({ tool: "bash", args: { filePath: nestedGoFile } })
    await new Promise((r) => setTimeout(r, 30))
    expect(calls).toEqual([])
    rmSync(root, { recursive: true, force: true })
  })
})
