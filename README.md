# agent-from-scratch

教學長影片系列《從零手寫 AI Agent》的配套程式碼庫。

不使用任何 agent 框架。第一季《Agent Harness：Loop・Tools・Context・Control》從一個裸的 `fetch` 開始，
依序建立 agent loop、工具介面、控制機制與上下文管理。

目前程式碼與 tag 完成到 EP06：EP05 保留完整 Session，EP06 再依當前任務挑選要送進模型的完整 turn。
Agent Loop、Tool Interface、Context Management、Control Mechanisms 四個必要要素至此都有可執行的最小實現，
整體符合本系列採用的 **agent harness** 定義；這仍是教材，不是生產級 harness。

> ⚠️ 這個程式碼庫以**可讀性**為目標，不是生產級實現。
> 它刻意省略了錯誤處理、重試、超時、串流、併發控制等等在真實產品裡必要的東西。
> 請不要直接拿去跑生產環境。

---

## 環境要求

- Node.js 22 以上（需要全域 `fetch`）
- 一組 API key。預設用 DeepSeek，但任何 OpenAI 相容端點都可以——見下方「換一個模型」

## 安裝與執行

```bash
npm install
export API_KEY=sk-...
npx tsx src/index.ts
```

### 換一個模型

這個專案講的是 **OpenAI 相容**的線格式（`/v1/chat/completions`），
所以換供應商只是換一個環境變數：

```bash
# DeepSeek（預設）
export BASE_URL=https://api.deepseek.com/v1  MODEL=deepseek-v4-flash

# OpenAI
export BASE_URL=https://api.openai.com/v1    MODEL=gpt-5.2

# 本機 Ollama，不用 key
export BASE_URL=http://localhost:11434/v1    MODEL=qwen3
```

DeepSeek、OpenAI、Groq、Together、Qwen、Kimi、GLM 以及本機的 Ollama／vLLM
講的都是同一套格式。選型依據與實測記錄見 [docs/references.md](docs/references.md)。

想看送出去的原始 request / response JSON：

```bash
DEBUG=1 npx tsx src/index.ts
```

不想每次 `export`，可以複製 `.env.example` 成 `.env`，然後用 Node 內建的 `--env-file`：

```bash
npx tsx --env-file=.env src/index.ts
```

（第一季刻意不引入 `dotenv`——少一個依賴，多一分可讀性。）

---

## 如何跳到任意一集

這個 repo 是**單一演進程式碼庫**，不是每集一個資料夾。
每一集結束都打了一個 git tag，直接 checkout 就能跳到那一集的起點：

```bash
git checkout ep02
```

回到最新進度：

```bash
git checkout main
```

> ⚠️ **tag 裡的 `README.md` 與 `.env.example` 是當集的程式碼快照，不追溯修改。**
> 早期 tag（特別是 `ep01`）的 `.env.example` 仍寫 `ANTHROPIC_API_KEY`，
> `package-lock.json` 也還留著舊 SDK 的紀錄。**程式實際讀的是 `API_KEY`**：
>
> ```bash
> export API_KEY=sk-...
> ```
>
> checkout 任何一集之後，環境變數、安裝方式與執行指令一律以**本檔（主線 README）**為準，
> 不要照 tag 內的舊說明操作。

### 你可能會看到另一組 `anthropic/*` tag

第一季原本是照 Anthropic Messages API 寫的，後來整季改成 **OpenAI 相容格式**——
因為 `tool_calls` 是事實標準，DeepSeek、OpenAI、Groq 到本機 Ollama 都講這一套，
而 Anthropic 的 `tool_use` block 只有 Anthropic 自己用。
一個教「從零打造 harness」的連載，不該把觀眾鎖在單一供應商上。

舊版沒有刪，完整留在 `anthropic/ep01`–`anthropic/ep05` 與 `anthropic-season1` 分支。

**目前跟著影片學請用不帶前綴的 `ep01`–`ep06`。**
`anthropic/*` 只在你想對照兩種線格式的差異時才有用——
兩者的差異整理在 [docs/ep02-first-tool.md](docs/ep02-first-tool.md) 的翻車點小節。
選型的完整理由與實測記錄見 [docs/references.md](docs/references.md)。

---

## 第一季：Agent Harness：Loop・Tools・Context・Control（六集）

| 集 | 單集小標 | 對應 harness 要素 | 文件／狀態 |
|---|---|---|---|
| EP01 | Conversation State：少一筆就失憶 | 模型呼叫／對話狀態（前置） | [ep01-bare-loop.md](docs/ep01-bare-loop.md) |
| EP02 | Agent Loop：誰決定下一步？ | Agent Loop | [ep02-first-tool.md](docs/ep02-first-tool.md) |
| EP03 | Tool Interface：讓 Agent 真的動手 | Tool Interface | [ep03-four-tools.md](docs/ep03-four-tools.md) |
| EP04 | Control Mechanisms：會先問就安全嗎？ | Control Mechanisms | [ep04-permissions.md](docs/ep04-permissions.md) |
| EP05 | Session Persistence：關掉再開還能續接 | Context Management 的前置能力 | [ep05-persistence.md](docs/ep05-persistence.md) |
| EP06 | Context Management：Agent 該記住什麼、忘掉什麼？ | Context Management | [ep06-context-management.md](docs/ep06-context-management.md) |

完整教學大綱（含六集路線、理念注入原則與製作交接）：[docs/curriculum-s1.md](docs/curriculum-s1.md)

### EP06 的 Context Management 做了什麼

- JSONL 與 RAM 仍保留完整 transcript，resume／replay 不變；
- 每次 inference 前，以當前 user turn 與 tool observation 的詞項挑選舊 turn；
- 選取單位是完整 turn，不會拆開 assistant tool call 與 tool result；
- 預設只送當前 turn 加三個最相關的舊 turn，終端顯示 `context/full` message 數。

這是可讀的 lexical retrieval：英文／識別字用 token，漢字用 bigram。它不是模型摘要、embedding search、
精準 token budget 或供應商的 compaction endpoint；限制與驗證證據都寫在 EP06 文件裡。

---

## 一手資料

連載裡講的每一個觀念、引用的每一個數字，來源都列在 [docs/references.md](docs/references.md)。
只收官方工程文章、arXiv 論文、開源專案自己的文件——不引第三方部落格與聚合站。
