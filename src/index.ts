// EP02 — the agent loop. One tool, and the while that turns a chatbot into an agent.
import { createInterface } from "node:readline/promises";
import { readFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";

const API_KEY = process.env.ANTHROPIC_API_KEY ?? "";
if (!API_KEY) {
  console.error("ANTHROPIC_API_KEY is not set. See README.md.");
  process.exit(1);
}

const MODEL = "claude-sonnet-5";
const MAX_TURNS = 10; // A runaway loop costs real money. Two brakes: this and stop_reason.

const client = new Anthropic({ apiKey: API_KEY });
const messages: Anthropic.MessageParam[] = [];

const tools: Anthropic.Tool[] = [
  {
    name: "read_file",
    // The description is the model's manual, not a comment for humans.
    description: "Read a UTF-8 text file from disk. Use this whenever you need the actual contents of a file instead of guessing.",
    input_schema: {
      type: "object",
      properties: { path: { type: "string", description: "Path to the file, relative to the current directory." } },
      required: ["path"],
    },
  },
];

function runTool(name: string, input: unknown): string {
  const { path } = input as { path: string };
  switch (name) {
    case "read_file":
      return readFileSync(path, "utf8");
    default:
      return `No such tool: ${name}`;
  }
}

// The agent loop: ask → did it want a tool? → run it → hand the result back → ask again.
async function runAgent(): Promise<string> {
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const reply = await client.messages.create({ model: MODEL, max_tokens: 1024, tools, messages });

    // Push the assistant turn *before* the results, or the model can't see what it asked for
    // and will request the same tool forever.
    messages.push({ role: "assistant", content: reply.content });

    if (reply.stop_reason !== "tool_use") {
      return reply.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    }

    // A single turn can ask for several tools. All results go back in ONE user message.
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of reply.content) {
      if (block.type !== "tool_use") continue;
      console.log(`  [tool] ${block.name} ${JSON.stringify(block.input)}`);
      try {
        results.push({ type: "tool_result", tool_use_id: block.id, content: runTool(block.name, block.input) });
      } catch (err) {
        // Hand failures to the model as a result, not as a crash — it can recover.
        results.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: `Error: ${(err as Error).message}`,
          is_error: true,
        });
      }
    }
    messages.push({ role: "user", content: results });
  }
  return `Stopped after ${MAX_TURNS} turns.`;
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log(`agent-from-scratch ep02 — ${MODEL}. Ctrl+C to quit.`);

while (true) {
  const line = (await rl.question("\nyou> ")).trim();
  if (!line) continue;

  messages.push({ role: "user", content: line });
  console.log("\nclaude> " + (await runAgent()));
}
