# EP06 · Context Management：Agent 該記住什麼、忘掉什麼？

> 對應程式碼：tag `ep06`
> 影片 Storyboard、Package 與製作執行，見 YouTubeStudio 內容倉
> `07_LongVideo/Agent-From-Scratch/EP06-context-management/`
>
> 本集定位：完整 transcript 繼續寫入 JSONL，但每次模型 request 只挑選與當前任務相關的完整 user turn。這是可讀、可驗證的最小 Context Management，不是生產級 compaction、語意檢索或長期記憶系統。

---

## 1. 這一集的目標

**讓 harness 主動決定哪些歷史進入這一次模型 context，同時保留完整 Session 作為可續接、可重放的事實紀錄。**

### 內容邊界

| 本集回答 | 本集不回答 |
|---|---|
| transcript 與 model context 為什麼必須分開 | 精準 token 計數、供應商 context window 自動偵測 |
| 如何依當前問題挑選相關的舊 turn | embedding、向量資料庫、reranker 或語意搜尋 |
| 為什麼要以完整 user turn 為選取單位 | 模型摘要、遞迴摘要或 `/responses/compact` |
| 如何讓中文與程式識別字都能做最小字詞比對 | 跨語言同義詞、拼字修正與 production retrieval |
| 如何證明磁碟仍有 12 則、request 只送 9 則 | transcript 損壞修復、加密、retention policy |

本集不把「只按長度砍掉前面」稱為 Context Management。依本系列採用的 T3 判準，選擇必須和當前任務或 observation 的內容有關。

---

## 2. 觀眾到手的東西

一個會把「完整紀錄」與「本次工作區」分開的 agent：

```text
you> What package name did you read from package.json?
  [context] 9/11 messages

model> The package name is agent-from-scratch.
```

這次 request 沒有重送全部 11 則歷史，但它找回最早那個與 `package.json` 相關的完整 turn，包含 assistant tool call 與對應 tool result；同時，JSONL 在模型回答後仍完整保留 12 行。

### 零起點與驗收

- 起始 checkpoint 是 EP05：所有 user／assistant／tool messages 都在 RAM 與 JSONL，但每次 request 仍全量重送；
- 正確路徑：四個舊 turn 加一個新問題時，選出「當前 turn＋三個最相關舊 turn」，舊的 package turn 雖然最早仍被保留；
- 可見證據：最終 request 顯示 `9/11 messages`，模型仍能回答舊 package name；完整 session 結束後是 12 行；
- 高價值失敗：`messages.slice(-9)` 從孤立的 `tool` result 開始，已經把 assistant tool call 切掉；
- 中文檢查：舊訊息 `資料庫使用 SQLite` 與新問題 `我之前說資料庫使用什麼` 能以漢字 bigram 找回；
- 結論只能是「完成最小 task-aware selection」，不能說已解決所有 context window、記憶或檢索問題。

---

## 3. 程式碼增量

| 檔案 | 動作 | 行數預算 | 實際 |
|---|---|---:|---:|
| `src/context.ts` | **新建**：turn 分組、字詞抽取、相關度排序、完整 turn 選取 | **≤60 行** | **57 行** |
| `src/index.ts` | 改：呼叫 `selectContext()`、顯示 request／transcript 訊息數 | **總量 ≤110 行** | **109 行** |
| `src/session.ts` | 不改：JSONL 仍是完整 transcript | 63 行 | 63 行 |

沒有新增依賴。仍使用裸 `fetch`、既有 zod 與 Node／TypeScript 工具鏈。

可重現 selector 驗證：

```bash
npm run verify:context
```

### 關鍵設計一：Transcript 不是 Context

```text
完整 Session（JSONL / RAM）
            │
            ├── resume / replay：保留全部事實
            │
            └── selectContext(current observation)
                         │
                         ▼
                 本次模型 request
```

`remember()` 的行為完全不變。選取只發生在 `callModel()` 之前，所以「不送給這一次模型」不等於「從紀錄刪掉」。

### 關鍵設計二：完整 turn 是最小單位

本集把一個 user message 到下一個 user message 之前的所有 assistant／tool messages 視為同一個 turn：

```text
user
  → assistant(tool_calls)
  → tool(result)
  → assistant(final)
```

選中就整組進入，沒選中就整組移出。這樣不會出現只有 tool result、卻沒有對應 assistant tool call 的 request。

### 關鍵設計三：和當前內容有關

`selectContext()` 的教學規則固定為：

1. 當前 turn 永遠保留；
2. 先從當前 turn 的 user text、tool observation 與 tool call 抽取詞項；
3. 英文／程式識別字取至少三字元的 token，漢字取相鄰 bigram；
4. 舊 turn 依詞項重疊數排序，同分時較新的優先；
5. 取前三個舊 turn，再恢復原本時間順序送入模型。

這個規則會依任務內容改變選擇，因此通過本系列採用的最小 T3 判準；但它仍只是 lexical retrieval，不理解同義詞，也不保證單一巨型 tool output 不會超過 token 限制。

### 正式教學的七個程式狀態

| 狀態 | 精確增量 | 可見檢查點 |
|---|---|---|
| A. EP05 全量重送 | `body.messages = messages` | 第五個 user turn 時 request 持續增長 |
| B. 錯誤捷徑 | 靜態展示 `messages.slice(-9)` | request 第一則變成孤立 `tool` result |
| C. Turn 分組 | 從每個 user message 開始建立一組 | tool call／result／final 不被拆開 |
| D. Current observation | 從目前 turn 抽取 Latin token 與漢字 bigram | 查詢內容會改變舊 turn 排名 |
| E. 相關度選取 | 當前 turn＋前三個相關舊 turn | 最早 package turn 勝過較新的 SQLite turn |
| F. 接入 request | `callModel()` 改送 `context`，顯示 `context/full` | 終端出現 `9/11 messages` |
| G. 完整紀錄驗收 | 檢查 JSONL／replay | session 回答後仍有完整 12 行 |

---

## 4. 理念錨點

### 要講的那一件事

**Context Management 不是替模型保存所有東西，而是每次推理前，為當前工作挑出最有用的那一小部分。**

本系列採用的 agent harness 定義把 T3 寫成：系統必須主動決定什麼進入與離開 context。論文還特別排除純粹按 buffer 大小機械截斷；選擇必須依賴任務或當前 observation 的內容。

OpenAI 對 Codex agent loop 的官方拆解指出：對話、tool calls 與 outputs 會讓 prompt 持續增長，因此 harness 需要管理 context；現代 Codex 會在閾值後把 input 替換成較小、能代表先前對話的 items。本集仍用 Chat Completions，不仿製 Responses API 的 compaction endpoint。

Anthropic 的 Context Engineering 文章把 compaction、structured note-taking 與 multi-agent 列為長時任務的不同策略，並把核心原則歸結為選出高訊號、低冗餘的 context。本集刻意選擇最小 lexical retrieval，讓「為什麼留下這一輪」能被觀眾直接檢查。

**來源**：

- arXiv 2606.10106《What makes a harness a harness》
- OpenAI《Unrolling the Codex Agent Loop》
- Anthropic《Effective Context Engineering for AI Agents》

（見 [references.md](references.md)。）

---

## 5. 教學錨點

### 錨點一：忘掉，不等於刪掉

EP05 建的是 archive：完整、可續接、可重放。EP06 建的是 working set：這一次模型真正看見什麼。

觀眾最容易把兩件事混在一起：

- 寫進 JSONL，代表 harness 之後還能取回；
- 放進 request，代表模型此刻能使用；
- 沒放進這次 request，不代表資料從磁碟消失；
- 存在磁碟，也不代表模型自動記得。

這個區分是本集標題「該記住什麼、忘掉什麼」真正要回答的問題。

### 錨點二：不要從 message 中間切

對一般聊天，少一則舊 assistant 回覆可能只是語意變差；對 tool-calling protocol，少一半配對可能直接讓 request 非法。

`assistant(tool_calls)` 與對應的 `tool(result)` 必須一起留下。於是 Context Management 的第一個工程單位不是字元、token 或單一 message，而是**協議完整的 turn**。

### 錨點三：相關的舊內容可以勝過較新的內容

最終 fixture 故意把 package turn 放在最前面，後面插入 SQLite、藍色主題與測試命令。新問題再次提到 `package.json` 時，最早的 turn 應被找回，較新但不相關的 SQLite turn 應被移出。

這一幕直接證明選擇不是 last-N，也不是「全都丟進去」。

### 手把手教學單元檢查

| 單元 | 起始狀態 | 精確操作 | 可見結果 | 為什麼 | 常見錯法 | 檢查點 |
|---|---|---|---|---|---|---|
| 全量 baseline | EP05 完整 session | 連續建立五個 user turn | request message 數持續上升 | 先看見問題再抽象化 | 一開始只講 context window | 終端與 JSONL 行數同屏 |
| Naive slice | 含工具的 11-message fixture | 靜態執行 `slice(-9)` | 第一則是 `tool` | 證明 message 不是安全切點 | 用純聊天 fixture，看不出協議風險 | 顯示缺少的 call id |
| Turn grouping | 同一 fixture | 以 user boundary 分組 | tool call／result 在同一組 | 保存 protocol integrity | 以 assistant final 當邊界 | 每個 tool result 都找得到同組 call |
| Task-aware score | 四個舊 turn | 以當前 turn 抽詞、計重疊 | package turn 排第一 | T3 要依內容選擇 | 只按時間或 buffer 大小 | 改 query 後選取結果也改變 |
| 中文 retrieval | 中文 fixture | 對漢字建立 bigram | 找回 `資料庫使用 SQLite` | 中文不能沿用空白分詞假設 | 整句當一個 token | `chineseBigramRetrieval=true` |
| Request 接線 | selector 已通過 | `callModel()` 改送 context | `9/11 messages`，回答仍正確 | 管理發生在 inference 前 | 把 transcript 本身裁掉 | JSONL 回答後仍 12 行 |
| 四要素收尾 | EP01–EP06 tag | 逐項對照 T1–T4 | Loop／Tools／Context／Control 都有 runtime 證據 | 第一季承諾閉環 | 把成熟度說成 production-ready | 明示最小 harness 與產品級差距 |

---

## 6. 常見翻車點

| # | 症狀 | 原因 | 怎麼處理 |
|---|---|---|---|
| 1 | request 從 `role: tool` 開始，provider 回 400 | 直接 `messages.slice(-N)`，切斷 tool call／result 配對 | 先按完整 user turn 分組，再選 turn；不要把 message 當任意可切片陣列 |
| 2 | 選對內容，卻把歷史順序打亂 | 相關度排序後直接送入模型 | 排名只用來決定入選；送出前依原始 index 排回時間順序 |
| 3 | 第一輪選得對，工具跑完後第二次 inference 漏掉新 observation | query 只看最初 user text | 每次 `callModel()` 都從當前完整 turn 重新抽詞，讓 tool result 也參與選擇 |
| 4 | 中文舊訊息完全找不到 | 把整段漢字當成一個由空白分隔的 word | 教學版加入漢字 bigram；仍明示它不理解跨語言同義詞 |
| 5 | 把 `MAX_CONTEXT_TURNS=4` 說成 token limit | turn 數與 token 數不是同一單位 | 只稱「教學上限」；單一 5,000 字工具輸出仍可能很大 |
| 6 | 以為移出 context 就解決隱私 | 完整 transcript 仍在 JSONL | context selection 不是刪除、加密或 retention policy；錄製只用公開 fixture |
| 7 | 把 lexical retrieval 說成 compaction | 本集沒有摘要或替換歷史 | 用「task-aware selection」；OpenAI／Anthropic compaction 只作第一方對照 |
| 8 | Resume 讀到截斷 JSON 或孤立 call 仍失敗 | EP05 的 recovery 邊界沒有在本集修復 | 保持誠實；本集只管理合法 transcript 進入 request 的子集 |

### 2026-08-13 技術驗證紀錄

| 專案 | 結果 | 邊界 |
|---|---|---|
| 行數／型別 | `context.ts` 57 行、`index.ts` 109 行；`npm run typecheck` 通過 | 無新依賴；`session.ts` 不改 |
| Deterministic fixture | `npm run verify:context`：full=11；naive=9 且第一則為 `tool`；selected=9 | 相關最舊 turn 被選中，SQLite turn 被移出，tool pair 完整 |
| 中文 fixture | `chineseBigramRetrieval=true` | 只驗證同語言字面重疊，不代表語意理解 |
| 本機 compatible server | 最終 inference 前顯示 `[context] 9/11 messages`，回答 `agent-from-scratch` | 六次 request 都保留合法 roles；使用 deterministic mock，不冒充真實模型品質 |
| 完整 Session | 回答後 JSONL 為 12 行 | selection 不改寫 transcript；可繼續 replay／resume |
| 第一方邊界 | 已核對 arXiv T3、OpenAI Codex loop、Anthropic context engineering | 核對日期 2026-08-13；產品 compaction 與本集 lexical selection 分開 |

### 進入 Phase 1 的判定

以「依當前內容選擇完整 turn、保留相關舊工具軌跡、完整 transcript 不刪除」為窄承諾，程式與 deterministic evidence 已通過，可以進入 Storyboard。正式錄製前仍需：

1. 從乾淨的 `ep06` checkout 安裝、typecheck，並用 `npx tsx src/index.ts` 啟動；
2. 錄製一條真實 DeepSeek 正路，另保留 deterministic mock 作協議證據；模型輸出不穩時不得重寫演算法迎合單次回答；
3. 錄製前重新確認 request payload 的 9 則 roles、完整 session 的 12 行與被移出的 SQLite turn；
4. 只用公開 `package.json` fixture，不錄私人 session、絕對路徑、API key 或 shell history；
5. 不宣稱 lexical overlap 能取代 embeddings、compaction、notes 或 production memory；
6. 若改 `MAX_CONTEXT_TURNS`、分詞規則或 fixture，重跑全部 evidence 並同步 Storyboard。

正式錄製重置方式：每個 take 使用新的 session id；先完成固定五個 user turn，再錄最終 package query。naive slice 失敗使用獨立靜態 fixture，不把非法 payload 送到付費 provider。
