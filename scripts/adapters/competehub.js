const { chromium } = require("playwright");

const BADGE_TYPE_MAP = {
  "数据算法赛": "数据科学",
  "黑客松": "黑客松",
  "AI Agent 挑战赛": "评选",
  "创业大赛": "创业",
  "学术竞赛": "学术"
};

function extractTags(badges) {
  const tags = new Set();
  for (let i = 1; i < badges.length; i++) {
    const b = badges[i].trim();
    if (b.includes("机器学习") || b.includes("AI")) tags.add("算法模型");
    else if (b.includes("金融") || b.includes("教育") || b.includes("医疗") || b.includes("企业")) tags.add("行业应用");
    else if (b.includes("安全") || b.includes("网络")) tags.add("社会创新");
    else tags.add("应用创新");
  }
  return Array.from(tags);
}

function parseRelativeDeadline(text) {
  if (!text) return null;
  const now = new Date();
  const daysMatch = text.match(/(\d+)\s*天\s*后/);
  if (daysMatch) {
    const d = new Date(now);
    d.setDate(d.getDate() + parseInt(daysMatch[1]));
    return d.toISOString();
  }
  if (text.includes("今天")) return now.toISOString();
  if (text.includes("已截止")) return new Date(0).toISOString();
  return null;
}

async function crawl(sources) {
  const config = (sources[0] || {}).adapter_config || {};
  const locale = config.locale || "zh";
  const maxPages = config.max_pages || 5;

  const baseUrl = locale === "zh"
    ? "https://www.competehub.dev/zh/competitions?page={N}"
    : "https://www.competehub.dev/en/competitions?page={N}";

  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  const allCompetitions = [];

  try {
    for (let n = 1; n <= maxPages; n++) {
      const url = baseUrl.replace("{N}", n);
      console.log("  [competehub] 第 " + n + " 页: " + url);
      await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });

      try {
        await page.waitForSelector("a[href*='/zh/competitions/']", { timeout: 15000 });
      } catch {
        console.log("  [competehub] 第 " + n + " 页无卡片，停止");
        break;
      }

      const comps = await page.evaluate(() => {
        const cards = document.querySelectorAll("a[href*='/zh/competitions/']");
        return Array.from(cards).map(card => {
          const titleEl = card.querySelector("h3");
          const descEl = card.querySelector("p.text-muted-foreground");
          const badgeEls = card.querySelectorAll("[data-slot='badge']");
          const prizeEl = card.querySelector(".text-green-600");
          const clockEl = card.querySelector(".lucide-clock");
          const clockSpan = clockEl ? (clockEl.nextElementSibling || clockEl.parentElement.querySelector("span:last-child")) : null;

          const badges = Array.from(badgeEls).map(el => el.textContent.trim());
          const typeLabel = badges[0] || "";

          return {
            competition_name: titleEl ? titleEl.textContent.trim() : "",
            competition_url: card.href || "",
            description: descEl ? descEl.textContent.trim() : "",
            type: "",
            feature_tags: [],
            prize: prizeEl ? prizeEl.textContent.trim() : "",
            deadline_text: clockSpan ? clockSpan.textContent.trim() : "",
            platform: "",
            format: "",
            free: true,
            eligibility: "",
            _type_label: typeLabel,
            _badges: badges
          };
        });
      });

      for (const comp of comps) {
        comp.type = BADGE_TYPE_MAP[comp._type_label] || "评选";
        comp.feature_tags = extractTags(comp._badges);
        comp.deadline = parseRelativeDeadline(comp.deadline_text);
        delete comp.deadline_text;
        delete comp._badges;
        delete comp._type_label;
      }

      if (comps.length === 0) break;
      allCompetitions.push(...comps);
      console.log("  [competehub] 第 " + n + " 页获取 " + comps.length + " 条");
    }
  } finally {
    await browser.close();
  }

  return allCompetitions;
}

module.exports = { crawl };