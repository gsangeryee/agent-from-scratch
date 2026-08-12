# EP02 · 第一個工具：Agent 的本質是一個 while 迴圈 ⭐

> **這是整個連載的成敗點。**
> **100 行是硬指標。超了就砍功能，不要砍可讀性。**
>
> 對應程式碼：tag `ep02`（commit `9d16cbe66991ad5c7bd19b7e5343557165bbd397`）
> 影片 Storyboard、Package 與製作執行，見 YouTubeStudio 內容倉
> `07_LongVideo/Agent-From-Scratch/EP02-first-tool/`
>
> 本集定位：承接 EP01 的人類驅動聊天迴圈，第一次把模型、工具與環境回饋接成內層迴圈。觀眾可以從本集獨立開始；影片會先補齊 EP01 的必要狀態，不假設已看過前集。

---

## 1. 這一集的目標

**加入一個 `read_file` 工具：處理 `tool_calls`、執行、把每個結果當成一則 `tool` 訊息塞回 `messages`、繼續迴圈，直到模型不再要求呼叫工具。**

### 內容邊界

| 本集回答 | 本集不回答 |
|---|---|
| 工具如何用 JSON Schema 提供給模型 | SDK、Responses API、串流與 reasoning trace |
| `tool_calls` 是請求執行，不是模型已經執行 | 路徑沙箱、權限分級與生產安全 |
| assistant tool call 與每一則 tool result 如何用 id 配對 | 完整 response validation、重試、逾時與併發 |
| 模型如何在環境回饋後繼續，直到輸出最終文字 | 多工具設計、持久化與 compaction |

不要把 `read_file` 稱為模型內建能力；真正讀檔的是本機 TypeScript 程式。不要把本集成果稱為安全或 production-ready Agent。

---

## 2. 觀眾到手的東西

一個**真的會做事**的 agent：

```
you> 這個資料夾裡的 notes.txt 寫了什麼？我沒印象了

  [tool] read_file { path: "notes.txt" }

model> notes.txt 裡寫的是你今天的三件待辦：⋯⋯
```

關鍵在於：**沒有人叫它讀檔案，它自己決定要讀。**

### 零起點與驗收

- Node.js 22 以上；正式錄製使用公開、拋棄式示範資料夾；
- 一組可用的 DeepSeek API key 與少量額度，key 在畫面外載入；
- 起始 checkpoint 是 EP01 最終程式，不要求觀眾記得 EP01 的內容；
- `notes.txt` 是鏡頭內剛建立、觀眾可看懂的短文字檔，避免讓模型從檔名或提示猜答案；
- 最終驗收同時看三件事：終端出現 `read_file`、下一次 request 帶回同一個 `tool_call_id` 的結果、模型根據檔案內容完成回答。

高價值失敗使用不存在的 `missing.txt`：工具錯誤被包成 `role: "tool"` 回給模型，程式不在工具執行處崩潰。模型最後怎麼措辭具有隨機性，驗收以線格式和程式是否繼續為準。

---

## 3. 程式碼增量

| 檔案 | 動作 | 行數預算 |
|---|---|---|
| `src/index.ts` | 改寫 | **總量 ≤ 100 行**（不是增量） |

**這一集仍然是裸 `fetch`。** 第一季整季都不引 SDK——見 `AGENTS.md`。

### 這一集的行數會很緊

裸 fetch 的代價全在手寫型別上：`tool_calls`、`tool` 訊息、`content` 可能是 `null`，
這些用 SDK 的話型別是現成的。**實際寫完剛好 100 行，卡在上限。**

這件事要在本集講清楚，它是 EP03 拆檔案的伏筆：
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

### 正式教學的七個程式狀態

| 狀態 | 精確增量 | 可見檢查點 |
|---|---|---|
| A. 起點復原 | 開啟 EP01 最終程式，畫出 `人輸入 → 單次模型回覆` | 觀眾能指出它為何還不會讀檔 |
| B. 宣告工具 | 加入 `tools`，只定義 `read_file` 的名稱、描述與引數 schema | request body 出現一個 function tool；尚未執行任何東西 |
| C. 看懂回覆形狀 | 加入 `ToolCall`／`Message` 型別，讀取 `message.tool_calls` 與 `finish_reason` | 能指出 `arguments` 是 JSON 字串、每個 call 有 id |
| D. 執行工具 | 加入 `runTool()`，只處理 `read_file` | 本機可以讀到 fixture；模型本身仍沒有檔案權限 |
| E. 配對回傳 | 先存完整 assistant 回覆，再為每個 call 加一則 `role: "tool"` | `tool_call_id` 與模型給的 call id 一致 |
| F. 關閉迴圈 | 將呼叫包進最多 10 輪的 `for`，無 tool call 時回傳 final text | 同一筆 user 輸入內完成「模型 → 工具 → 模型」 |
| G. 錯誤與總驗收 | 先跑 `notes.txt`，再跑不存在的檔案 | 成功路徑閉環；ENOENT 變成 observation 而非程式崩潰 |

目前 tag 沒有 `DEBUG` 開關。正式錄製若要展示 request／response，使用不改變教學成果的錄製專用 checkpoint 或本機視覺化代理；不能口播 `DEBUG=1` 好像 tag 已支援。

---

## 4. 理念錨點

### 要講的那一件事

**ReAct 的 Thought / Action / Observation 結構，以及為什麼本系列的 tool-calling loop 會長成這個形狀。**

- **Thought**：模型決定要做什麼（在我們的程式碼裡，就是回覆裡那個 `tool_calls` 陣列）
- **Action**：我們執行它（`switch` 裡的那一行）
- **Observation**：結果塞回去（那幾則 `role: "tool"` 訊息）
- 然後回到 Thought，直到不再需要行動

**來源**：

- ReAct 論文，arXiv 2210.03629
- OpenAI《Unrolling the Codex Agent Loop》
- DeepSeek《Tool Calls》與 OpenAI《Function Calling》

（見 [references.md](references.md)。）

### 順序很重要

**先看到自己寫的迴圈跑起來，再知道這個形狀有名字。**

顛倒過來就變成文獻課——同樣的內容，先講概念會讓人失去「原來我剛剛寫的就是它」的那一下。

### 可選補充

如需說明這個 loop 並非本系列自創，使用 ReAct、DeepSeek Tool Calls 與 OpenAI Codex loop 的一手形狀即可；不在本集加入未重新核對方法的比例數字。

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

### 手把手教學單元檢查

| 單元 | 起始狀態 | 精確操作 | 可見結果 | 為什麼 | 常見錯法 | 檢查點 |
|---|---|---|---|---|---|---|
| 起點與環境 | EP01 最終 checkpoint | 驗證 Node、key、fixture、typecheck | 程式可正常對話但不能讀檔 | 先隔離環境問題 | 直接 checkout 歷史 tag 後照舊 README 設定變數 | `API_KEY` 存在但不顯示；起點可執行 |
| 工具說明書 | 無 tools | 加入一個 `read_file` schema | request 多出 `tools` 與 `tool_choice` | 模型只能從這份說明知道有什麼能力 | 把 description 當人類註解隨便寫 | schema 與 DeepSeek 官方格式對上 |
| 工具請求 | 已送 tools | 提問必須依賴 fixture 的內容 | response 出現 `tool_calls` | 證明模型提出動作，而不是已完成動作 | 把 `arguments` 當物件直接讀 | 能找出 name、arguments 字串、id |
| 本機執行 | 已拿到 call | parse arguments、執行 `read_file` | 終端出現真實檔案內容 | 工具權限在應用程式，不在模型 | 把路徑宣稱限制在 repo 內 | 可指出目前沒有路徑限制 |
| 配對 observation | 已有工具結果 | 先 append assistant，再 append tool result | 下一次 request 中 call 與 result 完整配對 | 少任一筆都破壞協議狀態 | 只回第一個 call；自己重造 id | 每個 call 各有一則相同 id 的 tool message |
| 迴圈與停止 | 單次工具往返 | 加入最多 10 輪迴圈 | 模型讀完後輸出 final text | 把環境回饋變成下一次推理輸入 | 只有 MAX_TURNS、沒有正常停止；或反過來 | `finish_reason` 非 tool call 時返回；超限有硬煞車 |
| 可恢復錯誤 | 成功路徑已通 | 要求讀不存在的檔案 | ENOENT 被交回模型，程式仍能完成本輪 | 錯誤也是 observation | 在 `runTool` 外直接 throw | 終端可見 Error，下一次模型呼叫仍發生 |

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
| 7 | 讀到 repo 外的檔案 | 沒有做路徑限制 | **這一集刻意不處理。** EP04 只會加入權限閘門，也不是完整路徑沙箱；第一季結束仍不能把它交給不受信任的輸入 |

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

### 2026-08-12 技術驗證紀錄

| 專案 | 結果 | 邊界 |
|---|---|---|
| tag／commit | `ep02` → `9d16cbe6…` | `src/index.ts` 正好 100 行 |
| 乾淨安裝 | `npm ci --ignore-scripts` 通過 | 由 tag archive 建立隔離目錄 |
| 型別檢查 | `npm run typecheck` 通過 | Node 24.16.0；專案要求 Node 22+ |
| 正確路徑 | 本機 OpenAI-compatible 端點跑通 `read_file` 往返 | 終端先印 tool call，再依 fixture 回答 |
| 高價值失敗 | `missing.txt` 穩定回傳 ENOENT observation | 程式未在工具執行處崩潰，模型收到錯誤結果 |
| 真實供應商旁證 | repo 內 2026-08-02 DeepSeek 探針：多步、並行 call、錯誤恢復各 3/3 | 單一模型與時間點，不是永久保證 |
| 當前官方線格式 | 已核對 DeepSeek Tool Calls、OpenAI Function Calling 與 Codex agent loop | 核對日期 2026-08-12 |

### 進入 Phase 1 的判定

核心成功路徑、錯誤路徑、安裝、型別與線格式均已驗證，可以進入 Storyboard。Phase 2／正式錄製前仍需處理：

1. 補錄當日真實 DeepSeek 成功、缺檔錯誤與實際 request／response；
2. 歷史 tag 的 README／`.env.example` 仍寫 `ANTHROPIC_API_KEY`，且 README 宣稱不存在的 `DEBUG`；不能讓觀眾照舊說明操作；
3. 正式錄製使用公開拋棄式資料夾，明示 `read_file` 沒有路徑沙箱；
4. 不口播「Ctrl+C 乾淨退出」；graceful shutdown、response validation、重試與逾時都在本集承諾外。

正式錄製重置方式：每次成功／失敗比較都重開程式、重建同一份短 fixture，並保留完整 assistant tool call 與 tool result 的真實配對畫面。
