export function log(prefix: string, message: string): void {
  const line = `[${prefix}] ${message}`
  // Use process.stderr so the line lands on OpenCode's stderr stream without
  // colliding with stdout-piped tool output.
  process.stderr.write(line + "\n")
}
