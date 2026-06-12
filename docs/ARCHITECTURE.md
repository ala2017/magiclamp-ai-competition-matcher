# AI 比赛匹配看板 — 架构说明

---

## 总体架构

```
┌──────────────────────────────────────────────────────────────────────┐
│                       数据层（静态 JSON 文件）                        │
│                                                                      │
│  sources.json       → 信息源清单（含适配器配置）                       │
│  user_config.json   → 用户参赛资格画像                                │
│  projects_summary.json → 项目概要（从 PRD 增量同步）                  │
│  match_results.json → 匹配结果（定时任务自动生成）                    │
└────────────────────────────────┬─────────────────────────────────────┘
                                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│                   执行层（Scheduled Task / Codex 宿主）               │
│                                                                      │
│  ai-competition-matcher（每日 01:00 或手动触发）                      │
│    ├─ 1. 同步 PRD → projects_summary.json                           │
│    ├─ 2. 遍历 sources.json，按 access_mode + adapter_id 分发         │
│    │  ├─ search 模式 → 通用搜索                                     │
│    │  └─ crawl 模式 → cheerio / Playwright / API 调用               │
│    ├─ 3. 标准化比赛记录（统一 schema 含结构化 eligibility）           │
│    ├─ 4. 维度2：参赛资格过滤（user_config × competition_eligibility）│
│    ├─ 5. 维度1：关键词重叠 + AI 生成 rationale                       │
│    └─ 6. 写 match_results.json                                      │
└────────────────────────────────┬─────────────────────────────────────┘
                                 ↓
┌──────────────────────────────────────────────────────────────────────┐
│                         展示层（Live Artifact）                       │
│                                                                      │
│  index.html                                                          │
│  ├─ 构建时：JSON 数据文件 → 内联为 var D = {...}                     │
│  ├─ 运行时：三个 Tab                                                │
│  │  ├─ 比赛匹配（表格、排序、筛选）                                  │
│  │  ├─ 项目管理（上传 PRD、查看详情）                                │
│  │  └─ 信息源（增删改、适配器配置、冻结开关）                        │
│  └─ 交互时：window.cowork API 调用宿主环境                           │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 核心设计决策

### 1. 为什么用数据内联而不是 API

看板是 Cowork Live Artifact，运行在 Claude Desktop 侧边栏。没有自己的后端服务，数据通过构建时内联为 `var D = {...}` 方式加载：
- 零运行时依赖
- 打开即渲染，无需等待 I/O
- 不受 `/sessions/xxx/` 路径变化影响

### 2. 为什么用适配器模式

12 个信息源有三种获取方式：
| 模式 | 占比 | 说明 |
|---|---|---|
| 通用搜索 | 9/12 | 搜索引擎可覆盖，无需额外代码 |
| HTTP 爬虫 | 1/12 | CompeteHub，cheerio + got 即可 |
| 浏览器渲染 | 2/12 | Kaggle 和 OpenReview，需 Playwright |

适配器模式将"获取方式"与"数据模型"解耦。新增源时只需配置 adapter_id + adapter_config，无需改匹配逻辑。

### 3. 为什么砍掉百分制打分

| 维度 | 旧方案 | 新方案 |
|---|---|---|
| 分数 | 5维软性打分（0-100） | 关键词重叠数 + 排序 |
| 资格 | 无结构化逻辑 | user_config × eligibility 硬性规则 |
| 理由 | 分数靠 AI 推理 | rationale 保留，数值部分确定性规则 |

旧方案的 5 维打分需要 AI 逐条推理，边际价值低（78 分和 62 分对决策影响不大）。新方案用确定性规则替代数值打分，只在 rationale 处保留 AI 推理。

### 4. 为什么爬虫不重复造轮子

| 场景 | 工具 | 选择原因 |
|---|---|---|
| SSR 页面解析 | cheerio | 类 jQuery API，Node.js 生态最成熟 |
| HTTP 请求 | got | 轻量、支持重试/超时/stream |
| JS 动态页 | Playwright | 已预装在 Codex 环境，社区标准 |

所有爬虫共用这套工具集，差异只在 URL 和选择器。不需要自研框架。

---

## 文件清单

| 文件 | 类型 | 维护方式 | 说明 |
|---|---|---|---|
| `index.html` | 展示 | 构建时生成 | 不含敏感数据，纯渲染 |
| `sources.json` | 数据 | 手动 + UI | 信息源配置，含适配器信息 |
| `user_config.json` | 数据 | 手动 | 用户参赛资格画像 |
| `projects_summary.json` | 数据 | 自动同步 | PRD 目录增量扫描 |
| `match_results.json` | 数据 | 自动生成 | 定时任务产出 |
| `docs/adapters.md` | 文档 | 手动维护 | 适配器定义手册 |
| `docs/ARCHITECTURE.md` | 文档 | 手动维护 | 此文件 |
| `PRD.md` | 文档 | 手动维护 | 产品需求文档 |
| `CLAUDE.md` | 指令 | 手动维护 | 项目记忆/文件写入铁律/Live Artifact 机制 |
| `.codex-plugin/plugin.json` | 插件 | 手动维护 | Codex 插件清单 |

---

## 三版本架构对比

| 组件 | v1 Codex Plugin | v2 GitHub Pages | v3 Web 服务 |
|---|---|---|---|
| 前端 | Live Artifact HTML | 纯静态 HTML/JS | React/Vue SPA |
| 爬虫 | 依赖 Codex 宿主 | GitHub Actions | 后端服务 |
| 数据存储 | 本地 JSON 文件 | GitHub repo JSON | 数据库 |
| 用户配置 | 单用户本地文件 | 单用户配置文件 | 多用户鉴权 |
| 依赖 | Codex Desktop | 浏览器 | 后端服务器 |