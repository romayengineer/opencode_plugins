import { existsSync } from "node:fs"
import { dirname, join } from "node:path"

const MAX_WALK = 32

export function findModuleDir(start: string, sentinel: string): string | null {
  let dir = start
  for (let i = 0; i < MAX_WALK; i++) {
    if (existsSync(join(dir, sentinel))) return dir
    const parent = dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
  return null
}
