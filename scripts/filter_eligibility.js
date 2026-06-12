const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(__dirname, "data");

function main() {
  // 1. 读取用户配置
  const userRaw = fs.readFileSync(path.join(ROOT, "user_config.json"), "utf-8");
  const userConfig = JSON.parse(userRaw);
  const user = userConfig.user;
  const rules = userConfig.rules;

  // 2. 读取原始比赛数据
  const dataPath = path.join(DATA_DIR, "competitions_raw.json");
  if (!fs.existsSync(dataPath)) {
    console.log("[filter] 未找到 competitions_raw.json，请先运行 run_adapters.js");
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(dataPath, "utf-8"));
  const competitions = raw.competitions || [];

  console.log("[filter] 用户: " + user.region + ", " + user.role + ", " + user.team_type);
  console.log("[filter] 待过滤比赛: " + competitions.length + " 条");

  // 3. 逐条过滤
  const results = [];
  let passed = 0, failed = 0;

  for (const comp of competitions) {
    const reasons = [];

    // 提取参赛资格信息
    const elig = comp.eligibility || {};
    const eText = (comp.eligibility_text || comp.eligibility || "").toLowerCase();

    // 规则1: 收费检查
    if (comp.free === false && rules.exclude_paid) {
      reasons.push("收费比赛已排除");
    }

    // 规则2: 企业专属检查
    if (eText.includes("仅限企业") || (comp.participant_type === "enterprise" && eText.includes("企业"))) {
      if (rules.exclude_enterprise_only && user.role !== "企业") {
        reasons.push("仅限企业参赛");
      }
    }

    // 规则3: 学生专属检查
    if (eText.includes("仅限学生") || eText.includes("仅限在校学生")) {
      if (rules.exclude_student_only && user.role !== "学生") {
        reasons.push("仅限学生参赛");
      }
    }

    // 规则4: 地域检查
    if (elig.region && rules.exclude_region_locked) {
      const region = elig.region.toLowerCase();
      if (region !== "全球" && region !== user.region.toLowerCase()) {
        reasons.push("地域限制: " + elig.region);
      }
    }

    // 规则5: 线下检查
    if (comp.format === "线下" && rules.exclude_offline_only) {
      reasons.push("仅线下参赛已排除");
    }

    // 规则6: 年龄检查
    if (rules.exclude_age_restricted && user.age > 0) {
      if ((elig.age_min > 0 && user.age < elig.age_min) ||
          (elig.age_max > 0 && user.age > elig.age_max)) {
        reasons.push("年龄不符合要求");
      }
    }

    // 规则7: 语言检查
    if (rules.exclude_language_mismatch) {
      const lang = (elig.language || "").toLowerCase();
      if (lang && lang !== "不限") {
        const userLangs = (user.language || []).map(l => l.toLowerCase());
        if (!userLangs.some(ul => lang.includes(ul))) {
          reasons.push("语言不匹配: " + elig.language);
        }
      }
    }

    // 团队类型检查（额外）
    if (elig.team_type && elig.team_type.includes("团队")) {
      if (user.team_type === "个人" && !elig.team_type.includes("个人")) {
        reasons.push("仅限团队参赛");
      }
    }

    const eligible = reasons.length === 0;
    if (eligible) passed++;
    else failed++;

    results.push({
      competition_name: comp.competition_name,
      competition_url: comp.competition_url,
      platform: comp.platform,
      eligibility_pass: eligible,
      failure_reasons: reasons,
      match_score: 0,
      keyword_overlap: 0,
      deadline: comp.deadline,
      prize: comp.prize
    });
  }

  console.log("[filter] 通过: " + passed + ", 不通过: " + failed);

  // 4. 输出
  const output = {
    _meta: {
      generated_at: new Date().toISOString(),
      total: competitions.length,
      passed: passed,
      failed: failed,
      user: { region: user.region, role: user.role, team_type: user.team_type }
    },
    results: results
  };

  const outPath = path.join(DATA_DIR, "eligibility.json");
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), "utf-8");
  console.log("[filter] 写入 " + outPath);
}

main();