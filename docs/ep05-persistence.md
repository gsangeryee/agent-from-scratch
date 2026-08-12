# EP05 · 會話持久化與重放

> 對應程式碼：tag `ep05`（commit `2c861a53304d41a75b0b56d20f0b830f26e5bc25`）
> 影片 Storyboard、Package 與製作執行，見 YouTubeStudio 內容倉
> `07_LongVideo/Agent-From-Scratch/EP05-persistence/`
>
> 本集定位：把前四集只存在 RAM 的 `messages` 變成可檢查、可續接、可重放的最小 JSONL 記錄；同時用兩種真實壞尾巴說明「寫到磁碟」還不等於「恢復已經健壯」。

---

## 1. 這一集的目標

**把每一則 API message 追加到 JSONL，讓完整會話能夠按 id 續接、零 API／零工具重放，並看懂當前實現面對損壞尾行與未配對 tool call 時為什麼會失敗。**

### 內容邊界

| 本集回答 | 本集不回答 |
|---|---|
| 每則 message 何時、如何 append 到 JSONL | 資料庫、併發寫入、檔案鎖與多使用者 session service |
| 新會話、`--resume=<id>`、`--replay=<id>` 的真實行為 | 自動尋找「上一次」會話、session 列表 UI 與跨裝置同步 |
| 為什麼 replay 只讀記錄，絕不重新調 API／工具 | 時間旅行除錯、確定性重跑或完整 eval framework |
| 完整會話可以恢復；兩種壞尾巴會怎樣失敗 | compaction、摘要、長期記憶與 production recovery |

不要把本集稱為「完整記憶系統」。它只持久化當前 Chat Completions messages，而且會原樣存下工具結果，可能包含敏感資料。

---

## 2. 觀眾到手的東西

一個關掉再開還記得你的 agent：

```bash
npx tsx src/index.ts                         # 開新會話，終端會印出 id
npx tsx src/index.ts --resume=<id>           # 續接指定會話
npx tsx src/index.ts --replay=<id>           # 只讀重放指定會話
```

以及一份可以直接用文字編輯器開啟的會話紀錄。**這一點很重要**——
觀眾要能看見 agent 的記憶不是什麼黑盒，就是一個他們看得懂的檔案。

### 零起點與驗收

- 起始 checkpoint 是 EP04；影片先補齊 loop／tool／permission 三層，不要求看過前集；
- 只在拋棄式 demo repo 產生 sessions，確保內容不含 key、私人路徑、憑證或真實專案資料；
- 正確路徑用一輪四訊息閉環驗證：user → assistant tool call → tool result → final assistant；
- 續接時終端必須顯示 `(resumed, 4 messages)`，下一次模型 request 能看見舊歷史；
- replay 驗收不只看輸出：同時證明 API request 數為 0、工具副作用數為 0；
- 高價值失敗分別構造截斷 JSON 尾行與孤立 assistant tool call，記錄真實 `SyntaxError` 與 HTTP 400。

---

## 3. 程式碼增量

> `session.ts` 刻意**不 import** `index.ts` 的型別，自己宣告一個結構型的 `StoredMessage`。
> 它只需要知道「訊息有 role、可能有 tool_calls」。
> 這個獨立性讓它在 Anthropic → OpenAI 的改寫裡只動了型別定義。


| 檔案 | 動作 | 行數預算 |
|---|---|---|
| `src/session.ts` | **新建** | **63 行** |
| `src/index.ts` | 改：載入／remember／append、加 `--resume=<id>`／`--replay=<id>` | **105 行**，比 EP04 多 16 行 |

### 為什麼是 JSONL 而不是 JSON

一行一則訊息，**append-only**。

- 每一輪結束直接 `appendFileSync` 一行，不用讀回整個檔案再重寫
- 程式中途停止時，已經完整 append 的行仍在；**正在寫的最後一行仍可能截斷**
- 可以用 `tail -f` 即時看
- 用 `wc -l` 就知道有幾則訊息

這是一個**可以在影片中三十秒講完**的設計決定，而且觀眾馬上就能看到好處。

### `remember()` 的真正保證

`remember(message)` 會先把同一個 message 放進 RAM，再 append 到 disk；正常單一程序、完整寫入路徑下，兩邊順序一致。但這不是事務：程式可能在兩步之間中斷，磁碟也可能寫失敗。口播應說「讓每個正常訊息沿同一入口進入記憶體與記錄」，不要說「永遠不可能不一致」。

### 重放的定義（這一集最重要的設計決定）

**重放是讀紀錄，不是重新執行。**

重放要做的是：把 JSONL 一行一行讀出來，按時間順序印出「模型說了什麼、呼叫了哪個工具、拿到什麼結果」。
**不重新呼叫 API，不重新執行工具。**

理由：如果重放會重新執行，它就不是重放，是重跑——而重跑的結果會不一樣（模型是非確定性的），
那就失去了「還原當時到底發生了什麼」的價值，而且 rerun 可能再次觸發原本的副作用。正式影片用固定 counter／單檔案 fixture 證明 replay 沒有重跑，不示範高破壞性命令。

### 正式教學的七個程式狀態

| 狀態 | 精確增量 | 可見檢查點 |
|---|---|---|
| A. RAM 失憶 | 跑 EP04 完整任務後結束程式 | 再開時 `messages` 為空，建立真實問題 |
| B. Session id／path | 建 `newSessionId()`、`sessionPath()` 與忽略規則 | 啟動會顯示 `sessions/<id>.jsonl`，檔案不進 git |
| C. Append-only | 建 `append()` 與統一 `remember()` 入口 | 每新增一則訊息，JSONL 多一行 |
| D. Load／resume | 解析 `--resume=<id>`，啟動時 `load()` | 完整四行會話顯示 `(resumed, 4 messages)`，下一輪帶舊歷史 |
| E. Read-only replay | 解析 `--replay=<id>`，按角色列印 | 看見當時的 user、tool call、result、assistant；不調 API／不跑工具 |
| F. 壞尾巴實測 | 人工複製 session，分別截斷最後一行、移除 tool result | 當前 tag 分別拋 `SyntaxError` 與下一次請求 HTTP 400 |
| G. 當前能力盤點 | 對照 loop／tools／permissions／session persistence | 能說清 EP05 已完成什麼，以及 Context Management 為何仍未完成 |

---

## 4. 理念錨點

### 要講的那一件事

**上下文是有限的、需要主動經營的資源，不只是「把歷史塞進去」。**

到目前為止，我們對 `messages` 的處理策略是：**全部留著**。
這在五輪對話裡沒問題。在五十輪、每輪都帶著 `bash` 輸出的情況下，會撞牆——
不是「變慢」，是**硬性的上下文長度上限**，以及每一輪都在為前面所有輪付錢。

所以真正的 harness 都在做同一件事：**決定什麼留下、什麼丟掉、什麼壓縮成摘要。**
上下文不是一個你往裡面倒東西的桶子，是一個需要編輯的東西。

**來源**：Anthropic《Effective Context Engineering for AI Agents》（見 [references.md](references.md)）。

### 這一集只需要把觀念立起來

**具體的 Context Management 實作留到 EP06。**

這一集不實作任何壓縮。要抵抗的誘惑是「順便做一個簡單的截斷吧」——
不要做。這一集的程式碼預算給的是持久化，不是上下文管理的實作。
（見 `AGENTS.md`：不要提前實現後面集數的功能。）

EP06 鉤子只保留已由本集直接證明的問題：`messages` 與完整工具結果會持續增長，磁碟能存不等於模型能無限讀。具體 context selection／compaction 方法要等 EP06 用當時的一手文件、實作與實驗另行驗證；目前尚未建立 EP06 的單集教學計畫、Storyboard 或 Package。

---

## 5. 教學錨點

**可重放是後面所有除錯的地基。**

### 為什麼傳統除錯還需要一份完整 transcript

EP06 的 Context Management，以及之後的 hooks、subagent，**沒有重放能力全都沒法除錯。** 原因是：

**agent 是非確定性的。** 同樣的輸入，會走出不同的執行路徑。

這會讓「只重跑一次看看」變得不可靠，但不會讓傳統工具全部失效：

| 傳統做法 | 在 agent 上仍缺少什麼 |
|---|---|
| 加 `console.log` 再跑一次 | 仍有價值，但下一次可能走不同路徑，不能替代原始 transcript |
| 設中斷點單步 | 可以查程式控制流，卻無法還原過去那次模型輸入與輸出 |
| 讀一般 log | 能查系統事件；若沒記錄完整 messages，就回答不了「模型當時看到了什麼」 |

最後那一行是關鍵。除錯一個 agent，問的不是「程式碼哪裡錯了」，
而是「**模型在那個當下的上下文長什麼樣**」。

在本專案當前的非串流 Chat Completions 設計裡，`messages` 是模型每次看見的核心輸入。把它完整存下來，能保留這次決策的大部分可觀察現場；它仍不包含所有供應商內部狀態、環境快照與時序資料。

### 收在這裡

> 你今天寫的這個 JSONL，看起來只是一個存檔功能。
> 它其實是這個專案裡**第一個除錯工具**。
> 下一集要開始管理 context，也要靠它才調得動。

### 手把手教學單元檢查

| 單元 | 起始狀態 | 精確操作 | 可見結果 | 為什麼 | 常見錯法 | 檢查點 |
|---|---|---|---|---|---|---|
| 起點與隱私 | EP04 副本、無 sessions | 檢查 `.gitignore`、建立公開 fixture | session 目錄可生成但不入 git | transcript 會儲存工具結果與路徑 | 在真實工作 repo 錄製 | `git status` 不列 JSONL，內容無敏感資料 |
| ID 與檔案 | 新會話 | 生成 ISO-based id、列印 path | `sessions/<id>.jsonl` 出現 | 讓觀眾能找到而非猜「上一次」 | 口播 `--resume` 無引數 | 複製終端實際 id 再操作 |
| Remember／append | 仍只用 RAM | 每一則 user／assistant／tool 都走 `remember()` | 一輪完整任務產生 4 行 | tool call 與 result 也屬於上下文 | 只存 user／final answer | JSONL roles 為 user, assistant, tool, assistant |
| Resume | 完整 4 行 session | 以 `--resume=<id>` 重啟並提問 | 啟動顯示 4 messages，模型看見舊歷史 | 持久化的價值是繼續構造下一次 request | 載入後又重新執行舊 tool call | 舊 tool result 只進入 messages，不再次執行 |
| Replay | 同一 session | 以 `--replay=<id>` 啟動 | 順序列印歷史後 exit 0 | 重放應還原記錄，不製造新事實 | 把 replay 寫成再調模型 | API calls=0、tool side effects=0 |
| 截斷行 | session 副本 | 將最後一行截斷後 resume | 當前 tag 拋 `SyntaxError` | append-only 仍需要 recovery policy | 說壞行會自動跳過 | 畫面明確標 `當前未實現` |
| 孤立 call | session 副本 | 保留 assistant tool call，移除對應 result | load 成功；下一次 API 返回 400 | OpenAI-compatible 協議要求配對結果 | 說 load 已自動丟掉不完整一輪 | 畫面明確標 `當前未實現`，不假裝修復 |
| 上下文邊界 | 完整 session | 對照檔案大小、完整工具結果與第一方 context 指南 | 知道 persistence ≠ compaction | 避免「存檔就解決上下文」 | 把磁碟容量和 context window 混在一起 | 明說每次 resume 仍會把全部訊息送給模型 |

---

## 6. 常見翻車點

| # | 症狀 | 原因 | 怎麼處理 |
|---|---|---|---|
| 1 | JSONL 檔案暴增 | **工具結果全文存進去了**——一次 `bash` 輸出可能就幾十 KB | 影片中要正面討論這個取捨：存全文會很大，存摘要就失去重放的價值。這一集的選擇是**存全文**（重放的完整性優先），並明說 EP06 才處理 Context Management |
| 2 | 重放時真的把工具又執行了一次 | 把重放實作成「重跑」 | **重放讀紀錄，不執行。** 用 API counter 與固定單檔案副作用驗收；不以高破壞性命令製造戲劇性 |
| 3 | `--resume` 之後模型行為錯亂 | 記錄格式混入 API 不認識的包裝欄位，或歷史本身不完整 | 當前 tag 只存 API message 結構；未來若加 timestamp／id，要在 load 時明確投影回允許欄位 |
| 4 | 續接時最後一則 assistant 帶了 `tool_calls`，卻沒有對應的 `tool` 訊息 | 上一次在工具執行前中斷 | **當前 tag 未處理。** 2026-08-12 已實測下一次請求 HTTP 400；影片把它當明確邊界，不口播成已修復 |
| 5 | JSON 解析在中途某一行炸掉 | 最後一行不完整 | **當前 tag 未處理。** 已實測 `JSON.parse` 拋 `SyntaxError`；跳過／隔離壞尾行是後續 hardening，不在本集成果內 |
| 6 | 會話檔案 commit 進 git 了 | 裡面可能有敏感內容 | `.gitignore` 裡已經有 `sessions/` 和 `*.jsonl`。影片中提一句為什麼 |
| 7 | 觀眾問「那 compaction 呢」 | 很自然的追問 | 正面回答：這一集刻意不做，EP06 會先經技術驗證再決定具體策略。**不要當場臨時加。** |

---

## EP05 結論與 EP06 承接

到這裡，`src/` 底下有四個檔案：

```
src/
├── index.ts        agent loop + REPL
├── tools.ts        工具介面
├── permissions.ts  控制機制
└── session.ts      Session Persistence
```

這四個檔案不是四要素的一對一驗收。EP05 仍把全量歷史送入每次 request；
它完成了 Session Persistence，但沒有主動管理什麼進入或離開 context。

```bash
git tag ep05
```

EP05 結論應說「會話已可持久化、續接與只讀重放，Context Management 仍未實作」。
EP06 只有在程式碼、測試、tag 與可見證據通過後，才可以驗收最後一個要素；目前不把路線圖誇大成已完成能力。

### 2026-08-12 技術驗證紀錄

| 專案 | 結果 | 邊界 |
|---|---|---|
| tag／commit | `ep05` → `2c861a53…` | `index.ts` 105 行；`session.ts` 63 行 |
| 乾淨安裝／型別 | `npm ci --ignore-scripts`、`npm run typecheck` 通過 | tag archive 隔離目錄；Node 24.16.0 |
| 新會話 | 一輪 read_file 任務寫入 4 行 JSONL | user／assistant tool call／tool result／final assistant 齊全 |
| Replay | exit 0；還原同一 trace | 本機 compatible server 記錄 API calls=0，工具未重跑 |
| Resume | 啟動顯示 `(resumed, 4 messages)`，下一輪看見舊歷史 | 完整 session 正確路徑通過 |
| 截斷尾行 | resume `corrupt` 拋 `SyntaxError: Unexpected end of JSON input` | 當前 tag 沒有逐行 recovery |
| 孤立 tool call | load 2 messages 後下一次請求 HTTP 400 | 當前 tag 沒有修剪不完整 turn |
| 官方邊界 | 已核對 Anthropic context engineering、OpenAI conversation state／Codex loop | 核對日期 2026-08-12；本專案仍用 DeepSeek Chat Completions |

### 進入 Phase 1 的判定

以「完整會話的最小持久化／續接／只讀重放＋兩個誠實失敗邊界」為承諾，可以進入 Storyboard。Phase 2／正式錄製前仍需：

1. 補當日真實 DeepSeek 新會話／resume 畫面；replay 必須同時留下零 API、零副作用證據；
2. 歷史 tag 的舊環境變數與不存在 DEBUG 說明不能作為觀眾入口；
3. 不把損壞尾行與孤立 tool call 說成已修復；若錄製前決定修程式碼，必須重新驗證並同步 tag／行數／Storyboard；
4. transcript 只用公開 fixture，錄前檢查 JSONL、shell history、路徑與終端通知；
5. `--replay` 當前也會先檢查 `API_KEY`，這是非必要限制；正式口播若出現，標成當前實現邊界；
6. compaction、摘要、加密、併發、retention policy、transaction 與跨裝置同步全部留在本集之外。

正式錄製重置方式：保留一份完整 session 作為正路母本；corrupt／orphan 各從母本複製後單獨破壞，不修改母本。每個 take 記錄 session id、預期行數與啟動引數。
