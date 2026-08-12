# EP03 · 四件套與工具設計

> 對應程式碼：tag `ep03`（commit `90334276f3b3f6dfabb44ffddf9cb5941eee4fe6`）
> 影片 Storyboard、Package 與製作執行，見 YouTubeStudio 內容倉
> `07_LongVideo/Agent-From-Scratch/EP03-four-tools/`
>
> 本集定位：沿用 EP02 已驗證的 agent loop，只替換工具介面。觀眾可從本集獨立開始；開頭會先用完成版流程補齊 tool call／tool result 的必要知識。

---

## 1. 這一集的目標

**補齊 `read_file` / `write_file` / `edit_file` / `bash` 四個工具，用 zod 讓執行端驗證與 API JSON Schema 共用同一份定義，並跑通一條可驗收的多工具工作流。**

### 內容邊界

| 本集回答 | 本集不回答 |
|---|---|
| 四個通用工具的 schema、描述、執行與回傳格式 | 權限、沙箱、網路隔離與不受信任程式碼 |
| 為什麼 `edit_file` 要求唯一精確匹配 | diff／patch 引擎、AST 編輯與大型二進位檔 |
| 如何限制工具輸出、超時並把非零退出交回模型 | 非同步程式、串流、背景任務與完整程序管理 |
| 一個模型如何連續組合多個 client-side 工具 | 「四個工具適合所有產品」或 production-ready 宣稱 |

本集的四件套是**教學用最小組合**，不是業界唯一答案。所有可寫入與 shell 演示都在拋棄式副本中完成。

---

## 2. 觀眾到手的東西

一個能讀、能寫、能改、能執行命令的 agent。這一集結束時，它已經可以**修改自己的原始碼**。

```
you> 幫我把啟動訊息裡的 "Ctrl+C to quit" 改成中文

  [tool] read_file  { path: "src/index.ts" }
  [tool] edit_file  { path: "src/index.ts", ... }

model> 改好了。重啟就會看到中文的提示。
```

**這是整季最有衝擊力的一步。** 第一次看到 agent 動自己的程式碼。

### 零起點與驗收

- Node.js 22+、有效的 `API_KEY`、可公開的拋棄式 repo 副本；
- 起始 checkpoint 是 EP02，但影片先用一張圖補齊 loop，不要求看過前集；
- 第一個完整任務不直接改系列源倉：讓 agent 在 `demo-workspace/` 中新建 `build.txt`、讀取、精確編輯，再用 shell 驗證；
- 自我修改只作為第二個短 payoff，在可一鍵重置的副本中進行，修改後必須跑 `npm run typecheck`；
- 最終驗收看實際檔案 diff、命令結果與終端 tool trace，不以模型說“改好了”作為證據。

---

## 3. 程式碼增量

| 檔案 | 動作 | 行數預算 |
|---|---|---|
| `src/tools.ts` | **新建**（工具模組拆出來） | **89 行** |
| `src/index.ts` | 改：import `tools`／`runTool`，移除單工具實作 | **75 行**，比 EP02 少 25 行 |

### 為什麼這一集要拆檔案

不是為了「架構好看」——是因為四個工具的 schema 加執行邏輯會把 `index.ts` 撐爆，
而 `index.ts` 承載的是**迴圈本身**，那才是觀眾要反覆回看的部分。

拆的判準：**因為迴圈需要保持可讀，不是因為「應該分層」。**
（這一點寫在 `AGENTS.md` 裡：抽象層要能說出它解決了什麼具體問題。）

### zod 的角色

`zod` 從這一集開始用，只做一件事：**用一份定義同時產出 TypeScript 型別和 JSON Schema。**

不要用 zod 做別的（不做 refine、不做 transform、不做自訂錯誤訊息）。
它在這裡的價值是「schema 和型別不會不同步」，超出這一點的都是超規格。

### 四個工具的設計要點

| 工具 | 關鍵設計 |
|---|---|
| `read_file` | 大檔要截斷；回傳要帶行號（為了讓 `edit` 有東西可對） |
| `write_file` | 全檔覆寫。要在描述裡明說會覆蓋 |
| `edit_file` | **舊字串必須在檔案中唯一**。匹配到 0 處或多處都要回錯誤 |
| `bash` | 輸出要截斷。要有超時。要回 exit code |

tag `ep03` 的精確邊界：read／bash 回傳最多 5000 字元；bash 使用同步 `execSync`、30 秒 timeout；非零退出被轉成含 exit status、stdout、stderr 的工具結果。它沒有工作目錄沙箱、命令權限、程式串流或取消機制。

### 正式教學的七個程式狀態

| 狀態 | 精確增量 | 可見檢查點 |
|---|---|---|
| A. 起點復原 | 跑 EP02 fixture，圈出不變的 loop | 確認本集只改工具層 |
| B. 拆出模組 | 建立 `tools.ts`，從 `index.ts` import | loop 仍可讀，typecheck 通過 |
| C. 單一 schema 來源 | 用四個 zod object 定義扁平引數，產生 JSON Schema | request 中四個工具與執行端 parse 對上 |
| D. read／write | read 加行號和截斷；write 明示全檔覆寫 | 寫入後能讀回逐行證據 |
| E. edit | 計算精確舊字串命中數，只允許 1 次 | 0 次、2 次各得到不同可行動錯誤；1 次才修改 |
| F. bash | 加 30 秒 timeout、非互動描述、輸出截斷與非零退出回傳 | shell 結果回到模型，程式不因普通命令失敗崩潰 |
| G. 多工具總驗收 | 在拋棄式副本跑 write → bash → read → edit → read | 真實檔案最終為預期內容，tool trace 完整 |

---

## 4. 理念錨點

### 要講的那一件事

**工具設計就是 agent 的 UX。**

命名、schema、引數名、描述文字、錯誤訊息、回傳值的格式——
這些全部都是在給模型設計介面。你在為一個使用者寫 UI，只是那個使用者是模型。

具體到可以馬上照做的四條：

1. **描述是給模型看的說明書，不是給人看的註解。** 要寫清楚什麼時候該用、什麼時候不該用。
2. **錯誤訊息要可行動。** 本集先讓 `edit_file` 明確區分「找不到」與「找到多處」，使模型知道該重新讀檔或補更多上下文；列出目錄等進一步恢復資訊不在目前 tag 內。
3. **回傳值要控制大小。** 一次沒截斷的 `bash` 輸出就能把上下文撐爆——這是下一集之前最容易踩的坑。
4. **引數要好填。** 模型填不對的引數，就是設計錯的引數。

**來源**：
- Anthropic《Writing Effective Tools for Agents》——主幹
- Anthropic《Tool use》API 文件——client-side 與 server-side 執行模型的區分。我們寫的四件套全是 client-side，工具究竟在誰的機器上跑，是設計時第一個要想清楚的問題
- OpenAI《Function Calling》——對照組，兩家格式不同但「用 JSON Schema 描述工具」是共識

（見 [references.md](references.md)。）

---

## 5. 教學錨點

**為什麼是通用工具，不是專用工具。**

這是本集要讓人開竅的那個點，而且它是**反直覺**的。

### 直覺的做法（但不一定適合這個教學目標）

「我要做一個處理事故的 agent，那就給它 `get_incident`、`query_logs`、`check_deployment`、
`restart_service`⋯⋯每個場景配一個專用工具，這樣最精確。」

### 微軟案例（可選，錄製前必須人工複驗）

Azure SRE Agent 原本就是這樣做的——**100 多個客製工具**，加一份規定式的提示詞告訴模型每種情況該用哪個。

後來他們把它換掉，改成**基於檔案系統**的做法：
把原始碼、runbook、查詢 schema、歷史調查筆記，全部暴露成**檔案**，
讓 agent 自己用 `read_file`、`grep`、`find`、`shell` 去拿。

該頁曾報告在其「新型事故」評估中，改成較通用的檔案式介面後，Intent Met 指標有所提升；數字只有在錄製日能直接開啟原文並核對口徑時才使用。

> ⚠️ 必須標示：這是微軟產品團隊自己公佈的結果，不是第三方獨立評測。
> 來源見 [references.md](references.md)。

這份產品團隊紀錄只能支援「在那個 Azure SRE 場景，較通用的檔案式介面表現更好」，不能推廣成所有任務的通則。因該頁目前受 WAF 影響，**正式錄製前人工複驗原文；複驗失敗就整段刪除**，本片主論證不依賴這個案例。

### 為什麼會這樣

專用工具把「該怎麼做」寫死在工具的邊界裡。遇到設計時沒想到的情況，模型就無路可走。
通用工具把能力給模型，讓它自己組合——組合的空間遠大於你能預先列舉的清單。

而且：專用工具越多，模型選錯的機率越高，工具描述本身也在吃上下文。

### 收在這裡：pi 的兩層工具集

這也解釋了 pi 這個 agent harness 的工具設計。**這一段已經對照過一手原始碼**（見下方查證紀錄），
而且比「它只給四個工具」這句話更有意思——pi 裡面有**兩層**：

| 層 | 位置 | 工具 |
|---|---|---|
| **harness 層** | `packages/agent/src/harness/tools/` | **read、write、edit、bash**。就這四個 |
| **產品層** | `packages/coding-agent/src/core/tools/` | 上面四個 ＋ grep、find、ls |

關鍵在產品層那個 7 個工具的清單**不是預設**，是一份可點選的選單。原始碼裡三個組合函式說明瞭一切：

```
createCodingTools()    → [read, bash, edit, write]      ← 預設的編碼組合，四個
createReadOnlyTools()  → [read, grep, find, ls]         ← 唯讀組合
createAllTools()       → 全部七個                        ← 要自己指名才拿得到
```

**在該版本的 pi 原始碼裡，harness 層與預設 coding 組合都可以收斂到這四個，而產品層仍保留更多工具。**
這正好支援本集的設計選擇，但不是「所有 harness 的必要最小集」。

> 你今天寫的是一組能完整教清楚 agent-computer interface 的最小教學組合。
> 生產工具集可以更大，也可以更專用；判準不是數量，而是模型能否清楚選擇、正確填引數，並拿到可行動的結果。

### 查證紀錄（2026-07-27）

上述工具清單讀自 pi 的一手原始碼（`main` 分支）：

- `packages/agent/src/harness/tools/index.ts`
- `packages/coding-agent/src/core/tools/index.ts`

> ⚠️ 這是**讀原始碼**得到的結論，不是官方文件的說法，因此是**版本相關的事實**，不是永久事實。
> 引用前重新確認一次。pi 官方文件若有對應說明，優先引用文件。

### 手把手教學單元檢查

| 單元 | 起始狀態 | 精確操作 | 可見結果 | 為什麼 | 常見錯法 | 檢查點 |
|---|---|---|---|---|---|---|
| 起點與隔離 | EP02 最終程式、乾淨副本 | 驗證 Node、key、typecheck、git status | loop 可跑；演示區可丟棄 | 寫入與 shell 有真實副作用 | 直接讓 agent 改主要工作目錄 | 錄製資料夾不含私人檔案，能一鍵重建 |
| 工具模組 | 100 行 `index.ts` | 移出 schema／執行，保留 loop | `index.ts` 75 行、`tools.ts` 89 行 | 抽象解決「loop 不可讀」的具體問題 | 為分層而分層 | typecheck 通過，loop 行為不變 |
| Schema 契約 | 四個工具名稱已定 | 用 zod 定義扁平引數並 `parse`／`toJSONSchema` | API schema 與執行驗證同源 | 防止說明與執行條件漂移 | 說成自動得到完整靜態型別，卻沒有展示推導 | request schema 和 parse 使用同一 object |
| Read／write | 空 demo workspace | 寫短檔，再讀回帶行號內容 | 真實檔案存在，read output 可定位 | edit 需要可引用的原文 | 忘記說 write 會整檔覆寫 | 檔案內容與 tool result 一致 |
| Edit 唯一性 | 一份包含重複字串的檔案 | 分別測 0、2、1 次匹配 | 前兩者不改檔，最後一種只改一處 | 靜默多改比明確失敗更危險 | 直接 `replace` 第一處後宣稱成功 | diff 只含預期一處；錯誤文字說明修正方向 |
| Bash 邊界 | 有一個可驗證檔案 | 跑 `wc`、非零命令與大輸出 | 正常／失敗都回 tool result；大輸出有 truncation marker | shell output 會進上下文 | 把 5000 說成 token；忽略同步與 timeout | 上限是字元；timeout 30 秒；沒有互動式命令 |
| 多工具任務 | 四個工具已完成 | write → bash → read → edit → read | 終端 trace 和最終檔案都符合任務 | 證明介面可被模型組合 | 只看模型自然語言自報成功 | `npm run typecheck`／diff／檔案內容三重驗收 |
| 安全交棒 | 完成自我修改短演示 | 展示當前 `bash`／write 無 gate | 觀眾明確知道能力大於控制 | 為 EP04 建立真實問題 | 用「先 commit 就安全」取代權限邊界 | 明說 git 只能幫助恢復已跟蹤本地改動，不是沙箱 |

---

## 6. 常見翻車點

| # | 症狀 | 原因 | 怎麼處理 |
|---|---|---|---|
| 1 | `edit_file` 改錯地方，或靜默改了多處 | **舊字串在檔案裡不唯一** | 匹配到 0 處或多處**都要回錯誤**，錯誤訊息要說清楚是哪一種。這是本集最重要的實作細節 |
| 2 | 一次 `bash` 就把上下文撐爆 | 輸出沒截斷（`npm install`、`find /`、`cat` 一個大檔） | 硬性上限（例如 5000 字元），超過就截斷並在結尾註明「已截斷」。**值得實際跑一次看它爆掉的樣子** |
| 3 | `bash` 掛住不回來 | 命令在等輸入，或是長時間執行 | 加超時。互動式命令（`vim`、`top`）在描述裡明說不支援 |
| 4 | zod 產生的 schema 模型填不對 | 巢狀太深、用了 union、欄位名不直觀 | 工具引數保持**扁平**。模型填不對的引數就是設計錯的引數 |
| 5 | `edit_file` 遇到多行字串比對失敗 | 換行符、縮排、行尾空白 | 注意這點，說明為什麼 `read_file` 帶行號會有幫助 |
| 6 | 它改壞了自己的程式碼，之後跑不起來 | 自我修改演示的真實風險 | 只在拋棄式副本操作，先建立可恢復 checkpoint；用 diff／typecheck 驗收。git 可協助恢復已追蹤的本地修改，但不是安全邊界，也不處理未追蹤檔、外部副作用或遠端變更 |
| 7 | 「這樣它不是可以 `rm -rf` 嗎」 | 對，可以 | 現在完全沒有防護。這就是 EP04 的整集內容 |

### 2026-08-12 技術驗證紀錄

| 專案 | 結果 | 邊界 |
|---|---|---|
| tag／commit | `ep03` → `90334276…` | `index.ts` 75 行；`tools.ts` 89 行 |
| 乾淨安裝／型別 | `npm ci --ignore-scripts`、`npm run typecheck` 通過 | tag archive 隔離目錄；Node 24.16.0 |
| 多工具正確路徑 | 本機 compatible 端點跑通 write、bash、read、edit、read | 最終檔案真實變成 `HELLO from ep03` |
| edit 失敗邊界 | 0 次匹配與 2 次匹配各回不同錯誤 | 兩種情況均未靜默修改 |
| 輸出邊界 | 6000 字元 shell 輸出被截為 5000 字元內容＋標記 | 這是字元上限，不是 token 上限 |
| 當前官方資料 | 已核對 Anthropic 工具設計、OpenAI Function Calling、DeepSeek Tool Calls | 核對日期 2026-08-12；Microsoft 數字不是核心證據 |

### 進入 Phase 1 的判定

四個工具、組合路徑與高價值失敗均已驗證，可以進入 Storyboard。Phase 2／正式錄製前仍需：

1. 補當日真實 DeepSeek 多工具 run，或若模型路徑波動，保留多次 take 並以最終檔案／trace 驗收；
2. 修正或繞開歷史 tag 內錯誤的 `ANTHROPIC_API_KEY`／`DEBUG` 說明；
3. 所有 write／edit／bash／自我修改畫面只在拋棄式副本，預先記錄 reset checkpoint；
4. 若人工無法重新開啟 Azure SRE 原文，刪除整個案例；若要引用 pi 工具清單，錄製日重新核對對應 commit；
5. 明示本集沒有權限、路徑／網路沙箱、非同步程序管理與 production hardening。

正式錄製重置方式：每次 task 前重建 `demo-workspace/` 與固定 fixture；自我修改 take 後立即回到乾淨 checkpoint，不使用主要工作樹承接下一鏡。
