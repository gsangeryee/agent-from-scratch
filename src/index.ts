// EP05 — same loop; every message is now written to disk as it happens.
import { createInterface } from "node:readline/promises";
import Anthropic from "@anthropic-ai/sdk";
import { tools, runTool } from "./tools.js";
import { checkPermission, describe, type Mode } from "./permissions.js";
import { append, load, replay, newSessionId, sessionPath } from "./session.js";

const API_KEY = process.env.ANTHROPIC_API_KEY ?? "";
if (!API_KEY) {
  console.error("ANTHROPIC_API_KEY is not set. See README.md.");
  process.exit(1);
}

const MODEL = "claude-sonnet-5";
// --mode=ask|allowlist|denylist|auto
const MODE = (process.argv.find((a) => a.startsWith("--mode="))?.split("=")[1] ?? "ask") as Mode;
const MAX_TURNS = 10;

const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
if (flag("replay")) {
  replay(flag("replay")!);
  process.exit(0);
}
const SESSION = flag("resume") ?? newSessionId(); // A runaway loop costs real money. Two brakes: this and stop_reason.

const rl = createInterface({ input: process.stdin, output: process.stdout });
const client = new Anthropic({ apiKey: API_KEY });
const messages: Anthropic.MessageParam[] = flag("resume") ? load(SESSION) : [];

// Every message goes to memory and to disk in the same breath, so the two
// can never disagree — that is the whole trick.
function remember(message: Anthropic.MessageParam): void {
  messages.push(message);
  append(SESSION, message);
}

// The agent loop: ask → did it want a tool? → run it → hand the result back → ask again.
async function runAgent(): Promise<string> {
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const reply = await client.messages.create({ model: MODEL, max_tokens: 1024, tools, messages });

    // Push the assistant turn *before* the results, or the model can't see what it asked for
    // and will request the same tool forever.
    remember({ role: "assistant", content: reply.content });

    if (reply.stop_reason !== "tool_use") {
      return reply.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    }

    // A single turn can ask for several tools. All results go back in ONE user message.
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of reply.content) {
      if (block.type !== "tool_use") continue;
      console.log(`  [tool] ${describe(block.name, block.input)}`);

      // The one and only checkpoint. Denial is reported back to the model as a
      // result, not skipped silently — it can then try another way.
      const denied = await checkPermission(MODE, block.name, block.input, rl);
      if (denied) {
        console.log(`  [denied] ${block.name}`);
        results.push({ type: "tool_result", tool_use_id: block.id, content: denied, is_error: true });
        continue;
      }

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
    remember({ role: "user", content: results });
  }
  return `Stopped after ${MAX_TURNS} turns.`;
}

console.log(`agent-from-scratch ep05 — ${MODEL} [mode: ${MODE}]`);
console.log(`session: ${sessionPath(SESSION)}${flag("resume") ? ` (resumed, ${messages.length} messages)` : ""}`);

while (true) {
  const line = (await rl.question("\nyou> ")).trim();
  if (!line) continue;

  remember({ role: "user", content: line });
  console.log("\nclaude> " + (await runAgent()));
}
