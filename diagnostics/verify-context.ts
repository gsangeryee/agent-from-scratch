import { strict as assert } from "node:assert";
import { selectContext } from "../src/context.js";

const messages = [
  { role: "user", content: "Read package.json and remember the package name." },
  { role: "assistant", content: null, tool_calls: [{ id: "call_1", function: { name: "read_file" } }] },
  { role: "tool", tool_call_id: "call_1", content: '{"name":"agent-from-scratch"}' },
  { role: "assistant", content: "The package name is agent-from-scratch." },
  { role: "user", content: "The database is SQLite." },
  { role: "assistant", content: "Noted." },
  { role: "user", content: "Use a blue theme." },
  { role: "assistant", content: "Noted." },
  { role: "user", content: "Run tests with npm test." },
  { role: "assistant", content: "Noted." },
  { role: "user", content: "What package name did you read from package.json?" },
];

const naive = messages.slice(-9);
const selected = selectContext(messages, 4);
const relevant = selected.some((message) => message.content?.includes("agent-from-scratch"));
const call = selected.find((message) => message.role === "assistant" && message.tool_calls?.length);
const result = selected.find((message) => message.role === "tool" && message.tool_call_id === call?.tool_calls?.[0]?.id);

assert.equal(naive[0]?.role, "tool");
assert.equal(relevant, true);
assert.ok(call && result);
assert.equal(selected.some((message) => message.content?.includes("SQLite")), false);

const chinese = [
  { role: "user", content: "資料庫使用 SQLite。" },
  { role: "assistant", content: "記住了。" },
  { role: "user", content: "介面使用藍色。" },
  { role: "assistant", content: "記住了。" },
  { role: "user", content: "測試命令是 npm test。" },
  { role: "assistant", content: "記住了。" },
  { role: "user", content: "我之前說資料庫使用什麼？" },
];
assert.equal(selectContext(chinese, 2).some((message) => message.content.includes("SQLite")), true);

console.log(`full=${messages.length}, naive=${naive.length}, naiveFirst=${naive[0]?.role}`);
console.log(`selected=${selected.length}, relevantOldTurn=${relevant}, toolPairIntact=${Boolean(call && result)}`);
console.log("chineseBigramRetrieval=true");
