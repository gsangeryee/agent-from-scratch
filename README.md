# agent-from-scratch

直播／影片連載《從零手把手實現一個 AI Agent》的配套程式碼庫。

不使用任何 agent 框架。第一季用大約三百行 TypeScript，從一個裸的 `fetch` 開始，
做出一個符合學術上充要定義的 **agent harness**——agent loop、工具介面、上下文管理、控制機制，四個要素都齊。

> ⚠️ 這個程式碼庫以**可讀性**為目標，不是生產級實現。
> 它刻意省略了錯誤處理、重試、超時、串流、併發控制等等在真實產品裡必要的東西。
> 請不要直接拿去跑生產環境。

---

## 環境要求

- Node.js 22 以上（需要全域 `fetch`）
- 一組 Anthropic API key

## 安裝與執行

```bash
npm install
export ANTHROPIC_API_KEY=sk-ant-...
npx tsx src/index.ts
```

想看送出去的原始 request / response JSON：

```bash
DEBUG=1 npx tsx src/index.ts
```

不想每次 `export`，可以複製 `.env.example` 成 `.env`，然後用 Node 內建的 `--env-file`：

```bash
npx tsx --env-file=.env src/index.ts
```

（第一季刻意不引入 `dotenv`——少一個依賴，多一分可讀性。）

---

## 如何跳到任意一集

這個 repo 是**單一演進程式碼庫**，不是每集一個資料夾。
每一集結束都打了一個 git tag，直接 checkout 就能跳到那一集的起點：

```bash
git checkout ep02
```

回到最新進度：

```bash
git checkout main
```

---

## 第一季：五集

| 集 | 主題 | 對應 harness 要素 | 文件 |
|---|---|---|---|
| EP01 | 裸迴圈：這還不是 Agent | agent loop | [ep01-bare-loop.md](docs/ep01-bare-loop.md) |
| EP02 | 第一個工具：Agent 的本質是一個 while 迴圈 | agent loop | [ep02-first-tool.md](docs/ep02-first-tool.md) |
| EP03 | 四件套與工具設計 | 工具介面 | [ep03-four-tools.md](docs/ep03-four-tools.md) |
| EP04 | 權限：控制機制 | 控制機制 | [ep04-permissions.md](docs/ep04-permissions.md) |
| EP05 | 會話持久化與重放 | 上下文管理 | [ep05-persistence.md](docs/ep05-persistence.md) |

完整教學大綱（含直播場次拆分、理念注入原則）：[docs/curriculum-s1.md](docs/curriculum-s1.md)

---

## 一手資料

連載裡講的每一個觀念、引用的每一個數字，來源都列在 [docs/references.md](docs/references.md)。
只收官方工程文章、arXiv 論文、開源專案自己的文件——不引第三方部落格與聚合站。
