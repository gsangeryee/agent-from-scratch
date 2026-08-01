// EP02 — the agent loop. One tool, and the while that turns a chatbot into an agent.
import { createInterface } from "node:readline/promises";
import { readFileSync } from "node:fs";

const API_KEY = process.env.API_KEY ?? "";
if (!API_KEY) {
  console.error("API_KEY is not set. See README.md.");
  process.exit(1);
}

const BASE_URL = process.env.BASE_URL ?? "https://api.deepseek.com/v1";
const MODEL = process.env.MODEL ?? "deepseek-v4-flash";
const DEBUG = process.env.DEBUG === "1";
const MAX_TURNS = 10; // A runaway loop costs real money. Two brakes: this and finish_reason.

// A tool call the model asked for. `arguments` is a JSON *string*, not an object.
type ToolCall = { id: string; function: { name: string; arguments: string } };
type Message =
  | { role: "user" | "system"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

const messages: Message[] = [];

const tools = [
  {
    type: "function",
    function: {
      name: "read_file",
      // The description is the model's manual, not a comment for humans.
      description: "Read a UTF-8 text file from disk. Use this whenever you need the actual contents of a file instead of guessing.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Path to the file, relative to the current directory." } },
        required: ["path"],
      },
    },
  },
];

function runTool(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case "read_file":
      return readFileSync(String(args.path), "utf8");
    default:
      return `No such tool: ${name}`;
  }
}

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
      console.log(`  [tool] ${name} ${argsJson}`);
      let result: string;
      try {
        result = runTool(name, JSON.parse(argsJson || "{}"));
      } catch (err) {
        // Hand failures to the model as a result, not as a crash — it can recover.
        result = `Error: ${(err as Error).message}`;
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }
  return `Stopped after ${MAX_TURNS} turns.`;
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log(`agent-from-scratch ep02 — ${MODEL}. Ctrl+C to quit.`);

while (true) {
  const line = (await rl.question("\nyou> ")).trim();
  if (!line) continue;

  messages.push({ role: "user", content: line });
  console.log("\nmodel> " + (await runAgent()));
}
