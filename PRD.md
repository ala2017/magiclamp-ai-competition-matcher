# AI 比赛匹配看板 — PRD

> 整理自与天火的协作对话。v2 版本含适配器架构、参赛资格引擎、三阶段发布路径。

---

## 1. 产品定义

**一句话**: 自动将项目 PRD 匹配 AI 比赛，支持多信息源适配 + 用户自定义参赛资格 + 可安装可发布。

**核心价值**: 天火有 20+ 项目需要持续关注匹配 AI 比赛，手工搜索效率低、易遗漏。系统每日自动爬取+搜索，资格过滤 + 项目相关性匹配，将"人找比赛"变为"比赛等项目"。

**用户**: 天火（首发自用），后续开源供个人开发者/创业者使用。

---

## 2. 核心工作流

```
┌──────────────────────────────────────────────────────────┐
│                   信息源获取层（适配器分发）               │
│                                                          │
│  sources.json ──→ web_search 适配器 ──→ 通用搜索          │
│  (扩展 schema)  ──→ competehub 适配器 ──→ cheerio 爬虫   │
│                  ──→ kaggle_api 适配器 ──→ API 调用       │
│                  ──→ openreview 适配器 ──→ Playwright     │
└──────────────────────────┬───────────────────────────────┘
                           ↓
               标准化比赛记录（统一 schema）
                    含结构化 eligibility 字段
                           ↓
┌──────────────────────────────────────────────────────────┐
│                   匹配引擎（两维度）                       │
│                                                          │
│  维度2：参赛资格过滤（先执行）                            │
│  user_config.json eligibility_profile                    │
│  × competition_eligibility 结构化字段                     │
│  → 通过/不通过（硬性）                                   │
│                                                          │
│  ↓ 通过                                                  │
│                                                          │
│  维度1：项目相关性（后执行）                              │
│  关键词重叠计数 × 紧急度 × 奖金排序                       │
│  + AI 生成 rationale                                     │
│  → match_results.json                                    │
└──────────────────────────┬───────────────────────────────┘
                           ↓
              match_results.json（含 eligibility_pass + rationale）
                           ↓ 内联
              index.html Live Artifact 看板（三 Tab）
```

### 三个触发方式
| 方式 | 触发 | 场景 |
|---|---|---|
| 定时自动 | 每日凌晨 01:00 | 保证不遗漏 |
| 手动按钮 | 看板内「立即搜索」→ 踢 Scheduled Task | 临时想看最新 |
| 用户对话 | 对 Claude 说"搜比赛" | 对话触发 |

---

## 3. 数据模型

### 3.1 项目概要（projects_summary.json）

```json
{
  "_meta": {"last_sync": "ISO", "total_projects": N},
  "projects": [{
    "id": "proj_001",
    "name": "神灯AI·上镜训练助手（上镜精灵）",
    "tagline": "AI 实时镜头表现力教练——多模态大模型实时分析眼神、口才、语速……",
    "keywords": ["多模态AI", "计算机视觉", "语音合成TTS", "微信小程序", "实时分析", "Qwen-VL", "中文NLP", "教育科技"],
    "stage": "规划阶段/搁置",
    "target_users": "C端（内容创作者、知识博主、面试者、艺考生）",
    "need_opensource": false,
    "product_nature": "商用产品",
    "tech_stack": ["Qwen-VL-Max", "微信小程序", "腾讯云TTS", "云函数"],
    "prd_file": "源 PRD 文件名",
    "prd_mtime": "文档内版本日期",
    "prd_actual_mtime": "文件系统修改时间 ISO",
    "notes": "补充说明"
  }]
}
```

### 3.2 信息源（sources.json）— 扩展 schema

```json
[{
  "id": "s1",
  "name": "天池/阿里云",
  "url": "https://tianchi.aliyun.com/competition",
  "type": "平台",
  "active": true,
  "access_mode": "search",       // "search" | "crawl"
  "adapter_id": "web_search",    // 引用适配器定义
  "adapter_config": {
    "search_terms": ["AI 大赛 2026 天池"],
    "result_count": 10
  }
}, {
  "id": "s11",
  "name": "CompeteHub",
  "url": "https://www.competehub.dev/zh",
  "type": "聚合",
  "active": true,
  "access_mode": "crawl",
  "adapter_id": "competehub",
  "adapter_config": {
    "locale": "zh",
    "max_pages": 5,
    "interval_hours": 24
  }
}, {
  "id": "s12",
  "name": "学术顶会Workshop",
  "url": "https://openreview.net/",
  "type": "学术",
  "active": true,
  "access_mode": "crawl",
  "adapter_id": "openreview",
  "adapter_config": {
    "conference_keywords": ["workshop", "challenge", "competition"]
  }
}]
```

**预置 12 个源**: 天池、Kaggle、AI Studio、和鲸、DataFountain、思否、活动行、36氪、腾讯云、华为云、CompeteHub、学术顶会 Workshop

### 3.3 用户参赛资格配置（user_config.json）

```json
{
  "__description": "每个用户自定义的参赛资格画像，决定哪些比赛可以参加",

  "user": {
    "region": "中国大陆",
    "team_type": "个人",
    "role": "独立开发者",
    "age": 0,                     // 0=不限
    "education": "不限",
    "organization": "",
    "experience": "不限",
    "language": ["中文", "英文"]
  },

  "rules": {
    "exclude_paid": true,
    "exclude_enterprise_only": true,
    "exclude_student_only": false,
    "exclude_region_locked": false,
    "exclude_offline_only": false,
    "exclude_age_restricted": false,
    "exclude_language_mismatch": false
  }
}
```

### 3.4 匹配结果（match_results.json）

```json
{
  "_meta": {
    "last_search": "ISO",
    "total_matches": N,
    "total_competitions_found": N,
    "projects_scanned": N
  },
  "matches": [{
    "match_id": "match_001",
    "project_id": "proj_001",
    "project_name": "神灯AI·上镜训练助手（上镜精灵）",
    "competition_name": "Build in Bilibili·AI创造公开赛",
    "competition_url": "...",
    "register_url": "...",
    "platform": "B站哔哩哔哩",
    "type": "评选",
    "feature_tags": ["应用创新", "个人生产率"],
    "deadline": "2026-08-20T23:59:59+08:00",
    "submit_deadline": "2026-08-20T23:59:59+08:00",
    "prize": "超130万元奖金池，冠军100万元",
    "format": "线上",
    "eligibility": "无限制，全民可参与",
    "free": true,

    "eligibility_pass": true,                    // 维度2结果：资格是否通过

    "keyword_overlap": 4,                        // 维度1：项目关键词 ∩ 比赛标签
    "deadline_days": 69,                         // 剩余天数（排序用）
    "prize_level": "high",                       // high/mid/low/none

    "match_detail": {                            // 保留字段，不再参与打分
      "domain": 32, "stage": 18, "tech": 10,
      "audience": 10, "accessibility": 8
    },

    "rationale": "B站核心创作者群与上镜精灵受众完全重叠；公开做产品的赛制适合原型阶段项目；纯线上无门槛",
    "discovered_at": "ISO"
  }]
}
```

### 3.5 标准化比赛记录（适配器输出）

爬虫/搜索获取的原始数据经适配器处理后，统一为以下格式供匹配引擎使用：

```json
{
  "competition_name": "UiPath AgentHack回归",
  "competition_url": "https://.../zh/competitions/uipath",
  "register_url": "https://...",
  "platform": "UiPath",
  "type": "黑客松",
  "feature_tags": ["机器学习/AI", "企业"],
  "deadline": "2026-07-01T00:00:00+08:00",
  "submit_deadline": "2026-07-01T00:00:00+08:00",
  "prize": "¥360,000",
  "format": "线上",
  "free": true,
  "description": "UiPath全球在线黑客马拉松……",
  "discovered_at": "2026-06-12T01:50:00+08:00",

  "eligibility": {
    "region": "全球",
    "team_type": "个人或团队均可",
    "participant_type": "开发者",
    "age_min": 0,
    "age_max": 0,
    "education": "不限",
    "fee": true,
    "format": "线上",
    "language": "英文",
    "organization": "",
    "group": "",
    "experience": "不限"
  }
}
```

---

## 4. 匹配引擎

### 4.1 两维度模型

```
比赛 × 用户
    ↓
┌─ 维度2：参赛资格过滤（先执行，硬性规则）─┐
│  用户 eligibility_profile × 比赛 eligibility 字段  │
│  → 通过/不通过                                   │
└─────────────────────────────────────────────────┘
    ↓ 通过
┌─ 维度1：项目相关性（后执行，确定性规则）────┐
│  关键词重叠 + 紧急度 + 奖金 × rationale      │
│  → 排序展示                                  │
└─────────────────────────────────────────────┘
```

### 4.2 维度2：参赛资格过滤规则

每一条规则都是二维比较：

| 规则 | 比赛字段 | 用户配置 | 匹配逻辑 |
|---|---|---|---|
| 收费检查 | `fee: false` | `exclude_paid: true` | 收费且排除收费 → 不通过 |
| 企业限定 | eligibility 含"仅限企业" | `role != "企业"` | 企业专享且用户不是企业 → 不通过 |
| 学生限定 | eligibility 含"仅限学生" | `exclude_student_only: true` | 学生专享且排除 → 不通过 |
| 地域锁定 | eligibility.region | user.region | 排除且不匹配 → 不通过 |
| 仅线下 | format === "线下" | 无线下参赛意愿 | 排除且不愿去 → 不通过 |
| 年龄限制 | eligibility.age 区间 | user.age 不在区间内 | 不通过 |
| 语言不匹配 | eligibility.language | user.language 不包含 | 不通过 |

全部规则通过 → `eligibility_pass: true`

### 4.3 维度1：项目相关性指标

不再产出百分制分数。改用多维可排序指标：

| 指标 | 计算方式 | 用途 |
|---|---|---|
| `keyword_overlap` | 项目 keywords × 比赛 feature_tags，语义重叠计数 | 默认排序 |
| `deadline_days` | deadline - now | 按紧急度排序 |
| `prize_level` | 奖金高/中/低/无（AI 判断） | 按价值排序 |

**看板排序**：用户自行选择排序维度（默认 keyword_overlap 降序）。

### 4.4 Rationale（保留）

AI 综合项目 PRD 和比赛信息，用自然语言描述匹配理由。这是唯一需要 AI 推理的部分，不参与数值计算。

---

## 5. 看板 UI

### 5.1 三 Tab 架构

| Tab | 功能 |
|---|---|
| **比赛匹配** | 平铺表格：相关性/项目/比赛/奖金/报名截止/提交截止/链接/特征标签/资格状态。支持按项目、特征标签、资格过滤、排序维度筛选。 |
| **项目管理** | 上传 PRD 文件（.md）、查看已录入项目详情（弹窗） |
| **信息源** | 增删改信息源，编辑名称/URL/类型/适配器/access_mode，冻结/激活开关 |

### 5.2 平铺表格列定义

| 列 | 内容 |
|---|---|
| 相关性 | 关键词重叠数，或自定义排序值 |
| 项目 | 项目名 |
| 比赛 | 比赛全称 + 平台名 |
| 奖金 | 奖金说明文字 |
| 报名截止 | 日期 + 剩余天数，<7 天红色警告 |
| 提交截止 | 同上 |
| 资格状态 | 通过/不通过 + 原因（hover 查看） |
| 链接/特征 | 报名链接 + 原始页面链接 + 特征标签列表 |

### 5.3 数据加载策略

**数据内联**：match_results.json 在构建看板 HTML 时直接内联为 `var D = {...}`，零 MCP 调用、零文件系统依赖、打开即渲染。

**写回数据到文件**：sources.json/user_config.json 修改后通过 `callMcpTool("mcp__workspace__bash", ...)` 写回本地文件。注意：看板 HTML 中的 var D 是构建时内联的，修改后需重新构建才能反映。

---

## 6. Scheduled Task

taskId: `ai-competition-matcher`
cron: `0 1 * * *`（每日凌晨 01:00）

### 执行步骤
1. 读 projects_summary.json，增量同步 PRD 目录
2. 读 sources.json，遍历 active=true 的源
3. 对每个源按 access_mode + adapter_id 分发到对应适配器
4. 适配器执行数据获取（通用搜索 / cheerio 爬虫 / Playwright 渲染等）
5. 标准化为统一比赛记录格式（含结构化 eligibility 字段）
6. 维度2：每条比赛 × 用户配置做资格过滤
7. 维度1：通过的比赛做关键词重叠计算 + AI 生成 rationale
8. 写 match_results.json

---

## 7. 适配器架构（新）

### 7.1 双模式设计

| 模式 | 适配器 | 工具 | 适用源 |
|---|---|---|---|
| `search` | `web_search` | 通用搜索 API | 天池、AI Studio、和鲸、DataFountain、思否、活动行、36氪、腾讯云、华为云 |
| `crawl` | `competehub` | `cheerio` + `got` | CompeteHub（Next.js SSR 站） |
| `crawl` | `kaggle_api` | Kaggle 官方 API | Kaggle |
| `crawl` | `openreview` | `Playwright` | 学术顶会 Workshop |

### 7.2 工具选型

| 工具 | 场景 | 安装 |
|---|---|---|
| `cheerio` | SSR 页面（CompeteHub 等），类 jQuery 解析 DOM | Node.js 包 |
| `got` | HTTP 请求（SSR 页面直接拿 HTML） | Node.js 包 |
| `Playwright` | JS 动态渲染页（Kaggle、某些学术站） | 已预装 |

**原则**：不重复造轮子。所有爬虫适配器复用同一套底层工具，只差异在 URL 模式和选择器。

### 7.3 适配器文档（adapters.md）

独立文件维护，每个适配器写明：

```
adapter_id: competehub
工具:       cheerio + got
入口URL:    https://www.competehub.dev/zh/competitions?page={N}
提取逻辑:   .card-title → competition_name
            .prize-text → prize
            .deadline-text → 推算 deadline
            badge标签 → feature_tags + type
详情页:     /zh/competitions/:slug → register_url + eligibility + format
```

---

## 8. 参赛资格字段全集

标准化比赛记录中的 `eligibility` 对象字段定义：

| 字段 | 类型 | 说明 | 提取自 |
|---|---|---|---|
| `region` | string | 参赛地区范围（全球/中国大陆/特定国家） | eligibility 文本 |
| `team_type` | string | 个人/团队/均可 | eligibility 文本 |
| `participant_type` | string | 开发者/学生/企业/研究者/不限 | eligibility 文本 |
| `age_min` | int | 最小年龄（0=不限） | eligibility 文本 |
| `age_max` | int | 最大年龄（0=不限） | eligibility 文本 |
| `education` | string | 学历要求（不限/本科/硕士） | eligibility 文本 |
| `fee` | bool | 是否免费 | free 字段 |
| `format` | string | 线上/线下/混合 | format 字段 |
| `language` | string | 比赛语言 | 比赛描述 |
| `organization` | string | 限制的组织名 | eligibility 文本 |
| `group` | string | 组别（学生组/专业组） | eligibility 文本 |
| `experience` | string | 经验要求 | eligibility 文本 |

---

## 9. 三阶段发布路径

| 版本 | 目标 | 形态 | 关键依赖 |
|---|---|---|---|
| **v1** | 开源 Codex 插件 | GitHub 仓库 + `.codex-plugin/plugin.json` + `CLAUDE.md` + Live Artifact HTML | Codex Desktop 宿主环境 |
| **v2** | GitHub Pages 静态站 | 纯静态 HTML/JS/CSS + GitHub Actions 定时爬虫 | GitHub Actions 代管爬虫 + 匹配，输出 JSON |
| **v3** | 独立 Web 服务 | 完整前后端分离 | Node.js/Python 后端 + 数据库 + 用户鉴权 |

### 9.1 v1 Codex Plugin 结构

```
项目根/
├── .codex-plugin/
│   └── plugin.json            # 插件清单
├── skills/
│   └── ai-competition-matcher/
│       ├── SKILL.md           # 技能指令
│       ├── assets/            # 图标
│       └── references/        # 参考文档
├── CLAUDE.md                  # 项目指令
├── index.html                 # Live Artifact 看板
├── sources.json               # 信息源
├── user_config.json           # 用户参赛资格配置
├── match_results.json         # 匹配结果（自动生成）
├── projects_summary.json      # 项目概要
├── docs/
│   ├── adapters.md            # 适配器文档
│   └── ARCHITECTURE.md        # 架构说明
└── README.md
```

安装方式：用户在 Codex 中添加个人插件，指向 GitHub repo URL。

### 9.2 v2 GitHub Pages

- 构建脚本：构建时读取 data JSON 文件，生成纯净 HTML（不含 `cowork` API 依赖）
- 定时刷新：GitHub Actions 按 cron 触发爬虫 + 匹配，提交生成的 JSON
- 纯静态：用户浏览即可，无需 Claude Desktop

### 9.3 v3 Web 服务

- 后端 Node.js/Python
- 用户鉴权 + 多用户数据隔离
- 数据库持久化
- 自定义 eligibility_profile

---

## 10. 已知问题 & 技术约束

### 10.1 Cowork Live Artifact 专有约束

1. **FUSE 层文件截断**：Write 工具写入 >5KB 的 HTML 文件时尾部经常丢失。必须用 Python heredoc 或 PowerShell WriteAllText 写入。
2. **window.cowork API**：只在 Artifact 侧边栏内可用。`callMcpTool` 和 `runScheduledTask` 不能在 `init()` 中自动调用。
3. **数据内联**：`var D = {...}` 是首选加载方式，零运行时依赖。
4. **HTML 注入防护**：所有 `onclick` 中的动态参数必须用 `&apos;` 代替 `\'`，避免引号嵌套。

### 10.2 产品约束

1. **跨 session 路径变化**：不允许硬编码 `/sessions/xxx/` 路径
2. **sources.json 修改不自动同步看板**：修改后需重新构建 index.html
3. **CompeteHub 无公开 API**：只能通过 HTML 爬取获取数据

---

*生成时间: 2026-06-12 | v2 版本更新*