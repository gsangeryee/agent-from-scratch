// EP01 — the bare loop. No SDK, no tools: just fetch and a growing messages array.
import { createInterface } from "node:readline/promises";

const API_KEY = process.env.API_KEY ?? "";
if (!API_KEY) {
  console.error("API_KEY is not set. See README.md.");
  process.exit(1);
}

// Everything here speaks the OpenAI-compatible wire format, so changing provider
// is a BASE_URL change: DeepSeek, OpenAI, Groq, or a local Ollama all work.
const BASE_URL = process.env.BASE_URL ?? "https://api.deepseek.com/v1";
const MODEL = process.env.MODEL ?? "deepseek-v4-flash";
const DEBUG = process.env.DEBUG === "1";

type Message = { role: "user" | "assistant"; content: string };
const messages: Message[] = [];

async function callModel(): Promise<string> {
  const body = { model: MODEL, messages };
  if (DEBUG) console.log("\n--- request ---\n" + JSON.stringify(body, null, 2));

  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify(body),
  });

  const json = (await res.json()) as { choices: { message: { content: string } }[] };
  if (DEBUG) console.log("\n--- response ---\n" + JSON.stringify(json, null, 2));
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(json)}`);

  return json.choices[0]!.message.content;
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log(`agent-from-scratch ep01 — ${MODEL}${DEBUG ? " [debug]" : ""}. Ctrl+C to quit.`);

while (true) {
  const line = (await rl.question("\nyou> ")).trim();
  if (!line) continue;

  messages.push({ role: "user", content: line });
  const reply = await callModel();
  // Append the reply too, or the model starts every turn with amnesia.
  messages.push({ role: "assistant", content: reply });

  console.log("\nmodel> " + reply);
}
