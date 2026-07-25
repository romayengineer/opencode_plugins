import { describe, expect, test } from "bun:test"
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { findModuleDir } from "./paths"

function makeTree(): string {
  const root = mkdtempSync(join(tmpdir(), "paths-test-"))
  mkdirSync(join(root, "a", "b", "c"), { recursive: true })
  writeFileSync(join(root, "a", "b", "go.mod"), "module example.com/a\n")
  return root
}

describe("findModuleDir", () => {
  // #given a nested directory inside a tree that contains a sentinel file
  // #when walking up from the deep directory
  // #then it returns the directory containing the sentinel
  test("walks up to find sentinel", () => {
    const root = makeTree()
    expect(findModuleDir(join(root, "a", "b", "c"), "go.mod")).toBe(join(root, "a", "b"))
    rmSync(root, { recursive: true, force: true })
  })

  // #given a directory that does not contain the sentinel
  // #when walking up to the filesystem root
  // #then it returns null
  test("returns null when sentinel is missing", () => {
    const root = mkdtempSync(join(tmpdir(), "paths-test-"))
    expect(findModuleDir(root, "go.mod")).toBeNull()
    rmSync(root, { recursive: true, force: true })
  })
})
