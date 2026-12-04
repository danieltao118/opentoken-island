// 防回归测试：直接驱动 buildSummary，验证「实际消耗」与「榜单分」分开返回。
//
// 背景：commit e2873fb 引入 useLeaderboardForMain = hasLeaderboardScore && !boardIsBehind。
// 因 raw token(含 cache_read，~15.72亿) 与公开榜单分(~5.61亿) 口径不同源，
// leaderboardBehindUsage 的 score < usageTotal 恒为 true → boardIsBehind 恒 true
// → useLeaderboardForMain 恒 false → actualTotal 永远走 raw 分支，主数钉死且永不更新。
//
// 修复后：实际消耗始终是原始 Token；榜单分和排名使用排行榜口径，不能混用。
const assert = require("assert");
const path = require("path");

const {
  accountKeyForUpstreamUrl,
  buildSummary,
  canonicalModelName,
  getState,
  normalizeScysProfileModels,
  profileModelsView,
  refreshScysProfileModels,
  setState,
  updateProfileModelBaseline,
  localDateString,
} = require(path.resolve(__dirname, "..", "server.js"));

(async () => {
  const today = localDateString();
  const nowIso = new Date().toISOString();
  const upstreamUrl = "https://scys.com/tokenrank/api/subapp/u/build-summary-test";
  const accountKey = accountKeyForUpstreamUrl(upstreamUrl);

  // 场景：今日榜单已匹配 own(榜单分 5.68亿)，同时存在本机 raw 15.72亿 快照。
  setState({
    upstreamUrl,
    accountKey,
    localUsage: {
      schemaVersion: 1,
      date: today,
      source: "preview",
      completeness: "full",
      updatedAt: nowIso,
      rows: [
        { date: today, tool: "codex", model: "gpt", input: 1390654119 },
        { date: today, tool: "claude-code", model: "claude", input: 181104182 },
      ],
      summary: {
        date: today,
        total: 1571758301,
        rowCount: 2,
        byTool: { codex: 1390654119, "claude-code": 181104182 },
        normalizedByTool: { codex: 50000000, "claude-code": 19668317 },
      },
    },
    leaderboard: {
      updatedAt: nowIso,
      accountKey,
      leaderboardMatched: true,
      entriesCount: 100,
      own: {
        score: 568854063,
        rank: 17,
        byTool: { codex: 500000000, "claude-code": 60854063, hermes: 3000000, openclaw: 5000000 },
      },
      myCity: "杭州",
      myRank: 8,
      cityRank: 8,
      city: "杭州",
      cityStats: { total: 17652727818, users: 123 },
      cities: [{ city: "杭州", count: 123, group: "华东" }],
    },
    lastUpload: {
      capturedAt: nowIso,
      operationId: "usage-test",
      accountKey,
      summary: {
        date: today,
        total: 1571758301,
        rowCount: 2,
        byTool: { codex: 1390654119, "claude-code": 181104182 },
        normalizedByTool: { codex: 50000000, "claude-code": 19668317 },
      },
      payload: {},
      upstream: { operationId: "usage-test", accountKey, ok: true, status: 200, accepted: 1 },
    },
  });

  const summary = await Promise.race([
    buildSummary(),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("buildSummary 超时（quotaFeeds 网络可能不通）")), 25000),
    ),
  ]);

  // 核心断言：本机展示改为生财口径（min(本机 raw, 榜单 byTool)），不含其他电脑的 Hermes/OpenClaw。
  assert.equal(summary.source, "preview", `顶层 source 应跟随本机统计，实际=${summary.source}`);
  assert.equal(summary.actualTotal, 560854063, `actualTotal 应为生财口径本机分，实际=${summary.actualTotal}`);
  assert.equal(summary.overallUsage.rawTotal, 1571758301, "rawTotal 必须保留本机全额 raw");
  assert.equal(summary.leaderboardTotal, 568854063, "leaderboardTotal 应保留榜单分");
  assert.notEqual(summary.actualTotal, summary.leaderboardTotal, "本机生财口径不得把其他电脑的 Hermes/OpenClaw 算进来");
  assert.equal(summary.usageScope, "local", "本机 actual 口径必须固定为 local");
  assert.equal(summary.overallUsage.scope, "local");
  assert.equal(summary.overallUsage.metric, "scys");
  assert.equal(summary.overallUsage.total, 560854063);
  assert.equal(summary.usageScopeLabel, "生财口径（本机）");
  assert.equal(summary.tools.some((tool) => tool.name === "hermes"), false, "榜单 Hermes 不得混入本机工具");
  assert.equal(summary.tools.some((tool) => tool.name === "openclaw"), false, "榜单 OpenClaw 不得混入本机工具");
  assert.equal(summary.tools.find((tool) => tool.name === "codex")?.value, 500000000);
  assert.equal(summary.tools.find((tool) => tool.name === "claude-code")?.value, 60854063);
  assert.equal(summary.leaderboard.tools.find((tool) => tool.name === "hermes")?.score, 3000000, "榜单区应显示其他电脑的 Hermes");
  assert.equal(summary.leaderboard.tools.find((tool) => tool.name === "openclaw")?.score, 5000000, "榜单区应显示其他电脑的 OpenClaw");
  assert.equal(
    summary.tools.reduce((sum, tool) => sum + Number(tool.value || 0), 0),
    summary.actualTotal,
    "本机工具行之和必须等于本机实际总量",
  );
  assert.equal(summary.leaderboard.score, 568854063);
  assert.equal(summary.leaderboard.rank, 17);
  assert.equal(summary.leaderboard.city.name, "杭州");
  assert.equal(summary.leaderboard.city.rank, 8);
  assert.equal(summary.leaderboard.city.totalScore, 17652727818);
  assert.equal(summary.leaderboard.city.users, 123);
  assert.equal(summary.leaderboard.cityDirectory[0].members, 123, "cities.count 只能表示参与人数");
  assert.deepEqual(summary.glm.trends.periods.map((period) => period.key), ["24h", "7d", "30d"]);
  assert.ok(summary.quotaFeeds.some((feed) => feed.key === "cursor"), "summary must project a Cursor quota feed");
  assert.ok(summary.quotaFeeds.some((feed) => feed.key === "grok"), "summary must project a Grok quota feed");
  assert.ok(summary.quotaFeeds.some((feed) => feed.key === "codex"), "summary must project a Codex quota feed");
  const cursorFeed = summary.quotaFeeds.find((feed) => feed.key === "cursor");
  assert.equal(
    (cursorFeed.items || []).some((item) => /亿|万/.test(String(item.valueLabel || ""))),
    false,
    "Cursor USD remaining must not be formatted as OpenToken 亿/万",
  );

  const firstState = getState();
  setState({
    ...firstState,
    leaderboard: null,
    lastUpload: {
      ...firstState.lastUpload,
      upstream: { operationId: firstState.lastUpload.operationId, ok: false, status: 502 },
    },
    lastActivityUpload: {
      operationId: "activity-only",
      payloadKind: "activity-v2",
      upstream: { operationId: "activity-only", ok: true, status: 200 },
    },
  });
  const activityOnly = await buildSummary();
  assert.equal(activityOnly.sync.uploaded, false, "an activity heartbeat ack must never masquerade as a usage upload ack");

  setState({
    ...firstState,
    leaderboard: null,
  });
  const unmatched = await buildSummary();
  assert.equal(unmatched.actualTotal, 1571758301, "unmatched boards must fall back to local raw tokens");
  assert.equal(unmatched.overallUsage.metric, "raw");
  assert.equal(unmatched.usageScopeLabel, "实际 Token（本机）");

  // ===== SCYS profile 跨设备模型构成 =====

  // 1. canonicalModelName：OpenCodex 包装前缀 / provider 斜杠前缀 / 小写归一。
  assert.equal(canonicalModelName("ocx-claude-glm--glm-5.3-flash"), "glm-5.3-flash");
  assert.equal(canonicalModelName("ocx-claude-native--gpt-6.1-sol"), "gpt-6.1-sol");
  assert.equal(canonicalModelName("glm/glm-5.3-flash"), "glm-5.3-flash");
  assert.equal(canonicalModelName("GLM-5.3-FLASH"), "glm-5.3-flash");
  assert.equal(canonicalModelName("  grok-4.7-build-fast  "), "grok-4.7-build-fast");
  assert.equal(canonicalModelName(""), "unknown");
  assert.equal(canonicalModelName(null), "unknown");

  // 2. normalizeScysProfileModels：同模型聚合、负值钳零、按 total 降序、lastDate 取最大。
  const grouped = normalizeScysProfileModels([
    { model: "ocx-claude-glm--glm-5.3-flash", total: 100, normalized: 10, input: 80, output: 20, cost: 1.5, lastDate: "2026-12-03" },
    { model: "glm/glm-5.3-flash", total: 50, normalized: 5, input: 40, output: 10, cost: -3, lastDate: "2026-12-04" },
    { model: "grok-4.7-build-fast", total: 300, normalized: 30, input: 200, output: 100, cost: 2, lastDate: "bad-date" },
  ]);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].key, "grok-4.7-build-fast");
  assert.equal(grouped[0].total, 300);
  assert.equal(grouped[1].key, "glm-5.3-flash");
  assert.equal(grouped[1].total, 150, "wrapper + provider-slash rows of the same model must merge");
  assert.equal(grouped[1].normalized, 15);
  assert.equal(grouped[1].cost, 1.5, "negative cost must clamp to zero");
  assert.equal(grouped[1].lastDate, "2026-12-04", "lastDate must keep the max valid YYYY-MM-DD");

  // 3. profileModelsView：投影 + 今日增量（baseline 同日才计 delta）。
  setState({
    upstreamUrl,
    accountKey,
    userId: "35859",
    profileModels: {
      userId: "35859",
      date: today,
      updatedAt: nowIso,
      lastSync: nowIso,
      totalModelsCount: 2,
      totalsByModel: { "glm-5.3-flash": 1000, "grok-4.7-build-fast": 400 },
      models: [
        { key: "glm-5.3-flash", label: "glm-5.3-flash", total: 1000, normalized: 100, input: 800, output: 200, cost: 12.5, lastDate: today },
        { key: "grok-4.7-build-fast", label: "grok-4.7-build-fast", total: 400, normalized: 40, input: 300, output: 100, cost: 3, lastDate: today },
      ],
    },
    profileModelBaseline: {
      userId: "35859",
      date: today,
      totalsByModel: { "glm-5.3-flash": 800, "grok-4.7-build-fast": 400 },
      fromRollover: true,
      capturedAt: nowIso,
    },
  });
  const view = profileModelsView(today);
  assert.equal(view.status, "ok");
  assert.equal(view.totalModelsCount, 2);
  assert.equal(view.total, 1400);
  assert.equal(view.baselineDate, today);
  assert.equal(view.fromRollover, true);
  assert.equal(view.models[0].delta, 200, "today delta must be total minus same-day baseline");
  assert.equal(view.models[0].deltaLabel, "今日 +200");
  assert.equal(view.tools[0].scoreLabel, "1000");
  assert.ok(view.tools[0].detail.includes("全部设备累计"), "profile rows must be labeled as all-device totals");

  // 4. baseline 三分支：同日保留 / 跨日滚动 / 首次建档。
  setState({ profileModels: null, profileModelBaseline: null });
  const baselineState = getState();
  const first = updateProfileModelBaseline("35859", [{ key: "glm-5.3-flash", total: 100 }], today);
  assert.equal(first.fromRollover, false, "first sighting must create a fresh baseline");
  assert.equal(first.totalsByModel["glm-5.3-flash"], 100);
  const kept = updateProfileModelBaseline("35859", [{ key: "glm-5.3-flash", total: 999 }], today);
  assert.equal(kept.totalsByModel["glm-5.3-flash"], 100, "same-day baseline must be immutable");
  const tomorrow = "2026-12-05";
  setState({
    profileModels: {
      userId: "35859",
      date: today,
      totalsByModel: { "glm-5.3-flash": 500, "grok-4.7-build-fast": 0 },
      models: [],
    },
    profileModelBaseline: null,
  });
  const rolled = updateProfileModelBaseline("35859", [{ key: "glm-5.3-flash", total: 700 }], tomorrow);
  assert.equal(rolled.fromRollover, true, "prior-day snapshot must roll over into the new-day baseline");
  assert.equal(rolled.date, tomorrow);
  assert.equal(rolled.totalsByModel["glm-5.3-flash"], 500, "rollover baseline must carry the prior-day totals, not the new fetch");

  // 5. refreshScysProfileModels：注入 request桩，验证拉取→归一→baseline→profileModels 落盘全链。
  setState({
    upstreamUrl,
    accountKey,
    userId: "35859",
    profileModels: null,
    profileModelBaseline: null,
  });
  const profileJson = {
    status: 0,
    userId: 35859,
    lastSync: nowIso,
    byModel: [
      { model: "ocx-claude-glm--glm-5.3-flash", total: 37742139930, normalized: 2081555290, input: 1991539038, output: 90016252, cost: 1413.5565, lastDate: today, proxied: true },
      { model: "glm/glm-5.3-flash", total: 1000, normalized: 10, input: 900, output: 100, cost: 1, lastDate: today },
    ],
  };
  const ulabJson = {
    status: 0,
    kpi: { total: 722979792 },
    models: [
      { name: "gemini-4-neon", total: 213211205, cost: 111.33 },
      { name: "glm/glm-5.3-flash", total: 163538403, cost: 5.91 },
    ],
  };
  let fetchCount = 0;
  const fakeRequest = async (_method, reqUrl) => {
    fetchCount += 1;
    const bodyJson = String(reqUrl || "").includes("u-lab") ? ulabJson : profileJson;
    return { ok: true, status: 200, json: bodyJson, body: JSON.stringify(bodyJson), headers: {}, error: "" };
  };
  const fetched = await refreshScysProfileModels({ force: true, request: fakeRequest, timeoutMs: 1000 });
  assert.equal(fetched.userId, "35859");
  assert.equal(fetched.totalModelsCount, 1, "wrapper + provider-slash variants must normalize to one model row");
  assert.equal(fetched.models[0].key, "glm-5.3-flash");
  assert.equal(fetched.models[0].total, 37742140930);
  assert.equal(fetched.todayTotal, 722979792, "u-lab range=today must supply exact today cross-device kpi total");
  assert.equal(fetched.todayModels.length, 2);
  assert.equal(fetched.todayModels[0].key, "gemini-4-neon");
  assert.equal(fetched.todayModels[1].key, "glm-5.3-flash");
  const baselineAfterFetch = getState().profileModelBaseline;
  assert.equal(baselineAfterFetch.userId, "35859");
  assert.equal(baselineAfterFetch.date, today);
  assert.equal(baselineAfterFetch.fromRollover, false);
  assert.equal(baselineAfterFetch.totalsByModel["glm-5.3-flash"], 37742140930);
  assert.equal(fetchCount, 2, "refreshScysProfileModels fetches profile + u-lab?range=today in parallel");

  // 6. TTL 缓存：未 force 时不再发请求。
  const cachedView = await refreshScysProfileModels({ request: fakeRequest, timeoutMs: 1000 });
  assert.equal(fetchCount, 2, "TTL window must reuse the cached profile snapshot");
  assert.equal(cachedView.updatedAt, fetched.updatedAt);

  // 7. summary 投影接线：buildSummary 必须暴露 profileModels 域且不含网络副作用。
  const summaryWithProfile = await buildSummary();
  assert.ok(summaryWithProfile.profileModels, "summary must expose the profileModels domain");
  assert.equal(summaryWithProfile.profileModels.models[0].key, "glm-5.3-flash");
  assert.equal(summaryWithProfile.profileModels.tools[0].score, 37742140930);
  assert.ok(
    summaryWithProfile.profileModels.status === "ok" || summaryWithProfile.profileModels.status === "waiting",
    "profile view must have an explicit status",
  );

  // 8. 无绑定 userId → refresh 返回 null 且不发请求；view 降级 not-connected。
  setState({ userId: "", leaderboard: null, profileModels: null, profileModelBaseline: null });
  let unboundFetches = 0;
  const unboundRequest = async () => {
    unboundFetches += 1;
    return { ok: true, status: 200, json: profileJson, body: "", headers: {}, error: "" };
  };
  assert.equal(await refreshScysProfileModels({ force: true, request: unboundRequest }), null, "no bound userId must skip the fetch entirely");
  assert.equal(unboundFetches, 0);
  assert.equal(profileModelsView(today).status, "not-connected");
  assert.equal(profileModelsView(today).models.length, 0);

  console.log(`build summary domains ok: local=${summary.actualTotal}，leaderboard=${summary.leaderboardTotal}，profileModels=${summaryWithProfile.profileModels.total}`);
})().catch((err) => {
  console.error("build summary test FAILED:", err.message);
  process.exit(1);
});
