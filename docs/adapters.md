# 信息源适配器手册

> 定义每个适配器的行为、配置参数、提取规则。当新增信息源需要新适配器时，先在此文档中定义再实现。

---

## 适配器索引

| 适配器 ID | 模式 | 所需工具 | 适用源 |
|---|---|---|---|
| `web_search` | search | 通用搜索 API | 天池、AI Studio、和鲸、DataFountain、思否、活动行、36氪、腾讯云、华为云（9 个源） |
| `competehub` | crawl | `cheerio` + `got` | CompeteHub 聚合站 |
| `kaggle_api` | crawl | Kaggle 官方 API / `Playwright` | Kaggle |
| `openreview` | crawl | `Playwright` | 学术顶会 Workshop（OpenReview） |

---

## web_search（搜索模式）

**适配器 ID**: `web_search`

**适用场景**: 可通过通用搜索引擎获取比赛信息的平台。绝大多数平台不需要独立爬虫，搜索 API 返回的 snippet 足以提取比赛标题、URL、摘要。

**工具链**: 通用搜索引擎（由 Codex/Claude 宿主环境提供）

**入口**: 搜索 API，关键词由 `adapter_config.search_terms` 指定

**配置参数**:

| 参数 | 类型 | 必需 | 默认值 | 说明 |
|---|---|---|---|---|
| `search_terms` | string[] | 是 | — | 搜索关键词列表，至少 1 条 |
| `result_count` | number | 否 | 10 | 每次搜索需要的结果数 |

**配置示例**:

```json
{
  "search_terms": ["AI 大赛 2026 天池", "天池 开发者大赛 报名"],
  "result_count": 10
}
```

**提取规则**:

| 标准化字段 | 提取来源 |
|---|---|
| `competition_name` | 搜索结果标题 |
| `competition_url` | 搜索结果链接 |
| `platform` | 域名解析 |
| `type` | 从标题/摘要推断（数据科学/黑客松/创业/学术/评选） |
| `deadline` | 从摘要提取日期或未找到时填 latest |
| `prize` | 从摘要提取 |
| `free` | 默认 true |
| `description` | 搜索结果摘要 |
| `eligibility` | 从详情页补充 |

**局限性**: 依赖搜索引擎的索引覆盖和时效性。新发布的比赛可能未被索引。

---

## competehub（爬虫模式）

**适配器 ID**: `competehub`

**适用场景**: CompeteHub（AI赛事通，ai77.dev）是一个 Next.js SSR 中文 AI 比赛聚合站。约 318 页 × 24 条/页 ≈ 7600 条比赛。无公开 API。

**工具链**: `cheerio`（HTML 解析）+ `got`（HTTP 请求）

**入口 URL**: `https://www.competehub.dev/zh/competitions?page={N}`

**配置参数**:

| 参数 | 类型 | 必需 | 默认值 | 说明 |
|---|---|---|---|---|
| `locale` | string | 否 | "zh" | 语言（zh/en） |
| `max_pages` | number | 否 | 5 | 最多爬取页数（前 N 页通常覆盖最新比赛） |
| `interval_hours` | number | 否 | 24 | 爬取间隔，防止被封 |

**配置示例**:

```json
{
  "locale": "zh",
  "max_pages": 5,
  "interval_hours": 24
}
```

**列表页提取规则**:

一条比赛卡片在 HTML 中的结构：

```html
<a class="block" href="/zh/competitions/{slug}">
  <div data-slot="card">
    <!-- 类型 badge -->
    <span data-slot="badge" class="bg-blue-200">数据算法赛</span>
    <!-- 比赛名 -->
    <h3 class="font-semibold text-sm">UiPath AgentHack回归</h3>
    <!-- 描述 -->
    <p class="text-xs text-muted-foreground">这是UiPath全球在线黑客马拉松...</p>
    <!-- 特征标签 -->
    <span data-slot="badge">机器学习/AI</span>
    <span data-slot="badge">企业</span>
    <!-- 奖金 -->
    <div class="font-bold text-sm text-green-600">¥360,000</div>
    <!-- 截止 -->
    <svg class="lucide-clock"><span>17 天后截止</span>
  </div>
</a>
```

| 标准化字段 | 选择器 / 提取逻辑 |
|---|---|
| `competition_name` | `h3.font-semibold` 文本 |
| `competition_url` | 外层 `a` 标签的 `href`，拼接 `https://www.competehub.dev{path}` |
| `description` | `p.text-muted-foreground` 文本 |
| `type` | 卡片内第一个 badge：数据算法赛/黑客松/AI Agent 挑战赛 → 映射到标准化 type |
| `feature_tags` | 卡片内所有 badge（除 type badge 外） |
| `prize` | `.text-green-600` 文本，若不存在则标记为无 |
| `deadline` | "X 天后截止" → 相对日期计算为 ISO 字符串 |
| `free` | 默认 true |
| `platform` | 主办方名称（需从详情页补充） |
| `register_url` | 需从详情页补充 |
| `format` | 需从详情页补充 |
| `eligibility` | 需从详情页补充 |

> **详情页补充策略**：首次批处理时，先爬列表页获取标题/奖金/截止/URL，然后对前 N 条新比赛访问详情页补全 register_url/format/eligibility 字段。

**Badge → type 映射**:

| badge 文本 | 标准化 type |
|---|---|
| 数据算法赛 | 数据科学 |
| 黑客松 | 黑客松 |
| AI Agent 挑战赛 | 评选 |
| 创业大赛 | 创业 |
| 学术竞赛 | 学术 |

---

## kaggle_api（爬虫模式）

**适配器 ID**: `kaggle_api`

**适用场景**: Kaggle 有官方 API（`kagglehub` Python 包或 REST API）。优先用 API，回退到 Playwright 爬取。

**工具链**: `kagglehub` Python 包（首选）/ `Playwright`（回退）

**入口**: `kagglehub.competitions_list()` 或 `https://www.kaggle.com/competitions`

**配置参数**:

| 参数 | 类型 | 必需 | 默认值 | 说明 |
|---|---|---|---|---|
| `sort_by` | string | 否 | "latest" | latest/most_votes/best |
| `limit` | number | 否 | 20 | 最多获取比赛数 |
| `use_api_first` | boolean | 否 | true | 是否优先用 API |

**配置示例**:

```json
{
  "sort_by": "latest",
  "limit": 20,
  "use_api_first": true
}
```

**提取规则**（API 模式）:

| 字段 | API 路径 |
|---|---|
| `competition_name` | `competition.title` |
| `competition_url` | `https://www.kaggle.com/c/{ref}` |
| `prize` | `competition.reward` |
| `deadline` | `competition.deadline` |
| `free` | 默认 true |
| `type` | 默认"数据科学" |
| `platform` | "Kaggle" |

**提取规则**（Playwright 回退模式）:

| 字段 | 选择器 |
|---|---|
| `competition_name` | `.competition-title` |
| `deadline` | `.competition-deadline` |
| `prize` | `.competition-prize` |
| `free` | 默认 true |

---

## openreview（爬虫模式）

**适配器 ID**: `openreview`

**适用场景**: 学术顶会的 Workshop / Challenge 页面。OpenReview 是纯 JS 渲染，需要 Playwright。

**工具链**: `Playwright`

**入口**: `https://openreview.net/` 搜索 Workshop/Challenge 相关会议

**配置参数**:

| 参数 | 类型 | 必需 | 默认值 | 说明 |
|---|---|---|---|---|
| `conference_keywords` | string[] | 是 | — | 匹配的关键词，如 workshop, challenge, competition |
| `search_years` | number[] | 否 | [2026] | 关注的年份 |

**配置示例**:

```json
{
  "conference_keywords": ["workshop", "challenge", "competition"],
  "search_years": [2026]
}
```

**提取规则**:

| 字段 | 提取方式 |
|---|---|
| `competition_name` | 页面标题或论坛标题 |
| `competition_url` | 页面 URL |
| `type` | 默认"学术" |
| `deadline` | 页面中提取的截止日期（CFP deadline） |
| `free` | 默认 true |
| `platform` | "OpenReview" |
| `eligibility.region` | 默认"全球" |
| `eligibility.participant_type` | 默认"研究者" |

---

## 添加新适配器的流程

1. 在本文档中定义一个适配器区块（适配器 ID、工具链、入口 URL、配置参数、提取规则）
2. 在 scheduled task 代码中实现适配器的数据获取逻辑
3. 在 sources.json 中添加对应信息源，`adapter_id` 引用新适配器
4. 配置 `adapter_config` 参数
5. 测试运行，验证输出格式符合标准化比赛记录 schema