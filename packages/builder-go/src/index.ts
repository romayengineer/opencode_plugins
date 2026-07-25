import type { Plugin } from "@opencode-ai/plugin"
import { createRunnerHook } from "./hooks"

const BuilderGoPlugin: Plugin = async ({ directory }) => {
  return createRunnerHook({ directory })
}

export default BuilderGoPlugin
