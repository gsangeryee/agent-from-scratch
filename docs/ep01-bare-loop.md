# EP01 · 裸迴圈：這還不是 Agent

---

## 1. 這一集的目標

**跑通一次 Anthropic Messages API 呼叫，並用一個 `messages` 陣列把多輪對話串起來。**

---

## 2. 所屬直播場次

**第一場（上半）**，約 50 分鐘。

下半接 EP02。這一集**不能單獨收尾一場直播**——它的結論是「它還不是一個 agent」，
單獨結束等於把觀眾留在半空中。詳見 [curriculum-s1.md](curriculum-s1.md) 的場次拆分原則。

---

## 3. 觀眾到手的東西

一個能跑的終端機聊天程式：

```bash
npm install
export ANTHROPIC_API_KEY=sk-ant-...
npx tsx src/index.ts
```

```
agent-from-scratch ep01 — claude-sonnet-5. Ctrl+C to quit.

you> 你好

claude> 你好！有什麼我可以幫忙的嗎？

you> 我剛剛跟你說了什麼？

claude> 你剛剛跟我說了「你好」。
```

以及一個開關，讓他們看見線路上真正跑的是什麼：

```bash
DEBUG=1 npx tsx src/index.ts
```

**這一集結束時，觀眾手上的東西只會說話，不會做事。** 這是刻意的。

---

## 4. 程式碼增量

| 檔案 | 動作 | 行數預算 |
|---|---|---|
| `src/index.ts` | 新建 | **≤ 60 行** |
| `package.json` / `tsconfig.json` / `.env.example` / `.gitignore` | 新建 | 不計入 |

實際：**51 行**。

### 這一集刻意不做的事

| 不做 | 為什麼 |
|---|---|
| 不用 `@anthropic-ai/sdk` | 這一集的教學重點就是讓觀眾看到線上的原始 JSON。SDK 會把它包起來。EP02 才換 SDK。 |
| 不用串流 | 串流解析會淹沒教學重點。第一季全程非串流。 |
| 不用 `dotenv` | 少一個依賴。`export` 或 `node --env-file` 就夠了。 |
| 不做錯誤重試 / 超時 | 可讀性優先。見 `AGENTS.md`。 |
| 不做工具 | 那是下一集，也是整個連載的爆點。 |

### 程式碼的三個部分

```
1. 設定           API key、DEBUG 開關、模型名稱          ~10 行
2. callClaude()   裸 fetch 打 /v1/messages               ~20 行
3. REPL           讀 stdin → push → 呼叫 → push → 印     ~15 行
```

`messages` 是一個 module 層級的陣列。**整個第一季，這個陣列就是 agent 的全部記憶。**

---

## 5. 理念錨點

**時長預算：3–5 分鐘。不要超。**

### 要講的那一件事

**workflow 和 agent 的分界在哪裡。**

- **workflow**：路徑是人事先寫死的。第一步呼叫 A，拿到結果餵給 B，再判斷走 C 還是 D。
  控制流在**你的程式碼**裡。
- **agent**：模型自己決定下一步做什麼、要不要用工具、用哪一個、什麼時候停。
  控制流在**模型**手上，你的程式碼只是執行它的決定。

**來源**：Anthropic《Building Effective Agents》（見 [references.md](references.md)）。

### 為什麼這一集只講這一件事

因為這一集的收尾是那句「**它還不是一個 agent**」。
觀眾必須先有這個分界的概念，那句話才有分量——否則聽起來只是在賣關子。

**其他理念全部延後。** 不要在這裡提 ReAct、不要提工具設計、不要提上下文工程。
EP01 的理念配額只有一格，用在分界上。

### 順帶帶過（不超過 30 秒）

「從最簡單的做起」也是這篇文章的建議：先確認你的任務真的需要 agent，
很多時候一個 workflow 就夠了，而且更便宜、更可預測。

---

## 6. 教學錨點

**把原始的 request / response JSON 打在螢幕上。**

這是整集唯一要讓人開竅的點。開 `DEBUG=1`，讓觀眾親眼看到：

**送出去的東西**：

```json
{
  "model": "claude-sonnet-5",
  "max_tokens": 1024,
  "messages": [
    { "role": "user", "content": "你好" }
  ]
}
```

**收回來的東西**：

```json
{
  "id": "msg_...",
  "type": "message",
  "role": "assistant",
  "content": [ { "type": "text", "text": "你好！..." } ],
  "stop_reason": "end_turn",
  "usage": { "input_tokens": ..., "output_tokens": ... }
}
```

三個要讓觀眾記住的事實：

1. **這是一個無狀態的 HTTP 請求。** 伺服器不記得你是誰。「記憶」完全來自你每次重新送上去的那個 `messages` 陣列。
2. **`content` 是一個陣列，不是字串。** 現在裡面只有 `text` block——下一集會多出別的型別，這個伏筆現在埋下。
3. **`stop_reason` 現在永遠是 `end_turn`。** 下一集它會變。

用一句話收掉：**它只會說話，不會做事。**

---

## 7. 直播演示腳本

### 段落一：先讓它跑起來（約 15 分鐘）

1. 空資料夾開始，`npm init`、裝五個依賴、`tsconfig.json`
2. **從 `fetch` 那一段開始寫**，寫死一句 `"你好"`，先不做 REPL
3. `npx tsx src/index.ts` —— 第一次拿到回應。**這是本集第一個小高潮，停一下讓它落地。**

### 段落二：DEBUG 開關，逐欄位講（約 12 分鐘）

4. 加上 `DEBUG` 開關（三行）
5. `DEBUG=1` 跑一輪，**逐欄位講 request body**：`model`、`max_tokens`、`messages`、`role`
6. 再講 response body：`content` 是陣列、`stop_reason`、`usage`
7. **提問觀眾**：「伺服器記得我們剛剛講過什麼嗎？」——引出下一段

### 段落三：多輪對話與 messages 陣列（約 12 分鐘）

8. 加上 REPL 迴圈
9. **故意先不 append assistant 的回覆**，聊兩輪，展示模型失憶
10. 補上那一行 `messages.push({ role: "assistant", ... })`，再聊一次，記憶回來了
11. 關掉 debug 正常聊三輪，**在旁邊同步把 `messages` 陣列畫在白板上**，一輪長兩格

> 第 9 步是刻意製造的 bug。這比直接寫對更有教學價值——這個錯誤是真實世界裡最高頻的。

### 段落四：理念與收尾（約 8 分鐘）

12. 講 workflow vs agent 的分界（3–5 分鐘，見上）
13. 回到螢幕：「所以這是哪一種？」——是 workflow，路徑是我們寫死的
14. **收尾鉤子**：「下一集只加一個工具，它就會變成 agent。而且不到一百行。」

---

## 8. 常見翻車點

| 症狀 | 原因 | 怎麼講 |
|---|---|---|
| `ANTHROPIC_API_KEY is not set` | 環境變數沒讀到。最常見是 `.env` 建好了但沒 export，以為程式會自己讀 | 直播上一定要示範一次。強調第一季不引 `dotenv`，所以 `.env` 只是給人看的範本，要 `export` 或 `--env-file=.env` |
| `fetch is not defined` | Node 版本低於 18 / 低於 22 | 開場先 `node -v`。這個專案要求 Node 22+ |
| `401 authentication_error` | key 貼錯、貼到多餘的空白或引號 | 用 `echo ${#ANTHROPIC_API_KEY}` 看長度，不要直接印 key |
| 模型每一輪都失憶 | **忘了把 assistant 的回覆 append 回 `messages`** | 這是本集最重要的翻車點，第 9 步刻意演一次 |
| `400 invalid_request_error` 說 messages 順序不對 | 連續兩個 `user` role，通常是上一題的副作用 | 講清楚 `messages` 必須 user / assistant 交替 |
| 想改成串流結果卡住 | 觀眾自己去加 `stream: true` | 直說：第一季全程非串流，串流解析會蓋掉教學重點 |
| `json.content` 是 undefined | HTTP 錯誤時 body 是 `{ error: ... }`，沒有 `content` | 程式碼裡有 `if (!res.ok) throw`，帶觀眾看一下為什麼要放在那個位置 |

---

## 收尾那句話

> 這一百多個字元的 JSON 來回，就是所有 AI Agent 的底層。
> 但你現在做的還不是 agent——路徑是我們寫死的，它只會說話，不會做事。
> **下一集，我們只加一個工具。然後你會發現，agent 的本質就是一個 while 迴圈。**
