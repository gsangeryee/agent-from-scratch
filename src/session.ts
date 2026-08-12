// EP05 — session persistence. Append-only JSONL, resume, and replay.
import { appendFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";

const DIR = "sessions";

// Kept structural rather than imported from index.ts: this file only needs to know
// that a message has a role and maybe some tool calls.
type ToolCall = { id: string; function: { name: string; arguments: string } };
export type StoredMessage = {
  role: string;
  content?: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
};

export function sessionPath(id: string): string {
  return `${DIR}/${id}.jsonl`;
}

export function newSessionId(): string {
  // Sortable, readable, and unique enough for one person on one machine.
  return new Date().toISOString().replace(/[:.]/g, "-");
}

// One message per line, appended as it happens. Not a single JSON document, because:
// no read-modify-write per turn, a Ctrl+C leaves everything already written intact,
// `tail -f` shows it live, and `wc -l` counts the turns.
export function append(id: string, message: StoredMessage): void {
  mkdirSync(DIR, { recursive: true });
  appendFileSync(sessionPath(id), JSON.stringify(message) + "\n", "utf8");
}

export function load(id: string): StoredMessage[] {
  const path = sessionPath(id);
  if (!existsSync(path)) {
    console.error(`No such session: ${path}`);
    process.exit(1);
  }
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as StoredMessage);
}

/**
 * Replay reads the record. It does not re-run anything.
 *
 * If replay called the API again the output would differ — the model is
 * non-deterministic — and it would no longer show what actually happened.
 * Worse, replaying a session containing `rm` would delete things a second time.
 */
export function replay(id: string): void {
  for (const message of load(id)) {
    if (message.role === "tool") {
      console.log(`  [result] ${String(message.content ?? "").split("\n")[0]}`);
      continue;
    }
    if (message.content) console.log(`\n${message.role}> ${message.content}`);
    for (const call of message.tool_calls ?? []) {
      console.log(`  [tool] ${call.function.name} ${call.function.arguments}`);
    }
  }
}
