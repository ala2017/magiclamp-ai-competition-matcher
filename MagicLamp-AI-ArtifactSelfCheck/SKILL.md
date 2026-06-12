---
name: magiclamp-ai-artifact-self-check
description: Cowork Live Artifact 自检铁律。防止 JS bug、文件截断、数据路径不通、转义注入。当创建或更新 Cowork Artifact（HTML/JS/CSS 内联文件）时必须使用此技能。触发词：Artifact、Live Artifact、看板、仪表盘、create_artifact、update_artifact、HTML内嵌JS数据渲染。
---

# 神灯 AI·Artifact 自检铁律

## 触发条件

当以下任一操作发生时，必须执行本技能规定的自检流程：

- 创建新 Artifact（`create_artifact`）
- 更新已有 Artifact（`update_artifact`）
- 生成包含 JavaScript 的 HTML 文件用于 Artifact 渲染
- 用户要求"建看板""做仪表盘""做 Live Artifact"

## 核心规则：禁止假设数据已通

**文件完整 ≠ 数据能显示。** 必须做下列四层自检。

---

## 第一层：文件完整性自检

每次写文件后，用 bash 做三件事：

### 1.1 尾部闭合检查
```bash
tail -c 100 "<文件路径>" | grep -q '</html>' && echo "OK" || echo "截断"
```

### 1.2 JS 闭合检查
```bash
grep -c '</script>' "<文件路径>"    # 必须 ≥ 1（有 meta script 时 ≥ 2）
grep -c '</body>' "<文件路径>"      # 必须 = 1
```

### 1.3 关键函数完整性
```bash
grep -c 'function init()' "<文件路径>"   # 必须 ≥ 1
grep -c 'init()' "<文件路径>"            # 必须 ≥ 1 (函数定义 + 调用)
```

**如果任一检查失败——文件被截断。** 不可继续后续检查，必须先修复文件写入链路。

### FUSE 截断应对

Cowork 的 Write 工具通过 FUSE 层写入文件时尾部经常丢失。写在 Python heredoc 中是最可靠的：
```bash
python3 << 'PYEOF'
# 构建完整 HTML 内容
html = "<!DOCTYPE html>..."
# 用 Python open() 直接写
with open(目标路径, 'w', encoding='utf-8') as f:
    f.write(html)
PYEOF
```

---

## 第二层：数据路径自检

### 2.1 数据内联 vs 外部加载

**优先数据内联**：`var D = {...}` —— 零运行时依赖，打开即渲染。

如果必须外部加载（如文件太大），确认以下问题：
- Artifact 运行时的沙箱 `/sessions/<slug>/` 与构建时的 slug **不同**
- `find /sessions` 可能因 Permission denied 找不到其他 session 的文件
- **解决方案**：将数据文件和 Artifact HTML 放在同一目录下，用相对路径

### 2.2 验证数据完整性

```bash
python3 -c "
with open('<html文件>','r') as f:
    c = f.read()
import json, re
m = re.search(r'var D = (.+?);\s*var all', c, re.DOTALL)
if m:
    d = json.loads(m.group(1))
    print(f'matches: {len(d.get(chr(34)+chr(34).join(['matches']),[]))}')
else:
    print('FAIL: no var D found')
"
```

---

## 第三层：JavaScript 语法和注入自检（最关键）

### 3.1 innerHTML/outerHTML 中的 onclick 和引号

**这是本次灾难的根本原因。**

当 JavaScript 通过字符串拼接生成 HTML 时，onclick 属性内的参数**不能直接拼字符串**——引号嵌套会导致 HTML 属性提前闭合。

❌ 错误写法：
```javascript
h += '<span onclick="toggleTag(\'' + tag + '\',this)">'  // 致命！
```

浏览器解析时 `toggleTag('应用创新',this)` 中的 `'` 会与 HTML `"` 交错，导致属性断裂。

✅ 正确写法：
```javascript
// 方案 A：用 &apos; / &#39; 代替单引号
h += '<span onclick="toggleTag(&apos;' + tag + '&apos;,this)">'

// 方案 B：用 data 属性存储参数，事件委托
h += '<span data-tag="' + tag + '" class="clickable-tag">'
// 然后用 addEventListener 统一绑定

// 方案 C：在 onclick 中用 escape 过的字符串字面量
// 对于不含特殊字符的简短参数，可以不用任何引号
h += '<span onclick="event.stopPropagation();toggleTag(this.textContent,this)">'
```

### 3.2 自检命令

在文件中搜索 innerHTML 注入点，检查所有 `onclick="` 内是否有动态拼接的字符串：
```bash
grep -n "onclick=.*'+" <html文件>   # 危险模式
grep -n "onclick=.*\\\+" <html文件> # 转义过的危险模式
```

每一个命中都必须手动审查——确认没有引号嵌套冲突。

### 3.3 base64/文件写入时的字符编码

写入含中文的文件时，用 `TextEncoder` 编码后再 base64：
```javascript
var enc = new TextEncoder().encode(content);
var b64 = btoa(String.fromCharCode.apply(null, enc));
```

直接用 `btoa(unescape(encodeURIComponent(content)))` 在某些环境下有兼容性问题。

---

## 第四层：运行环境自检

### 4.1 window.cowork 依赖

`window.cowork` 只能在 Cowork 侧边栏 Artifact 中访问。任何依赖它的函数（`uploadPRD`、`saveSources`、`doRefresh`）必须在调用前检查就绪：
```javascript
if (window.cowork && window.cowork.callMcpTool) { ... }
```

这些函数不应该在 `init()` 里被调用——它们只在用户主动点击按钮时触发。

### 4.2 版本对比

如果之前有一个能正常显示的版本，用 diff 对比：
```bash
diff <(python3 -c "open('正常版本').read()") <(python3 -c "open('当前版本').read()") | head -200
```

---

## 执行流程

```
写文件
  → 第一层检查（完整性）
    → 不通过：修复 FUSE 截断，回到第一步
  → 第二层检查（数据路径）
    → 不通过：修复数据加载策略
  → 第三层检查（JS 语法注入）
    → 不通过：修复引号/编码问题，回到第一步
  → 第四层检查（运行环境）
  → 全部通过 → 提交 update_artifact
```

## 本次事故复盘

| 错误 | 根因 | 教训 |
|---|---|---|
| 数据不显示 | `toggleTag` 的 onclick 注入中单引号与 HTML 属性引号冲突 | 第三层自检必须做 |
| 文件反复截断 | FUSE Write 不可靠，update_artifact 每次拷文件都丢尾部 | 第一层自检必须做 |
| 两天没发现问题 | 没有逐层排查，一直在改文件写入路径 | 必须按四层顺序自检 |
| 没测 JS 运行时行为 | 只检查了"文件完整""JSON 有效"，没检查"onclick 能执行吗" | 第二层不够，必须做第三层 |

---

## 质量门

- [ ] 第一层：文件完整 → `tail` 看到 `</html>`，`init()` 存在
- [ ] 第二层：数据可达 → `var D` 解析为有效 JSON，matches 数量 > 0
- [ ] 第三层：无注入问题 → 所有 `onclick=` 动态拼接已审查，无引号冲突
- [ ] 第四层：环境正确 → `window.cowork` 调用受到 try/catch 保护，不在 init() 中调用
