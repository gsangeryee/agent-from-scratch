# EP01 · 裸對話迴圈：記憶只是一個 `messages` 陣列

> 對應程式碼：tag `ep01`（commit `167a430a5ee9fcf6c0501a28966acd3e033b7f17`）
> 影片 Storyboard、Package 與製作執行，見 YouTubeStudio 內容倉
> `05_Live/05-Agent-From-Scratch-Live/` 與 `05_Live/0-Live-Pack/`
>
> 本集定位：先完成「模型呼叫＋對話狀態」這個前置層。真正由模型決定是否使用工具、是否繼續的 agent loop，從 EP02 才開始。

---

## 1. 這一集的目標

**從空資料夾開始，不用 SDK，以 49 行 TypeScript 跑通 OpenAI-compatible Chat Completions，並用失憶／修正對照證明：DeepSeek 的多輪上下文來自每次重新送出的 `messages`，不是 API 自動替程式保管的記憶。**

本集只完成一個獨立承諾：觀眾能親手做出、看懂並驗收一個會記住自身上一輪回覆的終端機聊天程式。

### 內容邊界

| 本集回答 | 本集不回答 |
|---|---|
| 一次 Chat Completions 請求怎麼送出與讀回 | 串流、重試、逾時、結構化錯誤處理 |
| `messages` 如何形成多輪上下文 | 長期記憶、資料庫、context compression |
| 漏存 assistant 回覆時，模型究竟少看見什麼 | Prompt engineering、system prompt 設計 |
| 為什麼這仍是人類驅動的聊天迴圈 | Tool calling、ReAct、權限與持久化 |

不要把本集成果稱為「已做出 Agent」。它只有固定的一問一答，模型沒有選工具，也沒有決定下一步流程。

---

## 2. 觀眾到手的東西

### 零起點與必要前置

觀眾不需要看過前一集，也不需要知道 Agent 框架；但開始前要明示以下條件：

- 能開啟終端機與文字編輯器；
- Node.js 22 以上，先用 `node -v` 驗證；
- 一組可用的 DeepSeek API key 與少量 API 額度；
- 正式錄製時 API key 已在畫面外載入，終端機歷史、通知與帳號資訊已清空；
- 本集以 macOS／zsh 示範，Windows 使用者需要換成對應的環境變數語法。

### 最終可執行結果

```bash
npm install
export API_KEY=sk-...
npx tsx src/index.ts
```

程式啟動後，觀眾能完成兩輪驗收：

```text
you> 請幫這個專案取一個 8 位隨機代號，只回覆代號
model> <模型產生的代號>

you> 你剛才給我的代號是什麼？
model> <同一個代號>
```

模型輸出本身具有隨機性，所以驗收標準不是某一個固定代號；標準是第二輪回答與第一輪實際輸出一致，而且第二次 request 的 `messages` 中能看見那一筆 assistant 回覆。

開啟偵錯後：

```bash
DEBUG=1 npx tsx src/index.ts
```

觀眾還能指出以下線路：

```text
本機 messages 陣列
→ JSON request body
→ POST /v1/chat/completions
→ choices[0].message.content
→ append 回本機 messages
```

### 看完後應能做出的判斷

1. DeepSeek 官方把 `/chat/completions` 定義為無狀態 API；多輪對話需要客戶端把先前歷史再次傳入。
2. `messages` 是本集應用程式的對話狀態，不是資料庫，也不是長期記憶系統。
3. 少存 assistant 回覆時，模型仍看得到先前的 user 訊息；它看不到的是自己上一輪實際說出的內容。影片只能把這個現象稱為「忘了自己剛說過什麼」，不能說成所有上下文都消失。
4. 目前程式的流程固定為「人輸入一次 → 模型回答一次 → 等下一次人類輸入」，所以它還不是 Agent。

---

## 3. 程式碼增量

| 檔案 | 動作 | 行數／用途 |
|---|---|---|
| `src/index.ts` | 新建 | **49 行，預算 ≤ 60 行** |
| `package.json` | 新建 | ESM、執行／型別檢查指令與第一季固定依賴 |
| `tsconfig.json` | 新建 | NodeNext、strict、noEmit |
| `.env.example` | 新建 | `API_KEY`、`BASE_URL`、`MODEL` 範例 |
| `.gitignore` | 新建 | 排除 key、依賴與本機檔案 |

### 正式教學的五個程式狀態

這五個狀態是理解順序，不是五份永久檔案；tag `ep01` 只保存最後完成狀態。

#### A. 空資料夾與環境驗收

1. 建立新的公開示範資料夾；
2. 初始化 npm、安裝第一季固定依賴；
3. 建立 `tsconfig.json` 與 `src/index.ts`；
4. 用 `node -v`、`npm run typecheck`、`test -n "$API_KEY"` 驗收環境；不要在畫面印出 key。

**檢查點**：空專案可以通過型別檢查，畫面沒有任何私人路徑或密鑰。

#### B. 先跑通一次硬編碼請求

只加入四件事：設定 `BASE_URL`／`MODEL`、準備一筆 user message、用 `fetch` POST、讀取 `choices[0].message.content`。

**檢查點**：終端機第一次出現真實模型回覆。這是本集第一個 payoff。

#### C. 加入 `DEBUG`，看見線上的 JSON

在 `fetch` 前印出 request body，在解析 response 後印出完整 JSON。只解釋與本集有關的欄位：

- request：`model`、`messages`、`role`、`content`；
- response：`choices[0].message.content`、本次實際出現的 `finish_reason`、`usage`；
- DeepSeek 可能額外回傳 `reasoning_content`。它是供應商擴充欄位，本集程式不依賴它。

不要說 `finish_reason`「一定」是 `stop`。DeepSeek 當前文件還列出 `length`、`content_filter`、`tool_calls` 與 `insufficient_system_resource`；影片只說本次畫面觀察到什麼。

#### D. 改成 REPL，故意漏存 assistant 回覆

加入 `readline` 與外層互動迴圈，但先只把 user message 推進陣列。使用可驗證的提示：

```text
第一輪：請幫這個專案取一個 8 位隨機代號，只回覆代號
第二輪：你剛才給我的代號是什麼？
```

第二次 request 的可見證據應為：

```text
roles = [user, user]
缺少第一輪實際產生的 assistant 代號
```

即使模型碰巧猜對或編出另一個代號，也以 request JSON 為判定依據；不要把隨機輸出當成因果證明。

#### E. 補上一行，重跑同一個驗收

```ts
messages.push({ role: "assistant", content: reply });
```

重開程式、重新產生一個代號，再問第二輪。這次 request 應看到：

```text
roles = [user, assistant, user]
assistant.content = 第一輪實際產生的代號
```

**檢查點**：第二輪回覆與第一輪代號一致；觀眾能在 request JSON 中指出那一行為什麼有效。

### 最終程式的三個部分

```text
1. 設定與型別      API_KEY、BASE_URL、MODEL、DEBUG、Message
2. callModel()     組 request → fetch → 檢查 HTTP → 取 content
3. 對話迴圈        讀 user → append → 呼叫 → append assistant → 印出
```

### 這一集刻意不做的事

| 不做 | 原因 |
|---|---|
| 不用供應商 SDK | 要讓觀眾直接看到 wire format；第一季維持裸 `fetch` |
| 不用 Agent 框架 | 本系列就是在教框架藏起來的 loop 與控制層 |
| 不用串流 | SSE 解析會遮住本集唯一的教學錨點 |
| 不用 `dotenv` | Node `--env-file` 已足夠，少一層依賴 |
| 不加工具 | EP02 才讓模型第一次決定是否行動 |
| 不做 production hardening | 重試、逾時、結構驗證與 graceful shutdown 不在本集承諾內 |

---

## 4. 理念錨點

### 官方事實一：Chat Completions 從一份 messages 清單產生回覆

OpenAI 的 Chat Completions 參考文件把輸入定義為一組構成對話的 messages；DeepSeek 的當前 Chat Completions 文件採相容結構，並將 `deepseek-v4-flash` 列為可用模型。

- [OpenAI Chat Completions API](https://developers.openai.com/api/reference/resources/chat)
- [DeepSeek Chat Completions API](https://api-docs.deepseek.com/api/create-chat-completion/)
- [DeepSeek Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing/)

**版本邊界**：本集核對日期為 2026-08-12；預設端點為 `https://api.deepseek.com/v1/chat/completions`，預設模型為 `deepseek-v4-flash`。OpenAI-compatible 只代表核心 request／response 介面相容，不代表每一家支援的模型、擴充欄位與錯誤行為完全相同。

### 官方事實二：DeepSeek 多輪對話需要客戶端重送歷史

DeepSeek 的多輪對話指南明確說明 `/chat/completions` 是無狀態 API，並示範把 assistant 回覆與下一筆 user message 追加後，再把整份歷史送出。

- [DeepSeek Multi-round Conversation](https://api-docs.deepseek.com/guides/multi_round_chat/)

本集的失憶／修正對照，就是把這段官方說明變成肉眼可驗收的 request JSON。

### 理念：它為什麼還不是 Agent

Anthropic 在《Building effective agents》中把兩類控制方式分開：預先寫死的 code path 由程式控制；Agent 則由模型動態決定自己的流程與工具使用。

- [Anthropic — Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)

EP01 的模型每次只回覆一則訊息，沒有工具，也沒有決定是否繼續。它是人類驅動的聊天迴圈，位在程式控制的那一側。EP02 加入 `read_file` 與內層循環後，才首次具備可觀察的 agent loop。

理念段落放在程式跑通與記憶對照之後，份量保持小，不能超過成片的 20%。

---

## 5. 教學錨點

**把「失憶版」與「修正版」的第二次 request 放在一起，讓觀眾親眼指出少的不是神祕記憶能力，而是一筆 `assistant` message。**

### 必須講清楚的因果鏈

```text
第一輪模型輸出代號
→ 程式是否把這筆 assistant 回覆存進本機陣列
→ 第二次 request 是否帶著這筆內容
→ 模型能否看見自己上一輪實際說過什麼
```

### 手把手單元驗收

| 單元 | 起始狀態 | 精確操作 | 可見結果 | 為什麼 | 常見錯法 | 檢查點 |
|---|---|---|---|---|---|---|
| 環境 | 空資料夾 | 檢查 Node、初始化、安裝、設定 key | 型別檢查通過 | 排除隱藏前提 | `.env` 建好卻沒有載入 | key 存在但未顯示 |
| 第一次呼叫 | 一筆硬編碼 user message | POST `/chat/completions` | 終端出現模型回覆 | 先證明最小線路成立 | BASE_URL 重複貼入 endpoint | HTTP 200 且可讀 content |
| JSON 解剖 | 第一次呼叫已通 | 開 `DEBUG=1` | request／response 完整可見 | 把 SDK 會藏起來的線格式攤在畫面上 | 把供應商擴充當通用規格 | 核心欄位能對上官方文件 |
| 故意失憶 | REPL 只保存 user | 產生代號，再追問代號 | 第二次 request 缺 assistant | 建立可證明的失敗 | 用「我剛說過什麼」測試，仍可從 user 歷史回答 | roles 為 `[user,user]` |
| 修正記憶 | 同一段程式 | append assistant 後重開重試 | 第二次 request 帶回代號 | 看見一行程式改變了模型可見上下文 | 沿用上一輪程序，讓舊陣列污染比較 | roles 為 `[user,assistant,user]` 且答案一致 |
| 定義邊界 | 完整程式已跑通 | 對照外層 while 與 Anthropic 定義 | 觀眾能判斷「還不是 Agent」 | 避免把聊天程式包裝成 Agent | 看見 `while` 就叫 agent loop | 指出目前每輪仍由人啟動 |

### 證據標籤

- `官方資料`：Chat Completions messages、DeepSeek 無狀態多輪說明、workflow／agent 分界；
- `本次實測`：乾淨安裝、型別檢查、兩種 request role 序列與最終回覆；
- `旗旗判斷`：本集為什麼先停在聊天迴圈，以及為什麼不引 SDK；
- `尚待驗證`：換到其他 OpenAI-compatible 供應商後的擴充欄位與錯誤差異。

---

## 6. 常見翻車點

| 症狀 | 真正原因 | 教學處理與驗收 |
|---|---|---|
| `API_KEY is not set` | shell 沒有載入環境變數 | 用 `test -n "$API_KEY"` 驗證是否存在；不要印出內容 |
| 建了 `.env` 還是讀不到 | 本專案沒有 `dotenv`，Node 不會因檔案存在就自動載入 | 使用 `npx tsx --env-file=.env src/index.ts` |
| 401 | key 無效、過期、空白／引號貼錯或帳戶不可用 | 只顯示 HTTP 狀態與官方錯誤；更換 key 後重試，不把 key 放進畫面 |
| 404／連到錯誤路徑 | `BASE_URL` 填成完整 endpoint，程式又追加 `/chat/completions` | 本集的 `BASE_URL` 應停在 `/v1`；用最終 request URL 驗收 |
| 模型記不得自己剛給的代號 | assistant 回覆沒有 append 回 `messages` | 看第二次 request 是否真的含 assistant message；不要只看自然語言回答猜原因 |
| 模型仍記得 user 提過的資料 | 先前 user messages 仍在陣列中 | 這不是反例；本次測試特意追問 assistant 自己產生的內容 |
| 把 `reasoning_content` 當必備欄位 | DeepSeek 擴充了 OpenAI-compatible response | 程式只依賴 `choices[0].message.content`；畫面標示供應商邊界 |
| 說 `finish_reason` 永遠是 `stop` | 把一次實測誤說成規格 | 口播只描述本次值，畫面列出官方可能值 |
| `Ctrl+C` 後出現 `AbortError` stack trace | `readline/promises` 的中斷沒有做 graceful shutdown | 2026-08-12 在 Node 24.16.0 可重現；核心流程仍成立，但正式錄製前應修正 tag 或明示為本集省略的非核心處理 |

### 2026-08-12 技術驗證紀錄

| 項目 | 結果 | 邊界 |
|---|---|---|
| tag／commit | `ep01` → `167a430a…` | `src/index.ts` 49 行 |
| 乾淨安裝 | `npm ci` 通過 | 由 tag archive 建立乾淨目錄 |
| 型別檢查 | `npm run typecheck` 通過 | Node 24.16.0 |
| 正確路徑 | 兩輪本機 OpenAI-compatible mock 通過 | 第二次 request 為 `[user,assistant,user]`，回答同一代號 |
| 高價值失敗 | 刪除 assistant append 後穩定重現 | 第二次 request 為 `[user,user]`，mock 回覆不知道 |
| 缺 key | 穩定顯示 `API_KEY is not set. See README.md.` | 錯誤訊息本身通過 |
| 當前官方線格式 | 已核對 OpenAI、DeepSeek 與 Anthropic 一手文件 | 核對日期 2026-08-12 |
| 真實供應商證據 | repo 內有 2026-08-02 同模型／同線格式探針紀錄；本次環境沒有可用 API key | 正式錄製仍需留下 EP01 的乾淨 DeepSeek 成功畫面 |

### 進入 Phase 1 的判定

核心教學因果、最終程式、乾淨安裝、型別檢查、正確路徑與高價值失敗均已驗證，可以進入 Phase 1 Storyboard。以下兩項不得帶到正式錄製：

1. `ep01` tag 內的 `README.md` 與 `.env.example` 仍寫舊的 `ANTHROPIC_API_KEY`，但程式實際讀取 `API_KEY`；發布前要修復 tag／建立不破壞舊 tag 的明確替代 checkpoint，或在觀眾入口完全避開舊說明。
2. Node 24.16.0 下 `Ctrl+C` 會留下 `AbortError` stack trace；正式錄製前要決定修正程式或把 graceful shutdown 明確排除並避免把目前提示說成「乾淨退出」。

### 正式錄製必須留下的真實證據

- 當日 DeepSeek 官方模型／API 文件與核對日期；
- 空資料夾、Node 版本、安裝與型別檢查；
- 真實 DeepSeek 第一次成功回覆，API key 不入鏡；
- 失憶版第二次 request：`[user,user]`；
- 修正版第二次 request：`[user,assistant,user]`；
- 最終 49 行程式與 `ep01` checkpoint；
- 一張清楚標示「人類輸入一次 → 模型回覆一次 → 等待」的本集邊界畫面。

重置方式：每次失憶／修正比較都重新啟動程式，使用新的代號，不沿用先前記憶；正式素材只使用可公開示範資料夾與測試帳戶狀態。
