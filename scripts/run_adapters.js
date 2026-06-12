/**
 * AI 比赛匹配看板 — 适配器调度入口
 * 读取 sources.json → 按 adapter_id 分发到对应适配器 → 输出 competitions_raw.json
 *
 * 使用方式:
 *   node run_adapters.js
 *   或
 *   cd scripts && npm run run
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');

// 确保 data 目录存在
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

async function main() {
  // 1. 读取 sources.json
  const sourcesRaw = fs.readFileSync(path.join(ROOT, 'sources.json'), 'utf-8');
  const sources = JSON.parse(sourcesRaw);
  const activeSources = sources.filter(s => s.active);

  console.log(`[dispatcher] 信息源总数: ${sources.length}, 活跃: ${activeSources.length}`);

  // 2. 按 adapter_id 分组
  const byAdapter = {};
  for (const src of activeSources) {
    const aid = src.adapter_id || 'web_search';
    if (!byAdapter[aid]) byAdapter[aid] = [];
    byAdapter[aid].push(src);
  }

  console.log(`[dispatcher] 适配器分布: ${Object.keys(byAdapter).join(', ')}`);

  // 3. 逐个执行适配器
  const allCompetitions = [];

  for (const [adapterId, srcList] of Object.entries(byAdapter)) {
    const sourceNames = srcList.map(s => s.name).join(', ');
    console.log(`[dispatcher] → 适配器 ${adapterId} (${sourceNames})`);

    try {
      let results = [];

      if (adapterId === 'web_search') {
        // 搜索模式：由 AI 宿主环境处理，此处留 stub
        results = await runSearchAdapter(srcList);
      } else if (adapterId === 'competehub') {
        const mod = require('./adapters/competehub');
        results = await mod.crawl(srcList);
      } else if (adapterId === 'kaggle_api') {
        console.log(`  [${adapterId}] 暂未实现，跳过`);
        results = [];
      } else if (adapterId === 'openreview') {
        console.log(`  [${adapterId}] 暂未实现，跳过`);
        results = [];
      } else {
        console.warn(`  [${adapterId}] 未知适配器，跳过`);
        results = [];
      }

      // 标记来源
      for (const r of results) {
        r._source_adapter = adapterId;
      }

      allCompetitions.push(...results);
      console.log(`  → 获取 ${results.length} 条比赛`);
    } catch (err) {
      console.error(`  ✗ 适配器 ${adapterId} 执行失败:`, err.message);
    }
  }

  // 4. 去重（按 competition_url）
  const seen = new Set();
  const deduped = [];
  for (const comp of allCompetitions) {
    const key = comp.competition_url || comp.competition_name;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(comp);
  }

  console.log(`[dispatcher] 总计: ${allCompetitions.length} 条, 去重后: ${deduped.length} 条`);

  // 5. 输出
  const output = {
    _meta: {
      generated_at: new Date().toISOString(),
      total_raw: allCompetitions.length,
      total_deduped: deduped.length,
      sources: activeSources.map(s => ({ id: s.id, name: s.name, adapter: s.adapter_id }))
    },
    competitions: deduped
  };

  const outPath = path.join(DATA_DIR, 'competitions_raw.json');
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), 'utf-8');
  console.log(`[dispatcher] 写入 ${outPath}`);
}

// 搜索模式适配器（stub，由宿主 AI 调用搜索 API）
async function runSearchAdapter(sources) {
  const results = [];
  for (const src of sources) {
    console.log(`  [web_search] ${src.name}: search_terms=${JSON.stringify((src.adapter_config || {}).search_terms || ['AI 比赛'])}`);
    // 在 Codex 宿主环境中，此处调用 web search API
    // 当前 stub 仅输出配置，实际搜索需在 ai-competition-matcher 定时任务中完成
  }
  return results;
}

main().catch(err => {
  console.error('[dispatcher] 致命错误:', err);
  process.exit(1);
});