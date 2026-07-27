// EP01 — the bare loop. No SDK, no tools: just fetch and a growing messages array.
import { createInterface } from "node:readline/promises";

const API_KEY = process.env.ANTHROPIC_API_KEY ?? "";
if (!API_KEY) {
  console.error("ANTHROPIC_API_KEY is not set. See README.md.");
  process.exit(1);
}

const DEBUG = process.env.DEBUG === "1";
const MODEL = "claude-sonnet-5";

type Message = { role: "user" | "assistant"; content: string };
const messages: Message[] = [];

async function callClaude(): Promise<string> {
  const body = { model: MODEL, max_tokens: 1024, messages };
  if (DEBUG) console.log("\n--- request ---\n" + JSON.stringify(body, null, 2));

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });

  const json = (await res.json()) as { content: { text: string }[] };
  if (DEBUG) console.log("\n--- response ---\n" + JSON.stringify(json, null, 2));
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(json)}`);

  // The response content is a list of blocks. With no tools, every block is text.
  return json.content.map((block) => block.text).join("");
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log(`agent-from-scratch ep01 — ${MODEL}${DEBUG ? " [debug]" : ""}. Ctrl+C to quit.`);

while (true) {
  const line = (await rl.question("\nyou> ")).trim();
  if (!line) continue;

  messages.push({ role: "user", content: line });
  const reply = await callClaude();
  // Append the reply too, or the model starts every turn with amnesia.
  messages.push({ role: "assistant", content: reply });

  console.log("\nclaude> " + reply);
}
