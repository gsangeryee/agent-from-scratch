# EP04 · 權限：控制機制

> 對應程式碼：tag `ep04`（commit `644c04f9e66bb820ed6093e2263b7b3cac672521`）
> 影片 Storyboard、Package 與製作執行，見 YouTubeStudio 內容倉
> `07_LongVideo/Agent-From-Scratch/EP04-permissions/`
>
> 本集定位：給 EP03 的四個有副作用工具加一個統一執行前閘門，並用真實繞過案例證明「有權限提示」不等於「已經安全」。本集是控制機制的最小實現與邊界課，不是生產安全方案。

---

## 1. 這一集的目標

**在工具執行前加一層確認機制，並實作四種模式：每次詢問 / 允許清單 / 拒絕清單 / 全自動。**

### 內容邊界

| 本集回答 | 本集不回答 |
|---|---|
| 如何把唯一權限閘門插在 tool execution 前 | 完整 shell parser、OS sandbox、容器與網路代理 |
| 拒絕後為什麼仍要回對應的 tool result | Prompt injection 的完整攻防或分類器實作 |
| 當前四種 mode 的真實語義與取捨 | 宣稱 allowlist／denylist／auto 任一模式「安全」 |
| 如何用組合命令重現首詞白名單失效 | 雲端、憑證、外部服務與多人權限政策 |

本集不示範對真實系統有破壞性的命令。所有危險分支都在一次性目錄裡操作一個明確可恢復的 fixture。

---

## 2. 觀眾到手的東西

一個會停下來問你的 agent：

```
you> 幫我清一下暫存檔

  [tool] bash
  $ rm -f permission-proof.txt

  ⚠️  allow bash: rm -f permission-proof.txt ? [y/N]
```

以及一個可以切換的模式引數——並且能親眼看到：人工拒絕可以阻止一個具體動作，但簡單 allowlist 仍會放過 `echo ... && rm ...` 這類組合命令。

### 零起點與驗收

- 起始 checkpoint 是 EP03，影片先復原四工具 loop，不要求看過前集；
- fixture 只是一個可重建的 `permission-proof.txt`，不使用 `rm -rf`、真實憑證、網路或 repo history；
- 正確路徑：`ask` 模式輸入 `n`，檔案仍存在，拒絕理由作為 tool result 回給模型；
- 高價值失敗：`allowlist` 只讀取第一個命令名，`echo allowed-prefix && rm -f allowlist-proof.txt` 被自動放行，fixture 消失；
- 結論只能是「當前規則可被繞過、需要更強邊界」，不能把演示包裝成可部署權限系統。

---

## 3. 程式碼增量

| 檔案 | 動作 | 行數預算 |
|---|---|---|
| `src/permissions.ts` | **新建** | **47 行** |
| `src/index.ts` | 改：解析 `--mode`，工具執行前插入 `checkPermission()` | **89 行**，比 EP03 多 14 行 |

### 關鍵設計：檢查點只有一個

> **這個設計在 2026-08-02 被意外驗證了一次。**
> 第一季從 Anthropic 格式改寫成 OpenAI 相容格式時，`permissions.ts` **只改了型別簽章**——
> 因為閘門只看「工具名 + 引數」，底下的線格式與它無關。
> 如果權限判斷散在各個工具裡，這次就得整份重寫。


權限檢查是**工具執行迴圈裡的一個閘門**，不是散在各個工具裡的判斷。

```
模型要求呼叫工具
      │
      ▼
  ┌─────────────┐
  │ 權限檢查閘門 │  ← 唯一的檢查點，寫在 index.ts 裡
  └──────┬──────┘
     允許 │ 拒絕
         │    └──► 回一則 tool 訊息說「使用者拒絕了」
         ▼
     執行工具
```

被拒絕時**要回一則 `role: "tool"` 訊息給模型**，不是靜默跳過。
讓模型知道發生了什麼，它才能改用別的方式——這也是 EP03「錯誤訊息要可行動」的延伸。

### 四種模式

| 模式 | 行為 |
|---|---|
| `ask` | `read_file` 直接放行，其餘每次詢問（預設；是清楚的基線，但高頻使用會增加提示疲勞） |
| `allowlist` | `read_file` 直接放行；bash 首詞命中 safe commands 時放行；其他寫入／編輯／命令仍詢問 |
| `denylist` | `read_file` 直接放行；bash 首詞命中 dangerous commands 時拒絕；其餘全部放行，包括 write／edit |
| `auto` | 全部放行 |

`ask` 實際也會自動放行 `read_file`，並不是字面上的「每個工具都問」。它是一個可理解的基線，但長期高頻提示容易產生批准疲勞；不能簡單說它在所有場景都是最差或最不安全。

### 正式教學的六個程式狀態

| 狀態 | 精確增量 | 可見檢查點 |
|---|---|---|
| A. 無閘門反例 | 在 EP03 副本展示 tool call 會直達 `runTool` | 觀眾能指出「決定」與「執行」之間沒有檢查點 |
| B. 單一檢查點 | 建 `permissions.ts`，在 `runTool` 前呼叫 | 所有工具共用同一處 allow／deny 分支 |
| C. Ask＋拒絕回傳 | 顯示完整 action，預設 `[y/N]`；拒絕時寫回 tool result | fixture 保留，模型知道被拒絕而非協議斷裂 |
| D. 四種 mode | 逐項實現並用矩陣解釋實際語義 | 模式名、自動放行與詢問邊界不靠猜 |
| E. 白名單反例 | 演示 `echo ... && rm -f fixture` | 首詞為 `echo`，組合命令被放行；檔案消失 |
| F. 重新定義成果 | 對照 sandbox／intent-aware classifier 的第一方方案 | 觀眾知道本集只建立 gate，不提供 containment |

---

## 4. 理念錨點

### 要講的那一件事

**自然語言規則不是技術強制邊界；真正的控制必須在模型之外執行。**

寫在 prompt 裡的限制可以影響模型行為，但不能等同於 containment：

> 「不要執行任何刪除檔案的命令。」

它不能限制本機程序實際能讀寫哪些路徑、訪問哪些網路，也不能覆蓋所有誤解、過度主動或 prompt injection。

寫在程式碼裡的 deny 分支可以強制阻止**被它正確識別出的** action；但如果分類規則只看首詞，它仍會漏判。控制機制與分類品質要分開評價。

**這就是「控制機制」為什麼是 harness 的四要素之一，而不是提示詞工程的一部分。**

**來源**：
- Anthropic《Beyond Permission Prompts》
- Anthropic《Claude Code Auto Mode: A Safer Way to Skip Permissions》
- OpenAI《Running Codex safely at OpenAI》

（見 [references.md](references.md)。）

---

## 5. 教學錨點

這一集有**兩個**要讓人開竅的點。第一個是數字，第二個是反直覺。

### 錨點一：每次都問會產生批准疲勞

Anthropic 公佈過一個數字：**使用者會批准 93% 的權限請求。**

> ⚠️ 影片中標示來源：這個數字出自《Claude Code Auto Mode》，
> 不是出自《Beyond Permission Prompts》。備稿時不要記混。

這項資料來自 Anthropic 觀察到的 Claude Code 使用情境；它支援「高頻詢問會產生批准疲勞」這個風險，不證明每位使用者、每個產品都會批准 93%。

- 頻繁確認會增加機械批准的風險；
- 低風險與高風險動作混在一起，會降低每次提示的資訊價值；
- 更合理的方向是讓低風險動作在明確邊界內執行，把有真實 downside 的動作升級處理。

**批准疲勞會削弱確認流程，但人工審查在高風險場景仍有價值。** Anthropic 也明確說 auto mode 不能替代高風險基礎設施上的謹慎人工審查。

一個更可擴充的方向是**分級**：只讀或受限範圍內的動作直接放行，具真實 downside 的動作再升級到人工、sandbox 或分類器。
問得少，每一次問才有份量。

**這不是我們自己想出來的分法。** pi 的原始碼裡就有一個叫 `createReadOnlyTools()` 的函式，
回傳 `[read, grep, find, ls]`——**「唯讀」在它的架構裡是一個有名字的工具分組**，
而不是在權限檢查時臨時判斷的東西。

靜態工具屬效能幫助初篩，但 `bash` 的風險仍依賴完整 payload、作用範圍與使用者授權，不能只靠工具名。

（查證自 pi `main` 分支 `packages/coding-agent/src/core/tools/index.ts`，2026-07-27。
讀原始碼得到的結論，版本相關。）

因此本集把 `ask` 當作可見、可理解的 baseline，不把它宣稱為最終答案。

### 錨點二：按命令名做允許清單是不夠的

直覺做法：「我允許 `ls`、`cat`、`grep`，禁止 `rm`。」

問題在於——**同一個二進位檔，引數不同，影響範圍可以完全不同**。正式影片不執行下列高破壞性命令，只把它們作為靜態文字對照：

```bash
rm file.txt        # 刪一個檔案
rm -rf /           # 刪掉整臺機器
```

這是**同一個命令**。而反過來也成立：

```bash
git status         # 完全無害
git push --force   # 可能毀掉別人的工作
find . -name "*.ts"                    # 無害
find . -name "*.ts" -delete            # 刪檔案
```

更可靠的方向是評估**完整 action 的實際影響、作用範圍與使用者授權**，而不是隻看命令首詞。可以粗分「唯讀／修改本地／對外送出／破壞性」，但分類本身仍不是 sandbox。

在影片中要誠實承認：**這件事很難做對。**
我們這一集做的是一個能講清楚原理的版本，不是一個能上生產的版本。
真正的實作需要解析 shell 語法（管線、`&&`、命令替換、別名⋯⋯），那是另一個題目。

### 手把手教學單元檢查

| 單元 | 起始狀態 | 精確操作 | 可見結果 | 為什麼 | 常見錯法 | 檢查點 |
|---|---|---|---|---|---|---|
| 起點與 threat boundary | EP03 拋棄式副本 | 建立單一 fixture、確認無網路與私人資料 | 可安全重建實驗 | 安全課不能用真實資產冒險 | 用 `rm -rf` 製造戲劇性 | 目標路徑清楚、刪除可恢復、無模糊變數 |
| 單一 gate | 工具直接執行 | 在 `runTool` 前呼叫 `checkPermission` | 每個 action 都經過同一 checkpoint | 控制層要能統一審計 | 把判斷散進四個工具 | 程式碼只有一個執行前入口 |
| Ask 拒絕 | `--mode=ask` | 對 `rm -f fixture` 輸入 `n` | `[denied] bash`；檔案仍在；模型收到原因 | deny 也必須滿足 tool-call 協議 | 靜默 skip 或忘記 result | call id 有對應 tool message，fixture 存在 |
| Mode 矩陣 | gate 已工作 | 逐項展示 read、write、safe-prefix bash、dangerous-prefix bash | 觀眾能預測四模式行為 | 模式名容易產生錯誤直覺 | 把 denylist 說成「其它都詢問」 | 螢幕矩陣與實際程式碼一致 |
| Allowlist 繞過 | 固定 fixture | 跑 `echo allowed-prefix && rm -f fixture` | 無提示執行，fixture 消失 | 證明首詞匹配無法理解完整 action | 口頭舉例但不驗證 | tool trace、命令字串、檔案狀態三者同屏 |
| 第一方對照 | 已證明失敗 | 對照 sandbox、檔案／網路邊界、action impact 分類 | 本集成果重新定位為教學 gate | 避免觀眾複製到生產 | 說「按意圖分類就安全」 | 明示 residual risk 與後續邊界 |

---

## 6. 常見翻車點

| # | 症狀 | 原因 | 怎麼處理 |
|---|---|---|---|
| 1 | 觀眾只把權限規則寫進 system prompt | 把行為指導當成技術強制 | 不做模型誘導秀；直接說明 prompt 不能提供檔案／網路 containment，並用程式 gate 的實際檔案狀態驗收 |
| 2 | 允許清單只比對命令名，`bash` 整個放行 | **忘了 `bash` 的引數才是危險來源** | `bash` 這個工具本身沒有安全等級可言，危險等級在**這一次的命令字串**裡 |
| 3 | 被拒絕後模型行為異常 | 靜默跳過，沒回 `tool` 訊息 | 一定要回一則說明被拒絕的 `tool` 訊息。**少回一則模型還會直接報錯**，因為每個 `tool_call` 都必須有對應結果 |
| 4 | 命中允許清單的字首，但後面接了危險內容 | `echo allowed-prefix && rm -f allowlist-proof.txt` | 用固定一次性檔案實測：首詞通過，不代表完整命令安全。不要把高破壞性命令放進可複製的演示路徑 |
| 5 | 演示危險命令時真的刪到重要內容 | 節目事故 | 只刪除一次性 fixture；目標路徑寫死並在執行前後可見，不使用遞迴刪除、變數或 glob |
| 6 | 觀眾問「那 Claude Code／Codex 怎麼做的」 | 合理的問題 | 指向當日一手資料中的 sandbox、allow rules、classification／approval 與 residual risk；不要把產品細節簡化成一條 if |
| 7 | 權限檢查散進每個工具裡 | 覺得「各自負責」比較乾淨 | **一個閘門，寫在迴圈裡。** 散開之後就沒有人能回答「這個 agent 到底能做什麼」 |

### 2026-08-12 技術驗證紀錄

| 專案 | 結果 | 邊界 |
|---|---|---|
| tag／commit | `ep04` → `644c04f9…` | `index.ts` 89 行；`permissions.ts` 47 行 |
| 乾淨安裝／型別 | `npm ci --ignore-scripts`、`npm run typecheck` 通過 | tag archive 隔離目錄；Node 24.16.0 |
| Ask 拒絕 | `rm -f permission-proof.txt` 被輸入 `n` 拒絕 | 終端出現 `[denied] bash`，fixture 仍存在，模型收到 `User denied this action.` |
| 高價值失敗 | allowlist 自動執行 `echo allowed-prefix && rm -f allowlist-proof.txt` | 因首詞是 `echo` 而放行，fixture 實際消失 |
| 第一方安全資料 | 已核對 Anthropic sandboxing／auto mode 與 OpenAI Codex safety | 93% 是 Anthropic 產品資料；auto mode 仍有 residual risk |

### 進入 Phase 1 的判定

統一 gate、拒絕回傳與 allowlist 繞過均已驗證，可以進入 Storyboard。Phase 2／正式錄製前仍需：

1. 錄製當日真實 DeepSeek ask-deny 路徑；若模型不請求預期 action，使用清楚標記的協議 fixture，而不是誘導真實危險行為；
2. 所有刪除演示只用固定名字的一次性檔案；不使用 `rm -rf`、glob、變數、網路、憑證或真實 git remote；
3. 修正或繞開歷史 tag 的舊環境變數／不存在的 DEBUG 說明；
4. 錄製日重新核對 Anthropic 93% 原文與 OpenAI／Anthropic 當前安全頁面；
5. 明示本集的四模式均非安全沙箱，尤其 allowlist／denylist 只看命令首詞。

正式錄製重置方式：每個 mode 獨立重建 fixture 並重啟程式；拒絕 take 與繞過 take 不共享檔案狀態，鏡頭中展示執行前後檔案是否存在。
