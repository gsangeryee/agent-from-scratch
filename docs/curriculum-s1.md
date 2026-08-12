# 《從零手寫 AI Agent》第一季教學大綱

> 第一季：**Agent Harness：Loop・Tools・Context・Control**

---

## 標題結構（單一來源）

三層固定，其他文件一律引用本節，不各自改寫：

| 層級 | 內容 |
|---|---|
| 系列大標題 | 從零手寫 AI Agent |
| 第一季標題 | Agent Harness：Loop・Tools・Context・Control |
| 單集小標題 | `EPNN｜英文要素名：中文問句或結果` |

單集小標題完整清單：

```text
EP01｜Conversation State：少一筆就失憶
EP02｜Agent Loop：誰決定下一步？
EP03｜Tool Interface：讓 Agent 真的動手
EP04｜Control Mechanisms：會先問就安全嗎？
EP05｜Session Persistence：關掉再開還能續接
EP06｜Context Management：Agent 該記住什麼、忘掉什麼？
```

這是內部與教學文檔的命名，**不是 YouTube 發布標題**。發布標題由
`04_Analytics/titling-playbook.md` 決定，通常把要素名與具體交付物放前面，
系列名與 EP 編號只放後綴、簡介或片尾。

歷史名稱《AI Agent 從零打造》與《從零手把手實現一個 AI Agent》已停用。
後者仍留在 `ep01` tag 內的 README，那是當集程式碼快照，不追溯修改。

---

## 全季論點

> **harness 才是主要的效能槓桿，不是模型能力。**

證據：LangChain 只改 harness、不換模型，把編碼 agent 從 Terminal Bench 2.0 第 30 名推進前 5。
（來源：LangChain 工程紀錄，見 [references.md](references.md)。影片中要說清楚這是單一團隊在單一 benchmark 上的結果。）

這句話是整季反覆回扣的主軸。每一集加的那幾十行程式碼，都是在增加 harness 的能力，而模型從頭到尾沒換過。

---

## 第一季的目標

2026 年 6 月的一篇論文給了 agent harness 一個**充要定義**：

> 一個 harness 是包含四個**必要且充分**要素的執行時層——
> **agent loop、工具介面、上下文管理、控制機制**。

論文把這個定義套用在 Claude Code、Codex CLI、Aider、Cline、OpenHands、SWE-agent 上，
用來嚴格區分什麼是 harness、什麼只是包裝器。
（來源：arXiv 2606.10106，見 [references.md](references.md)。）

**第一季的目標就是：做出一個按這個定義夠格叫 harness 的東西。**

六集，零框架。EP01–EP06 都有可執行程式、單集教學計畫與可重現證據；
EP06 以 task-aware turn selection 補上 Context Management，第一季的四個必要要素至此完成最小閉環。

---

## 六集與四要素的對應

| 集 | 主題 | 對應要素 | 主要程式碼增量 |
|---|---|---|---|
| EP01 | Conversation State：少一筆就失憶 | 模型呼叫／對話狀態（前置） | `src/index.ts`（新建，≤60 行） |
| EP02 | Agent Loop：誰決定下一步？ | Agent Loop | `src/index.ts`（總量 ≤100 行） |
| EP03 | Tool Interface：讓 Agent 真的動手 | Tool Interface | `src/tools.ts` |
| EP04 | Control Mechanisms：會先問就安全嗎？ | Control Mechanisms | `src/permissions.ts` |
| EP05 | Session Persistence：關掉再開還能續接 | Context Management 的前置能力 | `src/session.ts` |
| EP06 | Context Management：Agent 該記住什麼、忘掉什麼？ | Context Management | `src/context.ts`（≤60 行）；`src/index.ts`（總量 ≤110 行） |

到 EP05 結束，Agent Loop、Tool Interface、Control Mechanisms 與 Session Persistence 已有可執行教學實現，
但程式仍會把全部 messages 重新送入 request，因此當時仍不能把 Context Management 打勾。
EP06 保留完整 JSONL，並依當前 user turn／tool observation 的詞項重疊挑選完整舊 turn；
選擇與任務內容有關，而且不會切斷 tool call／result 配對，因此完成本系列採用的最小 T3 判準。

EP01 不提前把「只要有 `while` 就算 agent loop」教給觀眾。它先建立模型呼叫與本機對話狀態；
EP02 加入工具、環境回饋與模型決定是否繼續後，才正式完成第一個 agent loop。

---

## 產出形式：六集 = 六支獨立長片

**一集一支，一對一。** 不做直播、不做直播剪輯版。

### 這個決定解除了什麼

原本的直播模式要求 EP01+EP02、EP04+EP05 各自綁成一場，
理由是「一場兩小時的直播必須有完整的情緒弧線，不能把觀眾留在半空中」。

**改成純長片之後，這個約束消失了**，而且消失得剛好：

- **EP01 現在可以理直氣壯地收在「它還不是一個 agent」。**
  這句話當直播的中場休息是把人吊在半空，當一支影片的結尾**是最好的鉤子**——
  觀眾看完會去點下一支。原本的綁定是在遷就直播，不是在服務內容。
- **EP04 單獨結束偏負面這個顧慮也大半消失。**
  一支講安全的影片以「危險命令被攔下來」作結，情緒是完整的。
  EP05 負責交付 Session Persistence，再把「存下來仍不等於管理 context」這個真實缺口交給 EP06。

### 這個決定帶來什麼新約束

| 直播模式 | 長片模式 |
|---|---|
| 每分鐘成本低，可以有停頓、打字、岔題 | **每一秒都是剪過的**，冗餘直接被剪掉 |
| 出錯就是出錯，只能現場救 | **可以重錄**，失敗片段留不留是設計選擇 |
| 「現場隨手寫一個檔案」本身就是真實性證明 | 觀眾無法驗證有沒有套招，**真實性要用別的手法換來**（一鏡到底、或讓觀眾自己指定輸入） |
| 時長按「場」估 | **時長按「集」估**，見下 |

第三條要特別注意。EP02 的演示要讓觀眾相信「它自己決定去讀檔案」，
EP03 要讓觀眾相信「它真的改了自己的原始碼」——這兩個時刻的說服力，
在錄播裡不會自動成立。手法上的處理見內容倉的各集演示腳本。

---

## 理念內容的注入原則

這一節是整份大綱裡最容易被違反的部分。**每次備稿前重讀一次。**

### 一、不做 EP00 導論

理念**按每集一個注入**，不在開頭堆疊。

沒有「第 0 集：什麼是 Agent」。沒有開場十五分鐘的概念鋪陳。
觀眾點進來是要看你寫程式碼的，第一分鐘就要有東西在螢幕上動。

### 二、順序永遠是：先寫出來 → 再解釋為什麼長這樣

**禁用句式**：

- ❌「接下來我們要講的概念是⋯⋯」
- ❌「在開始寫之前，先了解一下⋯⋯」
- ❌「這裡有三個重要的概念，第一個是⋯⋯」

**正確句式**：

- ✅「⋯⋯好，跑起來了。現在回頭看你剛剛寫的這個 while——這個形狀有名字。」

EP02 是這條原則的極端案例：ReAct 論文必須**放在程式碼跑通之後**才拿出來。
先讓觀眾看到自己寫的迴圈會動，再告訴他們這東西 2022 年就被定義過、Codex 今天還是這個結構。
顛倒過來講，同樣的內容會變成一堂無聊的文獻課。

### 三、理念部分有比例上限

| 集 | 理念主題 | 相對份量 |
|---|---|---|
| EP01 | workflow 與 agent 的分界 | 小 |
| EP02 | ReAct 的 Thought / Action / Observation | 小 |
| EP03 | 工具設計就是 agent 的 UX | **大**（這一集的主題本身就是理念） |
| EP04 | 權限判斷不能交給自然語言 | 中 |
| EP05 | Session Persistence 不等於 Context Management | 中 |
| EP06 | 上下文是需要主動經營的資源；忘掉不等於刪掉 | 中 |

**硬上限：理念段落不超過該集片長的 20%，EP03 可以放寬到 30%。**

原本這裡寫的是絕對分鐘數（3–5 / 5 / 8 / 6 / 6），那是按兩小時直播的節奏定的。
**在剪過的長片裡，絕對分鐘數會騙人**——同樣 8 分鐘，在 100 分鐘的直播裡是背景音，
在 25 分鐘的影片裡就是三分之一，整支片會變成講座。

所以改成比例。片長跟著內容完整度走，不先設定目標；Storyboard 與 Package 完成後，再用理念占比作為剪輯檢查點。

**超了要砍。** 不要單集偷渡。

### 四、每個理念都要有一手來源

見 [references.md](references.md)。找不到一手來源支撐的論點，就不講。

### 五、獨立的理念長片排在 EP02 之後

暫名〈為什麼所有 AI Agent 都長得差不多〉。

**排在 EP02 發布之後，不在之前。**
那時觀眾已經親手寫過 loop，理念才有落點——他們會在片子裡認出自己寫過的東西。
放在之前，就只是又一支概念解說片。

EP02 是門檻，不是 EP01。看完 EP01 的人手上只有一個聊天迴圈，
要等 EP02 那個 while 跑起來，「所有 agent 都長得差不多」這句話才有東西可指。

---

## 每集文件的統一結構

每一份 `epNN-*.md` 都是六個段落：

1. **這一集的目標**（一句話）
2. **觀眾到手的東西**
3. **程式碼增量**（改動哪些檔案、行數預算）
4. **理念錨點**（觀念 + 一手來源）
5. **教學錨點**（真正要讓人開竅的那個點）
6. **常見翻車點**

## 標準製作流程

本文件是只需建立一次、之後按證據與回饋修訂的**總體教學計畫**。每支影片從對應的 `epNN-*.md` 開始進入單集循環：

```text
總體教學計畫
  → 每集教學計畫
  → 程式碼、測試、tag 與可見結果驗證
  → 技術驗證門
  → Phase 1 Storyboard
  → 旗旗確認
  → Phase 2 Package
  → 分段錄製／剪輯／QA／發布
  → 7 天／28 天復盤，回饋後續集
```

- 本文件決定整季論點、集數、能力增量、依賴與理念分配；
- `epNN-*.md` 決定本集教什麼、為什麼這樣教；
- 程式碼、測試和 `epNN` tag 證明本集內容真的可以重現；
- Phase 1 決定觀眾敘事，只保留粗粒度拍攝需求；
- Phase 2 才完成完整口播、詳細錄製計畫、最終包裝與製作資產；
- Package 不是成片，正式錄製、剪輯與發布在它之後進行。

本集 tag、教學文件、環境變數、API 線格式、預期輸出或核心證據任一項不一致時，不得進入 Phase 1。先修正技術內容或縮小本集承諾。

### 這個 repo 只放「內容為什麼長這樣」

Storyboard、完整口播、詳細錄製計畫、剪輯點與發布排程**不在這裡**，在內容倉的直接教學長影片目錄：

```
YouTubeStudio/05_Live/05-Agent-From-Scratch-Live/docs/运行流程.md
YouTubeStudio/07_LongVideo/Agent-From-Scratch/EPNN-<long-id>/
```

分界線：**這個 repo 回答「這一集要教什麼、為什麼這樣教，以及技術是否成立」，內容倉回答「觀眾怎樣理解、這一集怎麼製作」。**
兩邊都要改的東西只有一種——某一集的教學錨點變了。那時先改這裡，再改內容倉。

---

## EP06 已驗證路線

單集小標固定為：**Context Management：Agent 該記住什麼、忘掉什麼？**

本集固定三個技術承諾：

- 完整 transcript 繼續寫入 JSONL，selection 只改變這一次 request；
- 當前 turn 永遠保留，舊 turn 依當前內容相關度選取，而且 tool call／result 不拆開；
- 最小 lexical retrieval 不冒充 compaction、semantic search、精準 token budget 或 production memory。

本集教學計畫見 [ep06-context-management.md](ep06-context-management.md)。Phase 1 Storyboard 只使用已通過的窄承諾；
Package 仍須等待旗旗確認 Storyboard 後才建立。

## 第一季完成後的方向

EP06 通過技術驗證後，四要素已有逐項證據。第一季收尾之後再往深處走：

- Hooks 與可程式化的控制點
- Subagent 與任務分解
- 把重放變成 eval

引路的來源是 OpenAI 的《Harness Engineering》——harness 工程本身是一門獨立學科。
