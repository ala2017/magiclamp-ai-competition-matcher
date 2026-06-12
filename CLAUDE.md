# 文件写入铁律（此文件由灵芸管理）

## 规则：禁用 Write/Edit 工具写入 HTML 文件

对于任何 >5KB 的 HTML 文件（尤其是 Artifact 看板文件），禁止直接使用 Write 或 Edit 工具。

必须使用以下方式之一写入：

### 方式一：Python heredoc（首选）
```bash
python3 << 'PYEOF'
with open('/path/to/file.html', 'w', encoding='utf-8') as f:
    f.write(html_content)
PYEOF
```

### 方式二：cat heredoc
```bash
cat > /path/to/file.html << 'HTMLEOF'
... html content ...
HTMLEOF
```

### 写入后必须验证（强制）
```bash
python3 -c "
import subprocess as sp
r = sp.run(['tail', '-c', '80', '/path/to/file.html'], capture_output=True, text=True)
print('OK' if '</html>' in r.stdout else 'TRUNCATED')
r2 = sp.run(['grep', '-c', 'init()', '/path/to/file.html'], capture_output=True, text=True)
print(f'init() count: {r2.stdout.strip()}')
"
```

## 原因

FUSE 层在 Linux VM → Windows 主机文件映射时，大文件的 Write/Edit 操作会截断尾部。这是已知的 Claude Desktop + Cowork 平台的系统性问题（参考 GitHub #15060），没有官方修复。

Python heredoc 在 VM 内部完成完整写入后才通过 FUSE 同步，截断概率大幅降低。

## 适用范围

- dashboard.html
- index.html（Artifact 文件）
- 任何 >5000 字节且包含 JavaScript 的 HTML 文件
# Cowork Live Artifact 工作机制（此节由灵芸整理）

## 什么是 Cowork Live Artifact

Live Artifact 是 Claude Desktop 的侧边栏嵌入式交互面板。本质是一个独立运行的 HTML 页面，通过 `<script type="application/json" id="cowork-artifact-meta">` 标签标识身份，拥有访问宿主环境的特殊 API。

## 核心技术约束

### 1. 文件系统：FUSE 映射 + 截断风险
- Linux VM 内的文件系统通过 FUSE 层映射到 Windows 宿主机
- 使用 Write/Edit 工具写入 >5KB 的 HTML 文件时，尾部经常丢失
- 可靠写入方式：Python `open()` 或 PowerShell `Set-Content` / `Out-File` 直接写文件
- 写入后必须验证尾部完整性：检查 `</html>`、`</script>`、`init()` 是否存在

### 2. `window.cowork` API（仅在 Artifact 侧边栏内可用）
| 方法 | 用途 | 示例 |
|---|---|---|
| `window.cowork.callMcpTool(name, args)` | 调用宿主环境 MCP 工具执行命令 | `callMcpTool("mcp__workspace__bash", { command: "echo hello" })` |
| `window.cowork.runScheduledTask(taskId)` | 触发后台定时任务 | `runScheduledTask("ai-competition-matcher")` |

- 这些函数不可在 `init()` 中被自动调用（依赖用户点击触发）
- 调用失败时应 catch 异常并 toast 提醒用户

### 3. 数据加载策略

**首选：数据内联**
```
var D = { matches: [...], projects: [...], sources: [...], ... };
```
- 零运行时依赖
- 打开即渲染，无需额外 I/O
- 所有 Tab（比赛匹配 / 项目管理 / 信息源）共享同一个 D 对象
- 跨 Tab 的操作（如添加信息源后需影响匹配结果）需要手动刷新看板

**写回数据到文件**
- `sources.json` 修改后通过 `callMcpTool("mcp__workspace__bash", ...)` 写回本地文件
- base64 编码避免 shell 转义问题：`TextEncoder → btoa` 链
- 注：看板 HTML 中的 `var D.sources` 是构建时内联的，修改 sources.json 后不会自动更新看板

### 4. Artifact 元数据脚本标签
```html
<script type="application/json" id="cowork-artifact-meta">
{"name":"看板名称","schemaVersion":1,"description":"描述","mcpTools":[...],"mcpServerNames":[...]}
</script>
```
- 必须手动插入 HTML 头部（在 `<html>` 之前）
- `update_artifact` 工具会自动插入此标签，但每次调用会重新读取源文件并可能触发 FUSE 截断

### 5. 定时任务（Scheduled Task）
- `taskId: "ai-competition-matcher"`
- cron: `0 1 * * *`（每日凌晨 01:00）
- 执行步骤：扫描 PRD 目录 → 读 sources.json → 多渠道搜索 → 硬性过滤 + 软性打分 → 写 match_results.json
- 看板本身不直接调用搜索逻辑，只通过 `runScheduledTask` 触发

## 本项目的 Artifact 架构

```
build-time:  match_results.json + projects_summary.json + sources.json
                   ↓ 合并内联为 var D = {...}
                index.html (Live Artifact)
                   ↓
run-time:    浏览器渲染 → 用户交互
                   ↓ 点击按钮触发
             window.cowork.callMcpTool / runScheduledTask
```

## 开发注意事项
1. **所有 onclick 中的动态参数**：必须用 `&apos;` 替代 `\`'`，避免引号嵌套导致 HTML 属性断裂
2. **URL 路径不要硬编码 `/sessions/xxx/`**：session slug 每次运行不同
3. **saveSources() 路径**：当前硬编码的 `/sessions/lucid-relaxed-johnson/mnt/` 是旧版 session 路径，需要改为写本地工作目录
4. **跨 Tab 数据一致性**：sources.json 修改后需重新构建看板才能反映在 var D 中
5. **match_results.json 是唯一数据源**，index.html 只是它的渲染器
