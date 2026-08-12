# 一手資料清單

本連載的來源紀律（同時寫在 `AGENTS.md`）：

> 只使用 **產品方官方文章／API 文件**、**arXiv 論文**、以及**開源專案自己的 README 與文件**。
> 不引用第三方部落格、個人教程、聚合站、二手轉述。
> 引用具體數字時必須標注來源。

每一集的「理念錨點」都要能對應到下面某一條。找不到一手來源支撐的論點，就不講。

---

## 貫穿全季

| 標題 | 來源方 | URL |
|---|---|---|
| What makes a harness a harness: necessary and sufficient conditions for an agent harness | arXiv (2026-06) | https://arxiv.org/abs/2606.10106 |

**用在哪一集**：EP01 開場（立下第一季的目標）；EP05 用來說明尚缺 Context Management；EP06 用 T3 的內容相關判準完成四要素驗收。

**支撐什麼論點**：一個 agent harness 是包含四個**必要且充分**要素的執行時層——agent loop、工具介面、上下文管理、控制機制。論文把這個定義套用在 Claude Code、Codex CLI、Aider、Cline、OpenHands、SWE-agent 上，用來嚴格區分什麼是 harness、什麼只是包裝器。
論文對 T3 另有嚴格門檻：只按 buffer 大小機械截斷不算；進出 context 的決定必須依賴任務或當前 observation 的內容。EP06 的 turn selection 直接以這條作驗收。
**第一季的整個骨架就是這四個要素。**

---

| 標題 | 來源方 | URL |
|---|---|---|
| Improving Deep Agents with Harness Engineering | LangChain（開源專案自己的工程紀錄） | https://blog.langchain.com/improving-deep-agents-with-harness-engineering/ |

**用在哪一集**：EP01 開場，作為全季論點的證據；EP06 完成後作全季回扣。

**支撐什麼論點**：**harness 才是主要的效能槓桿，不是模型能力。** LangChain 只改 harness、不換模型，把編碼 agent 從 Terminal Bench 2.0 第 30 名推進前 5。

> ⚠️ **引用時必須標注來源與前提**：這是單一團隊在單一 benchmark 上的結果，不是普適定律。影片中要說清楚「這是 LangChain 自己公布的數字」。

---

## EP01 · 裸對話迴圈

| 標題 | 來源方 | URL |
|---|---|---|
| Building effective agents | Anthropic | https://www.anthropic.com/engineering/building-effective-agents |

**支撐什麼論點**：workflow 與 agent 的分界——workflow 是預先寫死的路徑編排，agent 是模型自己決定下一步做什麼、用什麼工具。
這一集收尾那句「它還不是一個 agent」，分量全靠這個分界撐起來。
同時也支撐「從最簡單的做起、不要一開始就上框架」這個工程建議。

**份量上限**：放在程式跑通之後，只講這一件事；不得超過成片的 20%。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Chat Completions API | OpenAI（API 文件） | https://developers.openai.com/api/reference/resources/chat |
| Chat Completions API | DeepSeek（API 文件） | https://api-docs.deepseek.com/api/create-chat-completion/ |
| Multi-round Conversation | DeepSeek（API 指南） | https://api-docs.deepseek.com/guides/multi_round_chat/ |
| Models & Pricing | DeepSeek（API 文件） | https://api-docs.deepseek.com/quick_start/pricing/ |

**支撐什麼論點**：Chat Completions 以一份 `messages` 清單產生回覆；DeepSeek 的 `/chat/completions` 是無狀態 API，多輪對話需要客戶端把先前的 user／assistant 歷史重新傳入；`deepseek-v4-flash` 是 2026-08-12 官方文件列出的當前模型。OpenAI-compatible 代表核心介面相容，不代表供應商擴充欄位與錯誤行為完全一致。

---

## EP02 · 第一個工具

| 標題 | 來源方 | URL |
|---|---|---|
| ReAct: Synergizing Reasoning and Acting in Language Models | arXiv 2210.03629 | https://arxiv.org/abs/2210.03629 |

**支撐什麼論點**：Thought / Action / Observation 的交替結構。觀眾自己寫出來的那個 while 迴圈，形狀早在 2022 年就被定義過了。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Unrolling the Codex Agent Loop | OpenAI | https://openai.com/index/unrolling-the-codex-agent-loop/ |

**支撐什麼論點**：EP02 用它說明今天 coding agent 的迴圈仍是 reason／act／observe 的形狀；EP06 用它說明 conversation history、tool calls／outputs 會讓 prompt 增長，而 harness 會在 inference 前管理、必要時 compact context。
**用法很重要**：EP02 要在程式碼跑通後才拿出來源；EP06 只對照官方的 context responsibility，不把 Responses API 的 `/responses/compact` 說成本專案已實作的功能。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Tool use overview | Anthropic（API 文件） | https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview |

**支撐什麼論點**：`tool_use` block、`tool_result` block、`tool_use_id` 的配對規則、`stop_reason: "tool_use"` 這個迴圈終止條件。EP02 的翻車點幾乎全部出自這一頁。

---

| 標題 | 來源方 | URL |
|---|---|---|
| A Scheduler-Theoretic Framework for LLM Agent Execution | arXiv 2604.11378 | https://arxiv.org/abs/2604.11378 |

**支撐什麼論點**：對 70 個開源專案的統計顯示，**60% 採用 Agent Loop 模式**。用來佐證「這個 while 不是我發明的寫法，是業界的主流形狀」。可選，時間不夠可砍。

---

## EP03 · 四件套與工具設計

| 標題 | 來源方 | URL |
|---|---|---|
| Writing Effective Tools for Agents | Anthropic | https://www.anthropic.com/engineering/writing-tools-for-agents |

**支撐什麼論點**：**工具設計就是 agent 的 UX。** 命名、schema、錯誤訊息、回傳值約定，都是在給模型設計介面。這一集理念部分的主幹。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Tool use overview | Anthropic（API 文件） | https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview |

**支撐什麼論點**：client-side 執行與 server-side 執行的區分——我們寫的四件套全都是 client-side，工具真正在誰的機器上跑，是設計時第一個要想清楚的問題。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Function Calling | OpenAI（API 文件） | https://developers.openai.com/api/docs/guides/function-calling |

**支撐什麼論點**：對照組——兩家的 schema 格式不同，但「用 JSON Schema 描述工具」這件事是共識。順帶說明我們為什麼用 zod 產生 schema。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Context engineering lessons from building Azure SRE Agent | Microsoft Tech Community（產品團隊自己的工程紀錄） | https://techcommunity.microsoft.com/blog/appsonazureblog/context-engineering-lessons-from-building-azure-sre-agent/4481200/ |

**支撐什麼論點**：**通用工具打贏了專用工具。** Azure SRE Agent 原本用 100 多個客製工具加一份規定式提示詞，後來改成基於檔案系統的做法——把原始碼、runbook、查詢 schema、歷史調查筆記全部暴露成檔案，讓 agent 自己用 `read_file`、`grep`、`find`、`shell` 去拿。在新型事故上的 "Intent Met" 分數從 **45% 漲到 75%**。

> ⚠️ **引用時必須標注來源**：這個數字是微軟產品團隊自己公布的，不是第三方獨立評測。

---

| 標題 | 來源方 | URL |
|---|---|---|
| pi — agent harness (TypeScript) | 開源專案 README | https://github.com/earendil-works/pi |

**用途**：**只作程式碼參照，不作論點來源。** 用來佐證上面那個結論不是孤例——pi 預設只給模型四個工具：read、write、edit、bash。

---

## EP04 · 權限

| 標題 | 來源方 | URL |
|---|---|---|
| Beyond Permission Prompts | Anthropic | https://www.anthropic.com/engineering/claude-code-sandboxing |

**支撐什麼論點**：自然語言限制可以影響模型行為，但不能提供檔案、網路或程序層的技術強制；控制點應在模型之外執行。按命令首詞做允許清單同樣不夠——完整 payload、作用範圍與使用者授權都會改變風險。依 action impact／意圖分類可以改善決策，但分類器仍有殘餘風險，也不是 sandbox。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Claude Code Auto Mode: A Safer Way to Skip Permissions | Anthropic | https://www.anthropic.com/engineering/claude-code-auto-mode |

**支撐什麼論點**：高頻 permission prompts 會造成批准疲勞；Anthropic 報告 Claude Code 使用者批准 **93%** 的權限請求。這是該產品情境的觀察，不是所有使用者的通則，也不表示人工審查在高風險場景沒有價值。可擴充方向是把低風險操作放在明確邊界內，將具真實 downside 的動作升級到人工、sandbox 或分類器。

> ⚠️ **引用時必須標注來源**：93% 這個數字出自這篇，不是出自《Beyond Permission Prompts》。正式錄製時不要記混。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Hooks | OpenAI（Codex 文件） | https://developers.openai.com/codex/hooks |

**支撐什麼論點**：控制機制不只有「問使用者」一種形態——hooks 是把控制點外包給使用者自己的程式。EP04 只提一句，作為第二季的伏筆。

---

## EP05 · 會話持久化與重放

| 標題 | 來源方 | URL |
|---|---|---|
| Effective Context Engineering for AI Agents | Anthropic | https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents |

**支撐什麼論點**：**上下文是有限的、需要主動經營的資源**，不只是「把歷史塞進去」。EP05 用它建立 persistence 與 Context Management 的邊界；EP06 用它對照 compaction、structured note-taking 與 task-aware selection 的不同角色。

---

| 標題 | 來源方 | URL |
|---|---|---|
| The Design Space of Today's and Future AI Agent Systems | arXiv 2604.14228 | https://arxiv.org/abs/2604.14228 |

**歷史備查，不進 EP05／EP06 主線**：這是研究性架構分析，不是 Claude Code 官方文件。EP05 只用本集可見的 context growth 建立 EP06 問題；EP06 的正式論點使用 arXiv T3 與產品方一手工程資料，不需要這篇作支撐。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Harness Design for Long-Running Application Development | Anthropic | https://www.anthropic.com/engineering/harness-design-long-running-apps |

**支撐什麼論點**：長時間執行的 agent 對持久化與重放的依賴。用於 EP05 結論與 EP06 承接。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Harness Engineering | OpenAI | https://openai.com/index/harness-engineering/ |

**支撐什麼論點**：harness 工程本身是一門獨立學科。EP05 不能用 Session Persistence 代替 Context Management；EP06 通過 task-aware selection 後，才能把它用作第一季四要素的收尾來源。

---

## EP06 · Context Management

EP06 不新增二手來源，正式主線只使用三份已列出的一手資料：

| 判斷 | 一手來源 | 本集的可見對應 |
|---|---|---|
| T3 必須依任務／observation 的內容選擇，不可只按長度截斷 | arXiv 2606.10106 | 舊 turn 以當前 turn 的詞項重疊排序 |
| history、tool calls／outputs 使 prompt 增長，context management 是 harness 責任 | OpenAI《Unrolling the Codex Agent Loop》 | `callModel()` 由完整 `messages` 改送 `context` |
| Context 是有限資源；compaction、notes 與其他策略各有取捨 | Anthropic《Effective Context Engineering for AI Agents》 | 本集只做可檢查的 lexical selection，不冒充產品 compaction |

**版本邊界（2026-08-13）**：OpenAI 文章描述的是 Codex／Responses API 的 context 與 compaction；本專案實際使用 DeepSeek OpenAI-compatible Chat Completions。兩者只共享工程問題，不共享 endpoint 或 wire item。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Architectural Design Decisions in AI Agent Harnesses | arXiv 2604.18071 | https://arxiv.org/abs/2604.18071 |

**支撐什麼論點**：對 70 個 agent 系統的實證研究——第一季做的每一個決定，在真實世界裡都有一個設計空間。收尾時作為「你們接下來可以自己往哪走」的地圖。可選。

---

| 標題 | 來源方 | URL |
|---|---|---|
| Demystifying Evals for AI Agents | Anthropic | https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents |

**支撐什麼論點**：第二季預告——有了重放能力之後，下一步就是把重放變成 eval。第一季不展開。

---

## 開源專案（只作程式碼參照，不作論點來源）

這些專案可以拿來對照寫法、給觀眾當延伸閱讀，但**不能用來支撐理念論點**。

| 專案 | 語言 / 定位 | URL |
|---|---|---|
| pi | TypeScript，agent harness | https://github.com/earendil-works/pi |
| superpowers | skill 方法論 | https://github.com/obra/superpowers |
| Hermes Agent | Python，閉環學習 | https://github.com/nousresearch/hermes-agent |
| Cindy | TypeScript，harness 之上的一層 | https://github.com/makecindy/cindy |
| Agent Skills 開放標準 | 規格 | https://github.com/agentskills/agentskills ／ https://agentskills.io |

### pi 原始碼查證紀錄（2026-07-27，`main` 分支）

EP03 與 EP04 引用了 pi 的工具設計。**這些結論讀自原始碼，不是官方文件**，因此依照本專案的紀律，
標記為**版本相關的事實**，不是永久事實。每季正式錄製前重新確認。

| 查到什麼 | 檔案 | 用在哪 |
|---|---|---|
| harness 層只有四個工具：**read、write、edit、bash** | `packages/agent/src/harness/tools/index.ts` | **EP03 教學錨點** |
| 產品層有七個（多了 grep、find、ls），但 `createCodingTools()` 回傳的預設組合仍是那四個 | `packages/coding-agent/src/core/tools/index.ts` | **EP03 教學錨點** |
| `createReadOnlyTools()` 回傳 `[read, grep, find, ls]`——「唯讀」是一個有名字的工具分組 | 同上 | **EP04 教學錨點**：安全等級是工具的屬性，不是執行時才猜 |

---

## 設計參照（**不作論點來源**，僅供備稿時對照）

| 資料 | 性質 | URL |
|---|---|---|
| 《pi 的設計藝術：構建生產級 Coding Agent 的架構決策》 張漢東 | **個人整理的書**，非 pi 官方文件 | https://zhanghandong.github.io/pi-book/ |

**為什麼單獨一欄**：這本書把 pi 的架構決策整理得很完整，備稿時價值高。
但它是**第三方個人著作**，不是 pi 官方文件，依照本專案的來源紀律**不能拿來支撐任何論點**。
書裡看到的任何事實，要用之前都必須回 pi 原始碼或官方文件核對過（見上方查證紀錄的做法）。

基線版本：pi-mono v0.82.1（2026 年 7 月）。

備稿時的對應章節：

| 章 | 用在哪 |
|---|---|
| Ch08 agentLoop、Ch09 工具執行 | EP02，交叉驗證迴圈形狀 |
| **Ch19 工具設計原則、Ch20 edit、Ch21 read、Ch22 bash、Ch23 find/grep** | **EP03，價值最高** |
| Ch11 會話樹 | EP05，扁平 JSONL 的升級方向，只作延伸閱讀 |
| **Ch04 Provider 不是 Adapter** | **兩季都用**：S1 引它「什麼時候不值得」那一節（單一廠商系統不需要 provider 層）；S2 引正文 |
| Ch05 訊息變換、Ch07 認證、Ch18 Model Registry | 第二季 provider 那一集 |
| Ch12 Compaction | EP06 候選參照；正式採用前必須回第一方來源與實驗驗證 |
| Ch15 Extension、Ch16 Skill | 第二季 |

> ⚠️ **備稿風險**：這是一本**生產級架構**的書，而本連載第一條規矩是可讀性優先、抵抗過度設計。
> 讀它的時候很容易被拉去抄 pi 的抽象。解藥是 Ch04 那節「什麼時候不值得」——
> 想把任何結構搬進來之前，先回答那一節提的問題。

---

## 社群整理（只作延伸閱讀入口）

**不引用其內容作為論點來源**，只在影片說明欄放連結給想繼續挖的觀眾。

| 名稱 | URL |
|---|---|
| awesome-harness-engineering | https://github.com/ai-boost/awesome-harness-engineering |

---

## Provider 選型實測（2026-08-02）

第一季押 **OpenAI 相容格式 + DeepSeek**，不是 Anthropic。依據如下。

### 為什麼不是 Anthropic

`tool_use` / `tool_result` block 結構只有 Anthropic 自己用。
OpenAI 的 `tool_calls` + `role:"tool"` 是事實標準——DeepSeek、Qwen、Kimi、GLM、
Groq、以及本地跑的 Ollama／vLLM 全都講這個格式。

一個教「從零打造 harness」的連載，用只有一家能用的格式本身就矛盾。
觀眾學完想換本地模型，OpenAI 相容路線只要改 `base_url`。

### 為什麼不用 ChatGPT 訂閱 OAuth

Codex CLI 官方支援 ChatGPT 登入（[developers.openai.com/codex/auth](https://developers.openai.com/codex/auth)），
Cline 等第三方也做了整合。但**不採用**，三個理由，都與授權無關：

1. **會吃掉行數預算**——OAuth 要瀏覽器重導、PKCE、token 儲存與 refresh，光認證就上百行。
   EP01–EP06 目前 `src/` 合計 365 行，若三分之一花在登入而非核心能力上，教學主線會被淹沒。
2. **是會碎的地基**——這些端點是官方客戶端的內部實作，不是承諾穩定的公開介面。
   本 repo 是給觀眾 clone 的交付物，不該押在會隨時變動的東西上。
3. **觀眾未必有訂閱**，但誰都能充值一點 API 額度。

（另注：Platform API 沒有 `/oauth/authorize`，不存在標準流程能鑄出記在訂閱帳上的 key；
「Sign in with ChatGPT」截至 2026-04 只在 Codex 工具鏈內出貨。）

### 為什麼整季裸 fetch，不引 SDK

賣點就是「不用任何框架，看見線上真正跑的東西」。
`chat/completions` 的線格式比 Anthropic 的 block 結構單純，裸寫的行數代價可接受。
EP02 的轉折因此改為「**加一個工具，然後你會發現 agent 的本質就是一個 while 迴圈**」——
那本來就是那一集真正的高潮。

### 實測紀錄

`diagnostics/probe-tool-calling.ts`　模型 `deepseek-v4-flash`　每場景 3 次

| 場景 | 結果 | 對教學的意義 |
|---|---|---|
| S1 多輪串接 list→read→回答 | **3/3**（3 輪、4–5 次呼叫） | EP02/EP03 主線演示穩定 |
| S2 單一回覆內多個 tool_calls | **3/3**（單次最多 2 個） | **EP02 翻車點 #4 不必改寫**，併發真的會發生 |
| S3 工具回錯誤後自行恢復 | **3/3** | EP03「錯誤訊息要可行動」、EP04「拒絕要回 tool_result」成立 |

線格式觀察：

- `function.arguments` 一律是字串 ✅
- 每個 `tool_call` 都有 `id` ✅
- 出現過的 `finish_reason`：`tool_calls`、`stop`（無意外值）

⇒ 三項皆符合 OpenAI 規格，教學程式碼可照規格寫，不需為怪行為加補丁。

⚠️ 這是**單一模型在單一時間點**的實測，不是永久事實。換模型或隔一段時間要重跑。

---

## 連結健檢紀錄

論文與官方文章的 URL 會變。**每支影片正式錄製前重新檢查一次**，不要在影片中引用 404。

檢查結果請追加在這一節，格式：日期 + 打不開的連結清單。找不到就直接記錄「打不開」，**不要自己猜替代連結**。

### 健檢紀錄：2026-07-27（首次）

26 條連結全部檢查。方法：curl 跟隨轉址取 HTTP 狀態碼，凡是 4xx／被擋的再用真實瀏覽器複驗一次。

#### ❌ 打不開（真實瀏覽器確認為 404）

| URL | 影響哪一集 |
|---|---|
| https://www.anthropic.com/engineering/writing-effective-tools-for-agents | **EP03 理念錨點的主幹來源** |
| https://www.anthropic.com/engineering/beyond-permission-prompts | **EP04 理念錨點的主幹來源** |

兩條都回 `404 Not Found`（頁面標題 "Not Found — Anthropic"）。
同一次檢查中 `anthropic.com/engineering/` 底下其他連結都是 200，所以**不是站台整體問題，是這兩個路徑本身不存在或已搬移**。

> **未處理，等待人工確認。** 依照本專案的來源紀律，這裡不填猜測的替代連結。
> EP03、EP04 正式錄製前必須先確認正確 URL，或改用其他一手來源支撐該集論點。

#### ⚠️ 被機器人防護擋住，人工複驗後確認存在

| URL | 狀態 |
|---|---|
| https://openai.com/index/harness-engineering/ | curl 403（Cloudflare）→ 瀏覽器可開，標題〈Harness engineering: leveraging Codex in an agent-first world〉✅ |
| https://openai.com/index/unrolling-the-codex-agent-loop/ | curl 403（Cloudflare）→ 瀏覽器可開，標題〈Unrolling the Codex agent loop〉✅ |
| https://techcommunity.microsoft.com/blog/appsonazureblog/context-engineering-lessons-from-building-azure-sre-agent/4481200/ | curl 403、瀏覽器也被 Azure WAF 擋下 → **無法自動驗證**，正式錄製前請手動開一次確認 |
| https://arxiv.org/abs/2604.14228 | 首次逾時（arXiv 限流），重試 200 ✅ |

#### ✅ 其餘 21 條全部 200

Anthropic 其他 5 條、Claude／OpenAI API 文件 3 條、arXiv 4 條、LangChain 1 條、GitHub 與 agentskills.io 共 7 條。

### 健檢紀錄：2026-08-12（EP02–EP05 Phase 1）

- Anthropic〈Writing effective tools for agents — with agents〉的現行路徑確認為 `https://www.anthropic.com/engineering/writing-tools-for-agents`；
- Anthropic〈Beyond permission prompts: making Claude Code more secure and autonomous〉的現行路徑確認為 `https://www.anthropic.com/engineering/claude-code-sandboxing`；
- OpenAI Function Calling 改用現行 Developers 路徑 `https://developers.openai.com/api/docs/guides/function-calling`；
- DeepSeek Tool Calls、OpenAI〈Unrolling the Codex Agent Loop〉、Anthropic Auto Mode、Context Engineering 均可由官方頁開啟；
- Microsoft Azure SRE 文章未作為 EP03 的核心因果證據；正式錄製若要引用該文的具體指標，仍須由人工在瀏覽器重新確認原文、評估口徑與數字。

### 健檢紀錄：2026-08-13（EP06 Phase 1）

- arXiv 2606.10106 的摘要與 HTML 全文可開啟；T3 門檻位於 Constitutive Definition／inclusion test 段；
- OpenAI〈Unrolling the Codex Agent Loop〉可開啟，context growth 與 current compaction 段落仍存在；
- Anthropic〈Effective Context Engineering for AI Agents〉可開啟，compaction、structured note-taking 與 task-aware context 原則仍存在；
- 正式錄製仍要再核對一次；產品文章只用作工程邊界，不把 lexical fixture 的結果外推為產品效果。
