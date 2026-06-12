<p align="center">
  <img src="docs/assets/logo.png" alt="MagicLamp AI Competition Matcher" width="180" />
</p>

<h1 align="center">MagicLamp · AI 比赛匹配看板</h1>

<p align="center">
  <b>自动将项目 PRD 匹配合适的 AI 比赛</b>
  <br />
  多信息源适配器（搜索+爬虫） · 用户自定义参赛资格 · Live Artifact 看板
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Codex%20Plugin-v1.0.0-gold" alt="Codex Plugin" />
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License" />
  <img src="https://img.shields.io/badge/PR-欢迎-brightgreen" alt="PRs Welcome" />
  <img src="https://img.shields.io/badge/AI%20驱动-灵芸%20×%20DeepSeek-8A2BE2" alt="AI" />
</p>

---

## 📖 概述

MagicLamp AI 比赛匹配看板是一个面向独立开发者/创业者的 AI 比赛匹配工具。

**核心价值**: 你有 20+ 项目需要持续关注匹配 AI 比赛，手工搜索效率低、易遗漏。系统每日自动搜索 + 资格匹配，将"人找比赛"变为"比赛等项目"。

<details open>
<summary><b>✨ 核心特性</b></summary>

| 特性 | 说明 |
|---|---|
| 🎯 **双模式适配器架构** | 通用搜索 + 定点爬虫，覆盖 12+ 信息源 |
| 🏆 **两维度匹配引擎** | 资格硬过滤 → 相关性排序，不留模糊分 |
| 🔌 **插件式信息源** | 新增源只需配置 adapter_id + adapter_config |
| 👤 **自定义参赛资格** | 地区、角色、团队、年龄、语言……全可配 |
| 📊 **Live Artifact 看板** | 信息源管理、比赛匹配、项目 PRD 三 Tab |
| 📦 **可安装可发布** | v1 Codex Plugin → v2 GitHub Pages → v3 Web Service |

</details>

---

## 🏗 架构

```
sources.json ──→ run_adapters.js ──→ competitions_raw.json
(12个源+适配器)   (调度器+去重)      (标准化比赛记录)
                     │
                competehub.js ───→ Playwright 爬 CompeteHub
                     │
                filter_eligibility.js ──→ eligibility.json
                (7条资格规则 × 用户配置)  (标注通过/不通过)
                     │
               （匹配引擎 + AI rationale）
                     │
                match_results.json ──→ index.html 看板
```

### 信息源

| 源 | 模式 | 适配器 | Covers |
|---|---|---|---|
| 天池/阿里云 | search | web_search | 9 个搜索型源 |
| Kaggle | crawl | kaggle_api | 官方 API |
| CompeteHub | crawl | competehub | Playwright 爬虫 |
| 学术顶会 Workshop | crawl | openreview | OpenReview |

---

## 🚀 快速开始

### 作为 Codex Plugin 安装

```bash
git clone https://github.com/ala2017/magiclamp-ai-competition-matcher.git
# 在 Codex 中添加个人插件，指向此目录
# 或运行:
cd magiclamp-ai-competition-matcher
codex plugins add .
```

### 手动运行爬虫

```bash
cd scripts
npm install          # 安装依赖（got, cheerio, playwright）
npm run crawl:competehub  # 爬 CompeteHub
npm run filter       # 运行资格过滤
npm run all          # 全流程：爬取 + 过滤
```

### 配置参赛资格

编辑 `user_config.json`:

```json
{
  "user": {
    "region": "中国大陆",
    "team_type": "个人",
    "role": "独立开发者",
    "language": ["中文", "英文"]
  },
  "rules": {
    "exclude_paid": true,
    "exclude_enterprise_only": true,
    "exclude_student_only": false
  }
}
```

---

## 📁 项目结构

```
magiclamp-ai-competition-matcher/
├── .codex-plugin/              # Codex 插件（v1 发布形态）
│   ├── plugin.json
│   └── marketplace.json
├── skills/
│   └── ai-competition-matcher/
│       └── SKILL.md            # AI 技能指令
├── scripts/
│   ├── adapters/
│   │   └── competehub.js       # CompeteHub 爬虫
│   ├── run_adapters.js         # 适配器调度
│   ├── filter_eligibility.js   # 资格过滤引擎
│   └── package.json
├── docs/
│   ├── adapters.md             # 适配器定义手册
│   └── ARCHITECTURE.md         # 架构说明
├── index.html                  # Live Artifact 看板
├── sources.json                # 信息源（扩展 schema）
├── user_config.json            # 用户参赛资格
├── match_results.json          # 匹配结果
├── projects_summary.json       # 项目概要
├── PRD.md                      # 产品需求文档
├── CLAUDE.md                   # 项目记忆
└── README.md                   # 本文件
```

---

## 📊 三版本发布路径

| 版本 | 形态 | 后端 |
|---|---|---|
| **v1** ✅ | Codex 插件（当前） | 宿主 AI 环境 |
| **v2** 🚧 | GitHub Pages 静态站 | GitHub Actions 代管 |
| **v3** 🚧 | 独立 Web 服务 | 后端 + 数据库 + 鉴权 |

---

## 🛠 技术栈

| 类别 | 工具 | 用途 |
|---|---|---|
| 爬虫 | Playwright | 浏览器自动化（Next.js 渲染） |
| 爬虫 | cheerio + got | SSR 页面解析 |
| 数据 | JSON | 零依赖数据存储 |
| UI | HTML/CSS/JS | Live Artifact 看板 |
| 插件 | Codex Plugin | v1 发布形态 |

---

## 🤝 贡献

欢迎 PR！请确保：

1. 新增适配器时先在 `docs/adapters.md` 中定义
2. 新增信息源字段时同步更新 `sources.json` schema
3. 修改看板 HTML 后用 MagicLamp 自检（`MagicLamp-AI-ArtifactSelfCheck/SKILL.md`）

---

## 📄 License

MIT © 2026 [天火 & 灵芸](https://github.com/ala2017)

---

<p align="center">
  <sub>Made with ❤️ by 天火 · Powered by 灵芸 & DeepSeek V4 Pro</sub>
</p>