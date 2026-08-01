# EP02 · 第一個工具：Agent 的本質是一個 while 迴圈 ⭐

> **這是整個連載的成敗點。**
> **100 行是硬指標。超了就砍功能，不要砍可讀性。**
>
> 對應程式碼：tag `ep02`
> 直播場次安排、演示腳本與口播，見內容倉
> `YouTubeStudio/05_Live/05-Agent-From-Scratch-Live/episodes/EP02/`

---

## 1. 這一集的目標

**加入一個 `read_file` 工具：處理 `tool_calls`、執行、把每個結果當成一則 `tool` 訊息塞回 `messages`、繼續迴圈，直到模型不再要求呼叫工具。**

---

## 2. 觀眾到手的東西

一個**真的會做事**的 agent：

```
you> 這個資料夾裡的 notes.txt 寫了什麼？我沒印象了

  [tool] read_file { path: "notes.txt" }

claude> notes.txt 裡寫的是你今天的三件待辦：⋯⋯
```

關鍵在於：**沒有人叫它讀檔案，它自己決定要讀。**

---

## 3. 程式碼增量

| 檔案 | 動作 | 行數預算 |
|---|---|---|
| `src/index.ts` | 改寫 | **總量 ≤ 100 行**（不是增量） |

**這一集仍然是裸 `fetch`。** 第一季整季都不引 SDK——見 `AGENTS.md`。

### 這一集的行數會很緊

裸 fetch 的代價全在手寫型別上：`tool_calls`、`tool` 訊息、`content` 可能是 `null`，
這些用 SDK 的話型別是現成的。**實際寫完剛好 100 行，卡在上限。**

這件事要在直播上講清楚，它是 EP03 拆檔案的伏筆：
**這個檔案已經滿了，再加任何東西都得先砍掉別的。**

### 增量的四個部分

```
1. 工具定義        type:"function" + name / description / parameters   ~14 行
2. 工具執行        一個 switch，目前只有一個 case            ~8 行
3. agent loop      while：呼叫 → 檢查 finish_reason →
                   逐個執行工具 → 各塞一則 tool 訊息 → 再呼叫  ~25 行
4. REPL            改成呼叫 agent loop 而不是直接呼叫 API    ~5 行
```

### 最可能超預算的地方（實作前先想好怎麼砍）

1. **手寫的 `Message` union 型別**——`user` / `assistant`（可能帶 `tool_calls`）/ `tool`（帶 `tool_call_id`）
   三種形狀。這是裸 fetch 最吃行數的地方，但也是觀眾唯一能看清線格式的地方。
2. **多個 `tool_calls` 的處理**——每個都要 push 一則獨立的 `tool` 訊息。用一個 `for` 就好，不要抽函式。
3. **工具執行的錯誤處理**——檔案不存在時要回一則 `tool` 訊息而不是 throw。一個 `try/catch` 就夠，不要做錯誤型別。

砍功能的優先順序：先砍工具輸出的截斷、再砍最大輪數的可設定性（寫死常數）、再砍 `[tool]` 的美化輸出。

---

## 4. 理念錨點

### 要講的那一件事

**ReAct 的 Thought / Action / Observation 結構，以及為什麼幾乎所有 agent harness 的迴圈都長這樣。**

- **Thought**：模型決定要做什麼（在我們的程式碼裡，就是回覆裡那個 `tool_calls` 陣列）
- **Action**：我們執行它（`switch` 裡的那一行）
- **Observation**：結果塞回去（那幾則 `role: "tool"` 訊息）
- 然後回到 Thought，直到不再需要行動

**來源**：

- ReAct 論文，arXiv 2210.03629
- OpenAI《Unrolling the Codex Agent Loop》

（見 [references.md](references.md)。）

### 順序很重要

**先看到自己寫的迴圈跑起來，再知道這個形狀有名字。**

顛倒過來就變成文獻課——同樣的內容，先講概念會讓人失去「原來我剛剛寫的就是它」的那一下。

### 可選補充

有一份對 70 個開源 agent 專案的統計顯示，60% 採用 Agent Loop 模式。
（arXiv 2604.11378，見 [references.md](references.md)。）
用途只有一個：佐證「這個 while 不是我發明的寫法」。

---

## 5. 教學錨點

**把迴圈畫出來。這張圖是本集——也可能是整季——最重要的一張圖。**

```
        ┌────────────────────────────────┐
        │                                │
        ▼                                │
   ┌─────────┐                           │
   │  問模型  │                           │
   └────┬────┘                           │
        │                                │
        ▼                                │
   它要求呼叫工具嗎？                      │
        │                                │
   ┌────┴────┐                           │
   否         是                          │
   │          │                          │
   ▼          ▼                          │
 印出來    我們執行工具                    │
 結束         │                          │
              ▼                          │
        結果塞回 messages ────────────────┘
```

配的那句話：

> **這就是全部。**
> 一個 agent 和一個聊天機器人的差別，就是這個 while。
>
> 不是模型更聰明，不是提示詞更神奇——是外面多了一個迴圈，
> 讓模型的輸出可以回到它自己的輸入裡。

---

## 6. 常見翻車點

按遇到的頻率排序：

| # | 症狀 | 原因 | 怎麼處理 |
|---|---|---|---|
| 1 | 模型無限重複要求呼叫同一個工具 | **忘了把 assistant 那則帶 `tool_calls` 的回覆也 append 回 `messages`**——只塞了結果，模型看不到自己剛剛要求過 | **最高頻錯誤**。順序是：先 push assistant 的完整回覆（含 `tool_calls`），再 push 每一則 `tool` 訊息 |
| 2 | `400`：`tool_call_id` 對不上 | `tool` 訊息的 `tool_call_id` 沒有對到 `tool_calls[i].id` | 這個 id 是 API 給的，不是我們產的。畫一條線把兩邊連起來 |
| 3 | 迴圈跑不停 | 沒有終止條件，或終止條件寫錯 | 兩層保險：`finish_reason !== "tool_calls"` 就 break，外加一個最大輪數常數（寫死 10）。**兩個都要有** |
| 4 | 一次回覆有多個 `tool_calls`，只處理了第一個 | 用了 `[0]` 而不是迴圈 | **全部執行，每一個各回一則 `tool` 訊息**，而且要在下一次請求之前全部 push 完。少回一則模型就會報錯 |
| 5 | 檔案不存在時整個程式崩潰 | 工具執行 throw 出去了 | 錯誤要包成 `tool` 訊息回給模型，讓它自己決定怎麼辦。**這是工具設計的第一課，EP03 會展開** |
| 6 | `JSON.parse` 炸掉 | `function.arguments` 是**字串**不是物件，而且可能是空字串 | `JSON.parse(argsJson \|\| "{}")`。實測 DeepSeek 一律回字串，符合規格 |
| 7 | 讀到 repo 外的檔案 | 沒有做路徑限制 | **這一集刻意不處理**——它是個真問題，EP04 專門解決。不要提前實現 |

### ⚠️ #4 與 Anthropic 格式的差異（備稿時務必分清）

同一個原則、兩種機制，講錯會讓看過 Anthropic 教學的觀眾困惑：

| | Anthropic | **OpenAI 相容（本季採用）** |
|---|---|---|
| 模型要求工具 | `content` 裡的 `tool_use` block | `message.tool_calls` 陣列 |
| 回結果 | 全部塞進**同一則** `user` 訊息的 `content` 陣列 | **每個結果一則獨立的 `role: "tool"` 訊息** |
| 配對欄位 | `tool_use_id` | `tool_call_id` |
| 停止訊號 | `stop_reason` | `finish_reason` |

**共通的原則沒變**：一次回覆要求的所有工具，結果都必須在下一次請求之前全部交回去。
變的只是「裝在幾則訊息裡」。
