// EP05 — context management. Append-only JSONL, resume, and replay.
import { appendFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import type Anthropic from "@anthropic-ai/sdk";

const DIR = "sessions";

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
export function append(id: string, message: Anthropic.MessageParam): void {
  mkdirSync(DIR, { recursive: true });
  appendFileSync(sessionPath(id), JSON.stringify(message) + "\n", "utf8");
}

export function load(id: string): Anthropic.MessageParam[] {
  const path = sessionPath(id);
  if (!existsSync(path)) {
    console.error(`No such session: ${path}`);
    process.exit(1);
  }
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as Anthropic.MessageParam);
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
    if (typeof message.content === "string") {
      console.log(`\n${message.role}> ${message.content}`);
      continue;
    }
    for (const block of message.content) {
      if (block.type === "text") console.log(`\n${message.role}> ${block.text}`);
      else if (block.type === "tool_use") console.log(`  [tool] ${block.name} ${JSON.stringify(block.input)}`);
      else if (block.type === "tool_result") console.log(`  [result] ${String(block.content).split("\n")[0]}`);
    }
  }
}
