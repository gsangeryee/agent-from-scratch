# EP01 · 裸迴圈：這還不是 Agent

> 對應程式碼：tag `ep01`
> 直播場次安排、演示腳本與口播，見內容倉
> `YouTubeStudio/05_Live/05-Agent-From-Scratch-Live/episodes/EP01/`

---

## 1. 這一集的目標

**跑通一次 OpenAI 相容的 `/v1/chat/completions` 呼叫，並用一個 `messages` 陣列把多輪對話串起來。**

---

## 2. 觀眾到手的東西

一個能跑的終端機聊天程式：

```bash
npm install
export API_KEY=sk-...
npx tsx src/index.ts
```

```
agent-from-scratch ep01 — deepseek-v4-flash. Ctrl+C to quit.

you> 你好

model> 你好！有什麼我可以幫忙的嗎？

you> 我剛剛跟你說了什麼？

model> 你剛剛跟我說了「你好」。
```

以及一個開關，讓他們看見線路上真正跑的是什麼：

```bash
DEBUG=1 npx tsx src/index.ts
```

**這一集結束時，觀眾手上的東西只會說話，不會做事。** 這是刻意的。

---

## 3. 程式碼增量

| 檔案 | 動作 | 行數預算 |
|---|---|---|
| `src/index.ts` | 新建 | **≤ 60 行** |
| `package.json` / `tsconfig.json` / `.env.example` / `.gitignore` | 新建 | 不計入 |

實際：**49 行**。

### 這一集刻意不做的事

| 不做 | 為什麼 |
|---|---|
| 不用任何供應商 SDK | 這一集的教學重點就是讓觀眾看到線上的原始 JSON。SDK 會把它包起來。**第一季整季都不用**——見 `AGENTS.md`。 |
| 不用串流 | 串流解析會淹沒教學重點。第一季全程非串流。 |
| 不用 `dotenv` | 少一個依賴。`export` 或 `node --env-file` 就夠了。 |
| 不做錯誤重試 / 超時 | 可讀性優先。見 `AGENTS.md`。 |
| 不做工具 | 那是下一集，也是整個連載的爆點。 |

### 程式碼的三個部分

```
1. 設定           API key、BASE_URL、MODEL、DEBUG 開關    ~12 行
2. callModel()    裸 fetch 打 /v1/chat/completions       ~18 行
3. REPL           讀 stdin → push → 呼叫 → push → 印     ~15 行
```

`messages` 是一個 module 層級的陣列。**整個第一季，這個陣列就是 agent 的全部記憶。**

---

## 4. 理念錨點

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

### 補充

「從最簡單的做起」也是這篇文章的建議：先確認你的任務真的需要 agent，
很多時候一個 workflow 就夠了，而且更便宜、更可預測。

---

## 5. 教學錨點

**把原始的 request / response JSON 打在螢幕上。**

這是整集唯一要讓人開竅的點。開 `DEBUG=1`，就能看到：

**送出去的東西**：

```json
{
  "model": "deepseek-v4-flash",
  "messages": [
    { "role": "user", "content": "你好" }
  ]
}
```

**收回來的東西**（實測擷取，非照規格編造）：

```json
{
  "id": "d81b22b0-...",
  "object": "chat.completion",
  "model": "deepseek-v4-flash",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "你好！很高兴见到你。有什么我可以帮你的吗？😊",
        "reasoning_content": "We need answer in Chinese..."
      },
      "finish_reason": "stop"
    }
  ],
  "usage": { "prompt_tokens": 84, "completion_tokens": 47, "total_tokens": 131 }
}
```

三個要記住的事實：

1. **這是一個無狀態的 HTTP 請求。** 伺服器不記得你是誰。「記憶」完全來自你每次重新送上去的那個 `messages` 陣列。
2. **回覆包在 `choices[0].message` 裡。** 現在 `content` 就是一個字串——下一集它會變成 `null`，
   而真正的內容會跑到旁邊一個叫 `tool_calls` 的欄位去。這個伏筆現在埋下。
3. **`finish_reason` 現在永遠是 `stop`。** 下一集它會變成 `tool_calls`。

### 順帶提一句：`reasoning_content`

DeepSeek 這類推理模型會多回一個 `reasoning_content`，裝的是它的思考過程。
**這不是 OpenAI 規格的一部分**，換成別的模型可能沒有。

我們的程式完全不理它——只讀 `choices[0].message.content`。
提這件事只是為了讓觀眾知道：**線上真實跑的東西，永遠可能比規格多。**
（30 秒帶過，不要展開講推理模型。）

一句話收掉：**它只會說話，不會做事。**

---

## 6. 常見翻車點

| 症狀 | 原因 | 說明 |
|---|---|---|
| `API_KEY is not set` | 環境變數沒讀到。最常見是 `.env` 建好了但沒 export，以為程式會自己讀 | 第一季不引 `dotenv`，所以 `.env` 只是給人看的範本，要 `export` 或 `--env-file=.env` |
| `fetch is not defined` | Node 版本低於 18 / 低於 22 | 先 `node -v`。這個專案要求 Node 22+ |
| `401 authentication_error` | key 貼錯、貼到多餘的空白或引號 | 用 `echo ${#API_KEY}` 看長度，不要直接印 key |
| 模型每一輪都失憶 | **忘了把 assistant 的回覆 append 回 `messages`** | 本集最重要的翻車點，也是真實世界裡最高頻的錯誤 |
| `400 invalid_request_error` 說 messages 順序不對 | 連續兩個 `user` role，通常是上一題的副作用 | `messages` 必須 user / assistant 交替 |
| 想改成串流結果卡住 | 自己加了 `stream: true` | 第一季全程非串流，串流解析會蓋掉教學重點 |
| `json.content` 是 undefined | HTTP 錯誤時 body 是 `{ error: ... }`，沒有 `content` | 程式碼裡有 `if (!res.ok) throw`，注意它放的位置 |
