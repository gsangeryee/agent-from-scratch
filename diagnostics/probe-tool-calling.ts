/**
 * Probe: does an OpenAI-compatible endpoint survive a multi-round tool-calling loop?
 *
 * This is NOT teaching code. The 100-line budget and the "readability first" rule
 * in AGENTS.md do not apply here — this file never appears on stream.
 * Its only job is to answer one question before we commit Season 1 to a provider:
 *
 *   can this model drive EP02 and EP03 live, three takes in a row, without falling over?
 *
 * Usage:
 *   PROBE_API_KEY=sk-... npx tsx diagnostics/probe-tool-calling.ts
 *
 * Env:
 *   PROBE_API_KEY   (required; falls back to DEEPSEEK_API_KEY)
 *   PROBE_BASE_URL  default https://api.deepseek.com/v1
 *   PROBE_MODEL     default deepseek-chat
 *   PROBE_RUNS      default 3          -- agents are non-deterministic; one pass proves nothing
 *   PROBE_VERBOSE   1 to dump every request/response
 */

const API_KEY = process.env.PROBE_API_KEY ?? process.env.DEEPSEEK_API_KEY ?? "";
const BASE_URL = process.env.PROBE_BASE_URL ?? "https://api.deepseek.com/v1";
const MODEL = process.env.PROBE_MODEL ?? "deepseek-chat";
const RUNS = Number(process.env.PROBE_RUNS ?? 3);
const VERBOSE = process.env.PROBE_VERBOSE === "1";
const MAX_ROUNDS = 8;

if (!API_KEY) {
  console.error("PROBE_API_KEY (or DEEPSEEK_API_KEY) is not set.");
  process.exit(1);
}

// ---------------------------------------------------------------- fake workspace

const FILES: Record<string, string> = {
  "notes.txt": [
    "本週待辦",
    "buy coffee beans",
    "直播前要記得檢查麥克風增益",
    "回覆贊助信",
  ].join("\n"),
  "config.json": '{ "theme": "dark", "fontSize": 14 }',
  "README.md": "# demo project\n\nnothing to see here.",
  "locked.bin": "<<UNREADABLE>>",
};

type ToolResult = { ok: boolean; content: string };

function runTool(name: string, argsRaw: string): ToolResult {
  let args: Record<string, unknown>;
  try {
    args = JSON.parse(argsRaw || "{}");
  } catch {
    return { ok: false, content: `ERROR: arguments were not valid JSON: ${argsRaw}` };
  }

  if (name === "list_files") {
    return { ok: true, content: Object.keys(FILES).join("\n") };
  }
  if (name === "read_file") {
    const path = String(args.path ?? "");
    if (!(path in FILES)) {
      return { ok: false, content: `ERROR: no such file: ${path}. Available: ${Object.keys(FILES).join(", ")}` };
    }
    if (path === "locked.bin") {
      return { ok: false, content: "ERROR: locked.bin is not readable as text. Try a different file." };
    }
    return { ok: true, content: FILES[path]! };
  }
  return { ok: false, content: `ERROR: unknown tool: ${name}` };
}

const TOOLS = [
  {
    type: "function",
    function: {
      name: "list_files",
      description: "List every file in the current project directory.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read the full text content of one file. Call list_files first if you do not know the filename.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Path of the file to read." } },
        required: ["path"],
      },
    },
  },
];

// ---------------------------------------------------------------- the loop under test

type Trace = {
  rounds: number;
  toolCalls: { round: number; name: string; args: string; id: string }[];
  maxCallsInOneReply: number;
  finishReasons: string[];
  argsAlwaysString: boolean;
  everyCallHadId: boolean;
  finalText: string;
  error?: string;
};

async function runLoop(userPrompt: string): Promise<Trace> {
  const messages: any[] = [{ role: "user", content: userPrompt }];
  const trace: Trace = {
    rounds: 0,
    toolCalls: [],
    maxCallsInOneReply: 0,
    finishReasons: [],
    argsAlwaysString: true,
    everyCallHadId: true,
    finalText: "",
  };

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    trace.rounds = round;
    const body = { model: MODEL, messages, tools: TOOLS, tool_choice: "auto" };
    if (VERBOSE) console.log(`\n>>> request (round ${round})\n` + JSON.stringify(body, null, 2));

    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify(body),
    });
    const json: any = await res.json();
    if (VERBOSE) console.log(`\n<<< response (round ${round})\n` + JSON.stringify(json, null, 2));
    if (!res.ok) {
      trace.error = `HTTP ${res.status}: ${JSON.stringify(json)}`;
      return trace;
    }

    const choice = json.choices?.[0];
    if (!choice) {
      trace.error = `no choices in response: ${JSON.stringify(json)}`;
      return trace;
    }
    trace.finishReasons.push(String(choice.finish_reason));

    const reply = choice.message;
    messages.push(reply); // the assistant turn must go back in, tool_calls and all

    const calls = reply.tool_calls ?? [];
    if (calls.length === 0) {
      trace.finalText = String(reply.content ?? "");
      return trace;
    }

    trace.maxCallsInOneReply = Math.max(trace.maxCallsInOneReply, calls.length);
    for (const call of calls) {
      const name = call.function?.name ?? "";
      const argsRaw = call.function?.arguments;
      if (typeof argsRaw !== "string") trace.argsAlwaysString = false;
      if (!call.id) trace.everyCallHadId = false;

      const args = typeof argsRaw === "string" ? argsRaw : JSON.stringify(argsRaw ?? {});
      trace.toolCalls.push({ round, name, args, id: String(call.id ?? "") });

      const result = runTool(name, args);
      messages.push({ role: "tool", tool_call_id: call.id, content: result.content });
      process.stdout.write(`    [${round}] ${name}(${args.slice(0, 60)}) -> ${result.ok ? "ok" : "ERR"}\n`);
    }
  }

  trace.error = `did not terminate within ${MAX_ROUNDS} rounds`;
  return trace;
}

// ---------------------------------------------------------------- scenarios

type Scenario = {
  id: string;
  what: string;
  why: string;
  prompt: string;
  check: (t: Trace) => { pass: boolean; note: string };
};

const SCENARIOS: Scenario[] = [
  {
    id: "S1-chain",
    what: "多輪串接：list -> read -> 回答",
    why: "EP02/EP03 的整個演示都靠這個。斷在這裡直播就崩了",
    prompt:
      "這個專案裡有哪些檔案？找出其中提到「直播」的那一個檔案，然後告訴我它的第三行寫的是什麼。",
    check: (t) => {
      if (t.error) return { pass: false, note: t.error };
      const listed = t.toolCalls.some((c) => c.name === "list_files");
      const readNotes = t.toolCalls.some((c) => c.name === "read_file" && c.args.includes("notes.txt"));
      const answered = t.finalText.includes("麥克風") || t.finalText.includes("麦克风");
      if (!listed) return { pass: false, note: "沒有先呼叫 list_files，直接猜檔名" };
      if (!readNotes) return { pass: false, note: "沒有讀到 notes.txt" };
      if (!answered) return { pass: false, note: `讀到了但答錯，最終回覆：${t.finalText.slice(0, 80)}` };
      return { pass: true, note: `${t.rounds} 輪、${t.toolCalls.length} 次工具呼叫` };
    },
  },
  {
    id: "S2-parallel",
    what: "單一回覆內發出多個 tool_calls",
    why: "EP02 翻車點 #4。若模型從不併發，那一段教學就要改寫",
    prompt: "請同時讀取 config.json 和 README.md，然後用一句話比較這兩個檔案。",
    check: (t) => {
      if (t.error) return { pass: false, note: t.error };
      const both =
        t.toolCalls.some((c) => c.args.includes("config.json")) &&
        t.toolCalls.some((c) => c.args.includes("README.md"));
      if (!both) return { pass: false, note: "沒有兩個檔案都讀到" };
      return {
        pass: true,
        note:
          t.maxCallsInOneReply > 1
            ? `會併發，單次最多 ${t.maxCallsInOneReply} 個 tool_call`
            : "只會序列呼叫（不算失敗，但 EP02 併發那段要改寫）",
      };
    },
  },
  {
    id: "S3-recover",
    what: "工具回錯誤後能否自行恢復",
    why: "EP03 的 edit 唯一性、EP04 的權限拒絕，都靠模型讀懂錯誤訊息後換一條路",
    prompt: "請讀取 locked.bin 並告訴我內容；如果讀不到，就改讀 README.md 並告訴我它的標題。",
    check: (t) => {
      if (t.error) return { pass: false, note: t.error };
      const tried = t.toolCalls.some((c) => c.args.includes("locked.bin"));
      const recovered = t.toolCalls.some((c) => c.args.includes("README.md"));
      if (!tried) return { pass: false, note: "沒有嘗試 locked.bin" };
      if (!recovered) return { pass: false, note: "碰到錯誤後沒有改讀 README.md" };
      return { pass: true, note: "讀到錯誤訊息後自行換檔" };
    },
  },
];

// ---------------------------------------------------------------- driver

const results: Record<string, { pass: number; notes: string[] }> = {};
const wire = { argsAlwaysString: true, everyCallHadId: true, finishReasons: new Set<string>() };

console.log(`probe: ${MODEL} @ ${BASE_URL}  (${RUNS} runs per scenario)\n`);

for (const s of SCENARIOS) {
  results[s.id] = { pass: 0, notes: [] };
  console.log(`── ${s.id}  ${s.what}`);
  for (let run = 1; run <= RUNS; run++) {
    console.log(`  run ${run}/${RUNS}`);
    let trace: Trace;
    try {
      trace = await runLoop(s.prompt);
    } catch (e) {
      trace = {
        rounds: 0, toolCalls: [], maxCallsInOneReply: 0, finishReasons: [],
        argsAlwaysString: true, everyCallHadId: true, finalText: "",
        error: `threw: ${e instanceof Error ? e.message : String(e)}`,
      };
    }
    if (!trace.argsAlwaysString) wire.argsAlwaysString = false;
    if (!trace.everyCallHadId) wire.everyCallHadId = false;
    trace.finishReasons.forEach((r) => wire.finishReasons.add(r));

    const { pass, note } = s.check(trace);
    if (pass) results[s.id]!.pass++;
    results[s.id]!.notes.push(note);
    console.log(`    ${pass ? "PASS" : "FAIL"} — ${note}\n`);
  }
}

console.log("\n══════════════ 結果 ══════════════\n");
for (const s of SCENARIOS) {
  const r = results[s.id]!;
  const verdict = r.pass === RUNS ? "PASS" : r.pass === 0 ? "FAIL" : "FLAKY";
  console.log(`${verdict.padEnd(6)} ${s.id.padEnd(12)} ${r.pass}/${RUNS}   ${s.what}`);
  console.log(`       ${s.why}`);
  [...new Set(r.notes)].forEach((n) => console.log(`       · ${n}`));
  console.log();
}

console.log("線格式觀察（決定 EP02 文件怎麼寫）：");
console.log(`  function.arguments 一律是字串：${wire.argsAlwaysString ? "是" : "否 ← 與 OpenAI 規格不符，要在文件裡註明"}`);
console.log(`  每個 tool_call 都有 id：      ${wire.everyCallHadId ? "是" : "否 ← tool_call_id 配對會出問題"}`);
console.log(`  出現過的 finish_reason：      ${[...wire.finishReasons].join(", ")}`);

const allPass = SCENARIOS.every((s) => results[s.id]!.pass === RUNS);
const s1 = results["S1-chain"]!.pass;
console.log(
  `\n判定：${
    allPass
      ? "GO — 可以把第一季押在這個模型上"
      : s1 === RUNS
        ? "GO（有保留）— 主線串接穩定，但有場景不過，見上方逐項說明"
        : "NO-GO — 多輪串接本身就不穩，EP02/EP03 無法直播"
  }`,
);
