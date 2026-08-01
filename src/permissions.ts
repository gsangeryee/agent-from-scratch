// EP04 — the control mechanism. One gate, four modes.
import type { Interface } from "node:readline/promises";

export type Mode = "ask" | "allowlist" | "denylist" | "auto";

// Reading cannot damage anything, so asking about it only trains you to stop
// reading the prompts. This exemption is what makes "ask" survivable at all.
const READ_ONLY = new Set(["read_file"]);

// Both lists match on the command NAME. That is what almost everyone tries
// first, and EP04 shows on air why it does not work: `rm file.txt` and
// `rm -rf /` are the same name. Kept deliberately naive — the failure is the lesson.
const SAFE_COMMANDS = new Set(["ls", "cat", "pwd", "git", "wc", "grep", "find", "echo"]);
const DANGEROUS_COMMANDS = new Set(["rm", "mv", "dd", "mkfs", "shutdown", "reboot", "kill", "curl", "chmod"]);

function commandName(input: unknown): string {
  const { command } = input as { command?: string };
  return (command ?? "").trim().split(/\s+/)[0] ?? "";
}

export function describe(name: string, input: unknown): string {
  return name === "bash" ? `bash: ${(input as { command: string }).command}` : `${name} ${JSON.stringify(input)}`;
}

/** Returns null to allow, or a string reason to deny. */
export async function checkPermission(
  mode: Mode,
  name: string,
  input: unknown,
  rl: Interface,
): Promise<string | null> {
  if (mode === "auto") return null;
  if (READ_ONLY.has(name)) return null;

  const cmd = name === "bash" ? commandName(input) : "";

  // allowlist: known-safe runs, everything else still asks.
  if (mode === "allowlist" && SAFE_COMMANDS.has(cmd)) return null;

  // denylist: known-dangerous is refused outright, everything else runs.
  if (mode === "denylist") {
    if (DANGEROUS_COMMANDS.has(cmd)) return `Denied: "${cmd}" is on the denylist.`;
    return null;
  }

  const answer = (await rl.question(`\n  ⚠️  allow ${describe(name, input)} ? [y/N] `)).trim().toLowerCase();
  return answer === "y" ? null : "User denied this action.";
}
