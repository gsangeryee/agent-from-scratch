// EP04 — same loop, plus one permission gate before any tool runs.
import { createInterface } from "node:readline/promises";
import { tools, runTool } from "./tools.js";
import { checkPermission, describe, type Mode } from "./permissions.js";

const API_KEY = process.env.API_KEY ?? "";
if (!API_KEY) {
  console.error("API_KEY is not set. See README.md.");
  process.exit(1);
}

const BASE_URL = process.env.BASE_URL ?? "https://api.deepseek.com/v1";
const MODEL = process.env.MODEL ?? "deepseek-v4-flash";
const DEBUG = process.env.DEBUG === "1";
// --mode=ask|allowlist|denylist|auto
const MODE = (process.argv.find((a) => a.startsWith("--mode="))?.split("=")[1] ?? "ask") as Mode;
const MAX_TURNS = 10; // A runaway loop costs real money. Two brakes: this and finish_reason.

// A tool call the model asked for. `arguments` is a JSON *string*, not an object.
type ToolCall = { id: string; function: { name: string; arguments: string } };
type Message =
  | { role: "user" | "system"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

const rl = createInterface({ input: process.stdin, output: process.stdout });
const messages: Message[] = [];

async function callModel() {
  const body = { model: MODEL, messages, tools, tool_choice: "auto" };
  if (DEBUG) console.log("\n--- request ---\n" + JSON.stringify(body, null, 2));
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    choices: { message: { content: string | null; tool_calls?: ToolCall[] }; finish_reason: string }[];
  };
  if (DEBUG) console.log("\n--- response ---\n" + JSON.stringify(json, null, 2));
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(json)}`);
  return json.choices[0]!;
}

// The agent loop: ask → did it want tools? → run them → hand the results back → ask again.
async function runAgent(): Promise<string> {
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const { message, finish_reason } = await callModel();

    // Push the assistant turn *before* the results, tool_calls and all, or the model
    // cannot see what it asked for and will request the same tool forever.
    messages.push({ role: "assistant", content: message.content, tool_calls: message.tool_calls });

    if (finish_reason !== "tool_calls" || !message.tool_calls) return message.content ?? "";

    // One turn can ask for several tools. Each result is its own `tool` message,
    // and every one of them must be pushed before the next request.
    for (const call of message.tool_calls) {
      const { name, arguments: argsJson } = call.function;
      const args = JSON.parse(argsJson || "{}") as Record<string, unknown>;
      console.log(`  [tool] ${describe(name, args)}`);

      // The one and only checkpoint. Denial is reported back to the model as a
      // result, not skipped silently — it can then try another way.
      const denied = await checkPermission(MODE, name, args, rl);
      if (denied) {
        console.log(`  [denied] ${name}`);
        messages.push({ role: "tool", tool_call_id: call.id, content: denied });
        continue;
      }

      let result: string;
      try {
        result = runTool(name, args);
      } catch (err) {
        // Hand failures to the model as a result, not as a crash — it can recover.
        result = `Error: ${(err as Error).message}`;
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }
  return `Stopped after ${MAX_TURNS} turns.`;
}

console.log(`agent-from-scratch ep04 — ${MODEL} [mode: ${MODE}]. Ctrl+C to quit.`);

while (true) {
  const line = (await rl.question("\nyou> ")).trim();
  if (!line) continue;

  messages.push({ role: "user", content: line });
  console.log("\nmodel> " + (await runAgent()));
}
