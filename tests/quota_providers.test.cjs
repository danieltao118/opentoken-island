const assert = require("assert");
const path = require("path");
const fs = require("fs");
const os = require("os");

const server = require(path.resolve(__dirname, "..", "server.js"));
const {
  buildCodexQuotaFeed,
  buildCursorQuotaFeed,
  buildGrokQuotaFeed,
  buildKimiQuotaFeed,
  kimiQuotaUnavailable,
  kimiWindowMeta,
  loadKimiCodingAuth,
  resolveConfiguredSecret,
  codexQuotaUnavailable,
  cursorQuotaUnavailable,
  grokQuotaUnavailable,
  selectCodexCliAuth,
  selectGrokCliAuth,
  zaiQuotaUnavailable,
  geminiQuotaUnavailable,
  geminiQuotaFromLastGood,
  ensureGrokCliAuth,
  isAgyAuthRequiredError,
  grokQuotaFromLastGood,
  compliantLocalOnlyQuota,
  COMPLIANT_LOCAL_ONLY_FEEDS,
  formatLocalUsageLabel,
  allowedAgyDirs,
  resolveAllowedAgy,
  findAgyBinary,
  parseAgyUsageOutput,
  readCursorAccessToken,
  cursorStateDbPath,
  peekCursorQuota,
  fetchGeminiQuota,
  normalizeLoadedState,
  setState,
  getState,
  quotaCacheTtl,
  withFetchDeadline,
  feedFreshEnoughForCache,
} = server;

assert.equal(typeof buildCodexQuotaFeed, "function", "must export buildCodexQuotaFeed");
assert.equal(typeof selectCodexCliAuth, "function", "must export selectCodexCliAuth");
assert.equal(typeof codexQuotaUnavailable, "function", "must export codexQuotaUnavailable");

assert.equal(typeof buildCursorQuotaFeed, "function", "must export buildCursorQuotaFeed");
assert.equal(typeof buildGrokQuotaFeed, "function", "must export buildGrokQuotaFeed");
assert.equal(typeof selectGrokCliAuth, "function", "must export selectGrokCliAuth");
assert.equal(typeof cursorQuotaUnavailable, "function", "must export cursorQuotaUnavailable");
assert.equal(typeof grokQuotaUnavailable, "function", "must export grokQuotaUnavailable");
assert.equal(typeof buildKimiQuotaFeed, "function", "must export buildKimiQuotaFeed");
assert.equal(typeof kimiQuotaUnavailable, "function", "must export kimiQuotaUnavailable");
assert.equal(typeof loadKimiCodingAuth, "function", "must export loadKimiCodingAuth");

const cursorUsage = {
  billingCycleStart: "1768399334000",
  billingCycleEnd: "1771077734000",
  planUsage: {
    totalSpend: 23222,
    includedSpend: 23222,
    bonusSpend: 0,
    remaining: 16778,
    limit: 40000,
    totalPercentUsed: 58.055,
  },
  spendLimitUsage: {
    totalSpend: 0,
    individualLimit: 10000,
    individualUsed: 0,
    individualRemaining: 10000,
    limitType: "user",
  },
};

const cursorFeed = buildCursorQuotaFeed(cursorUsage, { planInfo: { planName: "Ultra" } });
assert.equal(cursorFeed.key, "cursor");
assert.equal(cursorFeed.status, "ok");
assert.equal(cursorFeed.levelLabel, "ULTRA");
assert.match(cursorFeed.valueLabel, /\$232\.22/);
assert.match(cursorFeed.valueLabel, /\$400\.00/);
assert.doesNotMatch(cursorFeed.valueLabel, /亿|万/, "Cursor spend is USD, not OpenToken 亿/万");
assert.equal(cursorFeed.items.length, 2);

const included = cursorFeed.items.find((item) => item.key === "cursor-included");
assert.ok(included, "Cursor card must expose the included plan spend row");
assert.equal(included.label, "套餐额度");
assert.equal(included.remainingLabel, "剩余 42%");
assert.equal(included.pct, 58);
assert.match(included.valueLabel, /\$232\.22 \/ \$400\.00/);
assert.match(included.resetLabel, /重置/);
assert.doesNotMatch(included.detail, /Token|token|亿|万/);

const onDemand = cursorFeed.items.find((item) => item.key === "cursor-ondemand");
assert.ok(onDemand, "Cursor card must expose the on-demand row when a spend cap exists");
assert.equal(onDemand.label, "按量超额");
assert.equal(onDemand.remainingLabel, "剩余 100%");
assert.match(onDemand.valueLabel, /\$0\.00 \/ \$100\.00/);

const ultraUsage = {
  billingCycleEnd: "1789568597000",
  planUsage: {
    totalSpend: 32361,
    includedSpend: 32361,
    remaining: 7639,
    limit: 40000,
    autoPercentUsed: 8.490499999999999,
    apiPercentUsed: 30.759999999999998,
    totalPercentUsed: 12.9444,
  },
  spendLimitUsage: { limitType: "user" },
};
const ultraFeed = buildCursorQuotaFeed(ultraUsage, { planInfo: { planName: "Ultra" } });
assert.equal(ultraFeed.levelLabel, "ULTRA");
const cursorModels = ultraFeed.items.find((item) => item.key === "cursor-models");
const otherModels = ultraFeed.items.find((item) => item.key === "cursor-api");
assert.ok(cursorModels, "Ultra must expose the Cursor Models pool");
assert.ok(otherModels, "Ultra must expose the Other Models pool");
assert.equal(cursorModels.label, "Cursor 模型");
assert.equal(otherModels.label, "其他模型");
assert.equal(cursorModels.usedLabel, undefined);
assert.equal(cursorModels.remainingLabel, "剩余 92%");
assert.equal(cursorModels.pct, 8);
assert.match(cursorModels.detail, /Grok|Composer/);
assert.match(cursorModels.detail, /已用 8%/);
// 面板大字（quotaHeadlineText）在无 usedLabel 时落到 remainingLabel——与其他供应商一致。
assert.equal(cursorModels.valueLabel, "剩余 92%");
assert.equal(otherModels.remainingLabel, "剩余 69%");
assert.equal(otherModels.valueLabel, "剩余 69%");
assert.match(otherModels.detail, /已用 31%/);
assert.equal(otherModels.pct, 31);
assert.match(otherModels.detail, /\$400/);
assert.doesNotMatch(ultraFeed.detail, /\$323|\$321/);
assert.match(ultraFeed.detail, /重置/);
assert.doesNotMatch(cursorModels.valueLabel || "", /\$321|\$323/);
assert.doesNotMatch(otherModels.valueLabel || "", /\$323\.61 \/ \$400\.00/, "Other Models bar is apiPercentUsed, not includedSpend/limit");
assert.equal(
  Boolean(ultraFeed.items.find((item) => item.key === "cursor-included")),
  false,
  "dashboard-aligned Ultra cards must not collapse both pools into one dollar bar",
);

const noPlan = buildCursorQuotaFeed({ enabled: true });
assert.equal(noPlan.key, "cursor");
assert.equal(noPlan.status, "error");
assert.equal(noPlan.reason, "read");

const missingCursor = cursorQuotaUnavailable("not-connected");
assert.equal(missingCursor.key, "cursor");
assert.match(missingCursor.detail, /Cursor/);
assert.doesNotMatch(missingCursor.detail, /Coding Quota Bar|Z\.ai|智谱/);
const authCursor = cursorQuotaUnavailable("auth");
assert.match(authCursor.detail, /登录/);

const grokCredits = {
  config: {
    creditUsagePercent: 63.2,
    currentPeriod: { end: "2026-08-25T00:00:00.000Z" },
    billingPeriodEnd: "2026-09-01T00:00:00.000Z",
    monthlyLimit: { val: 99900 },
    used: { val: 63137 },
    onDemandCap: { val: 5000 },
    onDemandUsed: { val: 250 },
  },
};
const grokFeed = buildGrokQuotaFeed(grokCredits, { subscription_tier_display: "SuperGrok" });
assert.equal(grokFeed.key, "grok");
assert.equal(grokFeed.status, "ok");
assert.equal(grokFeed.levelLabel, "SUPERGROK");
const period = grokFeed.items.find((item) => item.key === "grok-period");
assert.ok(period, "Grok card must expose the billing-period credit row");
assert.equal(period.label, "周期额度");
assert.equal(period.remainingLabel, "剩余 37%");
assert.equal(period.pct, 63);
assert.match(period.resetLabel, /08-25/);
assert.doesNotMatch(period.detail, /Cursor|OpenToken|亿|万/);
assert.equal(grokFeed.items.length, 1, "Grok card should show only the SuperGrok period bar");
assert.equal(
  grokFeed.items.some((item) => item.key === "grok-extra" || item.label === "额外积分"),
  false,
  "Grok has no extra-credits row",
);

const acpFeed = buildGrokQuotaFeed({
  billingCycle: { billingPeriodEnd: "2026-09-01T00:00:00.000Z" },
  monthlyLimit: { val: 1000 },
  usage: { totalUsed: { val: 250 }, onDemandUsed: { val: 0 } },
  onDemandCap: { val: 0 },
});
const acpPeriod = acpFeed.items.find((item) => item.key === "grok-period");
assert.equal(acpPeriod.remainingLabel, "剩余 75%");
assert.equal(acpPeriod.pct, 25);

const grokMissing = grokQuotaUnavailable("not-connected");
assert.equal(grokMissing.key, "grok");
assert.match(grokMissing.detail, /grok login|Grok CLI/i);
assert.doesNotMatch(grokMissing.detail, /Coding Quota Bar|Z\.ai/);

const now = Date.parse("2026-08-18T00:00:00.000Z");
const selected = selectGrokCliAuth({
  "https://accounts.x.ai/sign-in": {
    key: "legacy-token",
    refresh_token: "legacy-refresh",
    expires_at: "2026-08-20T00:00:00.000Z",
    email: "hidden@example.com",
    user_id: "legacy-user",
  },
  "https://auth.x.ai::openid": {
    key: "oidc-token",
    refresh_token: "oidc-refresh",
    expires_at: "2026-08-24T00:00:00.000Z",
    auth_mode: "oidc",
    email: "hidden@example.com",
    user_id: "user-42",
    team_id: "team-1",
  },
}, now);
assert.equal(selected.bearer, "oidc-token");
assert.equal(selected.expired, false);
assert.ok(selected.fingerprint);
assert.equal(selected.email, undefined);
assert.equal(selected.refresh_token, undefined);

const expired = selectGrokCliAuth({
  "https://auth.x.ai::openid": {
    key: "old-token",
    expires_at: "2026-08-01T00:00:00.000Z",
    user_id: "user-42",
  },
}, now);
assert.equal(expired.expired, true);
assert.equal(selectGrokCliAuth(null), null);
assert.equal(selectGrokCliAuth({}), null);

const weeklyOnly = buildCodexQuotaFeed({
  plan_type: "pro",
  rate_limit: {
    primary_window: {
      used_percent: 83,
      limit_window_seconds: 604800,
      reset_at: 1787196888,
    },
    secondary_window: null,
  },
  credits: { has_credits: false, balance: 0 },
  email: "hidden@example.com",
});
assert.equal(weeklyOnly.key, "codex");
assert.equal(weeklyOnly.status, "ok");
assert.equal(weeklyOnly.levelLabel, "PRO");
assert.equal(weeklyOnly.items.length, 1, "when Codex only returns the weekly window, do not invent a 5-hour row");
const weekly = weeklyOnly.items.find((item) => item.key === "codex-weekly");
assert.ok(weekly);
assert.equal(weekly.label, "周额度");
assert.equal(weekly.remainingLabel, "剩余 17%");
assert.equal(weekly.pct, 83);
assert.match(weekly.resetLabel, /重置/);
assert.doesNotMatch(weekly.detail, /亿|万|OpenToken/);
assert.doesNotMatch(JSON.stringify(weeklyOnly), /hidden@example.com/);

const bothWindows = buildCodexQuotaFeed({
  plan_type: "plus",
  rate_limit: {
    primary_window: { used_percent: 15, reset_at: 1735401600, limit_window_seconds: 18000 },
    secondary_window: { used_percent: 5, reset_at: 1735920000, limit_window_seconds: 604800 },
  },
});
assert.equal(bothWindows.items.length, 2);
assert.equal(bothWindows.items.find((item) => item.key === "codex-5h")?.label, "5小时额度");
assert.equal(bothWindows.items.find((item) => item.key === "codex-5h")?.remainingLabel, "剩余 85%");
assert.equal(bothWindows.items.find((item) => item.key === "codex-weekly")?.remainingLabel, "剩余 95%");

const missingCodex = codexQuotaUnavailable("not-connected");
assert.equal(missingCodex.key, "codex");
assert.match(missingCodex.detail, /codex auth login|Codex CLI/i);
assert.doesNotMatch(missingCodex.detail, /Coding Quota Bar|Z\.ai/);

const selectedCodex = selectCodexCliAuth({
  tokens: {
    access_token: "codex-access",
    account_id: "acct-1",
    refresh_token: "codex-refresh",
    id_token: "codex-id",
  },
  last_refresh: "2026-08-18T00:00:00.000Z",
});
assert.equal(selectedCodex.bearer, "codex-access");
assert.equal(selectedCodex.accountId, "acct-1");
assert.ok(selectedCodex.fingerprint);
assert.equal(selectedCodex.refresh_token, undefined);
assert.equal(selectCodexCliAuth(null), null);
assert.equal(selectCodexCliAuth({ tokens: {} }), null);

// Kimi 编程套餐：只有套餐占比，没有绝对 token 数。
assert.equal(kimiWindowMeta({ duration: 300, timeUnit: "TIME_UNIT_MINUTE" }).key, "kimi-5h");
assert.equal(kimiWindowMeta({ duration: 5, timeUnit: "TIME_UNIT_HOUR" }).key, "kimi-5h");
assert.equal(kimiWindowMeta({ duration: 7, timeUnit: "TIME_UNIT_DAY" }).key, "kimi-weekly");

const kimiFeed = buildKimiQuotaFeed({
  user: { membership: { level: "LEVEL_INTERMEDIATE" } },
  usage: { limit: "100", remaining: "40", resetTime: "2026-08-27T04:08:48Z" },
  limits: [{
    window: { duration: 300, timeUnit: "TIME_UNIT_MINUTE" },
    detail: { limit: "100", remaining: "75", resetTime: "2026-08-21T05:08:48Z" },
  }],
  parallel: { limit: "20" },
});
assert.equal(kimiFeed.key, "kimi");
assert.equal(kimiFeed.status, "ok");
assert.equal(kimiFeed.levelLabel, "INTERMEDIATE");
assert.equal(kimiFeed.items.find((item) => item.key === "kimi-5h")?.remainingLabel, "剩余 75%");
assert.equal(kimiFeed.items.find((item) => item.key === "kimi-weekly")?.remainingLabel, "剩余 40%");
assert.equal(kimiFeed.items.find((item) => item.key === "kimi-5h")?.total, 100);
assert.match(kimiFeed.detail, /并行 20/);

// 全新的 5 小时窗口只回 window、不回配额，这时不能凭空造一条 0%。
const kimiFresh = buildKimiQuotaFeed({
  usage: { limit: "100", remaining: "100", resetTime: "2026-08-27T04:08:48Z" },
  limits: [{ window: { duration: 300, timeUnit: "TIME_UNIT_MINUTE" } }],
});
assert.equal(kimiFresh.items.length, 1);
assert.equal(kimiFresh.items[0].key, "kimi-weekly");
assert.equal(kimiFresh.items[0].remainingLabel, "剩余 100%");

assert.equal(buildKimiQuotaFeed({}).status, "error");
assert.equal(buildKimiQuotaFeed({}).reason, "read");
const kimiMissing = kimiQuotaUnavailable("not-connected");
assert.equal(kimiMissing.key, "kimi");
assert.equal(kimiMissing.items.length, 2);
assert.match(kimiMissing.detail, /OpenCodex/);

const kimiSource = require("fs").readFileSync(path.resolve(__dirname, "..", "server.js"), "utf8");
assert.ok(
  kimiSource.includes("https://api.kimi.com/coding/v1/usages"),
  "Kimi quota must come from the official coding usages endpoint"
);
assert.ok(
  !/logIslandEvent\([^)]*apiKey/.test(kimiSource),
  "the Kimi key must never reach the event log"
);

assert.ok(
  kimiSource.includes("zai quota refresh failed"),
  "GLM quota failures must be logged like the other providers"
);

// OpenCodex 会把密钥换成 ${ENV_VAR} 占位符；原样发出去只会拿到 401。
process.env.ISLAND_TEST_KIMI_SECRET = "resolved-secret";
assert.equal(resolveConfiguredSecret("sk-plain"), "sk-plain");
assert.equal(resolveConfiguredSecret("  sk-padded  "), "sk-padded");
assert.equal(resolveConfiguredSecret("${ISLAND_TEST_KIMI_SECRET}"), "resolved-secret");
assert.equal(resolveConfiguredSecret(undefined), "");
assert.ok(
  kimiSource.includes('apiKey.startsWith("${")'),
  "an unresolved placeholder must count as not-configured, never as a bearer token"
);

// ---- 11-30 ~ 12-03 sync：agy 4 桶 / Cursor local-only / TTL & 死线（PLAN-003/004/010/012/014）----

// 1. parseAgyUsageOutput：官方 `agy -p /usage` 4 桶 TSV 解析契约
const agyFourBucket = parseAgyUsageOutput([
  "Gemini Models\tFive Hour Limit Remaining\t80%\t1970-01-01T00:00:00Z",
  "Gemini Models\tWeekly Limit Remaining\t50.5%\t2026-12-10T00:00:00Z",
  "Claude and GPT models\tFive Hour Limit Remaining\t90%\t1970-01-01T00:00:00Z",
  "Claude and GPT models\tWeekly Limit Remaining\t10%\t2026-12-15T00:00:00Z",
].join("\n"));
assert.ok(agyFourBucket, "4-bucket LF TSV must parse");
assert.equal(agyFourBucket.key, "gemini");
assert.equal(agyFourBucket.label, "Antigravity (agy)");
assert.equal(agyFourBucket.status, "ok");
assert.equal(agyFourBucket.items.length, 4);
assert.deepEqual(
  agyFourBucket.items.map((item) => item.key),
  ["gemini-5h", "gemini-weekly", "agy-3p-5h", "agy-3p-weekly"],
  "bucket order must be fixed: gemini 5h/weekly then Claude/GPT 5h/weekly",
);
assert.deepEqual(
  agyFourBucket.items.map((item) => item.label),
  ["Gemini 5小时", "Gemini 周额度", "Claude/GPT 5小时", "Claude/GPT 周额度"],
);
assert.equal(agyFourBucket.items[0].remainingLabel, "剩余 80%");
assert.equal(agyFourBucket.items[1].remainingLabel, "剩余 51%");
// 1970-01-01 全量哨兵：reset 文案与 resetAt 置空；真实未来时间保留「重置」文案
assert.equal(agyFourBucket.items[0].resetLabel, "");
assert.equal(agyFourBucket.items[0].resetAt, "");
assert.match(agyFourBucket.items[1].resetLabel, /重置/);
assert.equal(agyFourBucket.items[1].resetAt, "2026-12-10T00:00:00Z");
assert.equal(agyFourBucket.valueLabel, "剩余 80%", "card headline must mirror the primary gemini-5h row");

const agyCrlf = parseAgyUsageOutput([
  "Gemini Models\tFive Hour Limit Remaining\t 75% \t1970-01-01T00:00:00Z",
  "Gemini Models\tWeekly Limit Remaining\t50%\t2026-12-10T00:00:00Z",
  "Claude and GPT models\tFive Hour Limit Remaining\t90%\t1970-01-01T00:00:00Z",
  "Claude and GPT models\tWeekly Limit Remaining\t10%\t2026-12-15T00:00:00Z",
].join("\r\n"));
assert.ok(agyCrlf, "Windows CRLF + surrounding spaces must parse");
assert.equal(agyCrlf.items[0].remainingLabel, "剩余 75%");

assert.equal(
  parseAgyUsageOutput([
    "Gemini Models\tFive Hour Limit Remaining\t80%\t1970-01-01T00:00:00Z",
    "Gemini Models\tFive Hour Limit Remaining\t80%\t1970-01-01T00:00:00Z",
    "Gemini Models\tWeekly Limit Remaining\t50%\t2026-12-10T00:00:00Z",
    "Claude and GPT models\tFive Hour Limit Remaining\t90%\t1970-01-01T00:00:00Z",
    "Claude and GPT models\tWeekly Limit Remaining\t10%\t2026-12-15T00:00:00Z",
  ].join("\n")),
  null,
  "duplicate bucket rows must reject the whole output",
);
assert.equal(parseAgyUsageOutput("Gemini Models\tFive Hour Limit Remaining\t80%\t1970-01-01T00:00:00Z"), null, "<4 rows must reject");
assert.equal(parseAgyUsageOutput(""), null, "empty output must reject");
assert.equal(
  parseAgyUsageOutput([
    "Gemini Models\tFive Hour Limit Remaining\t80 %%\t1970-01-01T00:00:00Z",
    "Gemini Models\tWeekly Limit Remaining\t50%\t2026-12-10T00:00:00Z",
    "Claude and GPT models\tFive Hour Limit Remaining\t90%\t1970-01-01T00:00:00Z",
    "Claude and GPT models\tWeekly Limit Remaining\t10%\t2026-12-15T00:00:00Z",
  ].join("\n")),
  null,
  "malformed percentage must reject",
);
assert.equal(
  parseAgyUsageOutput([
    "Gemini Models\tFive Hour Limit Remaining\tnot-a-pct\t1970-01-01T00:00:00Z",
    "Gemini Models\tWeekly Limit Remaining\t50%\t2026-12-10T00:00:00Z",
    "Claude and GPT models\tFive Hour Limit Remaining\t90%\t1970-01-01T00:00:00Z",
    "Claude and GPT models\tWeekly Limit Remaining\t10%\t2026-12-15T00:00:00Z",
  ].join("\n")),
  null,
  "non-numeric percentage must reject",
);

// 2. findAgyBinary / resolveAllowedAgy：白名单目录 + OPENTOKEN_AGY_BIN 覆盖契约
const fakeEnv = {
  HOME: os.homedir(),
  USERPROFILE: os.homedir(),
  LOCALAPPDATA: path.join(os.homedir(), "AppData", "Local"),
};
const winAllowedDirs = allowedAgyDirs({ platform: "win32", env: fakeEnv });
assert.ok(winAllowedDirs instanceof Set);
assert.ok(
  [...winAllowedDirs].every((dir) => dir === dir.toLowerCase()),
  "Windows allowed dirs must be normalized lowercase",
);
assert.ok(
  [...winAllowedDirs].some((dir) => dir.endsWith("agy\\bin")),
  "Windows whitelist must include %LOCALAPPDATA%\\agy\\bin",
);
assert.ok(
  [...winAllowedDirs].some((dir) => dir.endsWith(".local\\bin")),
  "Windows whitelist must include %USERPROFILE%\\.local\\bin",
);
const posixAllowedDirs = allowedAgyDirs({ platform: "linux", env: { HOME: "/root" } });
// 在 Windows 主机上跑测试时 path 模块是 win32 实现，POSIX 绝对路径会被加盘符前缀；
// 这里只断言三个标准目录都进了白名单（后缀匹配），不断言平台相关的绝对形态。
assert.ok(
  [...posixAllowedDirs].some((dir) => dir.endsWith("usr\\local\\bin") || dir.endsWith("usr/local/bin"))
    && [...posixAllowedDirs].some((dir) => dir.endsWith("opt\\homebrew\\bin") || dir.endsWith("opt/homebrew/bin")),
  "POSIX whitelist must include the standard system bin dirs",
);

// 不可信目录（系统临时目录）里的同名 agy 一律拒绝
const untrusted = resolveAllowedAgy(path.join(os.tmpdir(), "agy.exe"), winAllowedDirs, { platform: "win32" });
assert.equal(untrusted, "", "an agy.exe in an untrusted directory must be rejected");
const untrustedPosix = resolveAllowedAgy(path.join(os.tmpdir(), "agy"), posixAllowedDirs, { platform: "linux" });
assert.equal(untrustedPosix, "", "an agy in an untrusted POSIX directory must be rejected");
// 名字不对直接拒绝（不分平台）
assert.equal(resolveAllowedAgy(path.join(os.tmpdir(), "evil.exe"), winAllowedDirs, { platform: "win32" }), "");
assert.equal(resolveAllowedAgy("", winAllowedDirs, { platform: "win32" }), "");
// 不存在的 OPENTOKEN_AGY_BIN：不抛异常、回退干净（不许把日志写成原始路径）
const brokenEnv = { ...fakeEnv, OPENTOKEN_AGY_BIN: path.join(os.tmpdir(), "missing", "agy.exe") };
assert.doesNotThrow(() => findAgyBinary({ platform: "win32", env: brokenEnv }));
assert.equal(
  findAgyBinary({ platform: "win32", env: brokenEnv, homeDir: os.homedir() }) === path.join(os.tmpdir(), "missing", "agy.exe"),
  false,
  "a broken OPENTOKEN_AGY_BIN must never win",
);
// 无任何白名单命中（空 allowedDirs + 无 fallback 目录）必须返回空串且不抛
assert.equal(findAgyBinary({ platform: "linux", env: { HOME: "/nonexistent-island-home" }, homeDir: "/nonexistent-island-home" }), "");
// 本机真实安装（C:\Users\ty\AppData\Local\agy\bin\agy.EXE，大小写不敏感）必须被找到
const realAgy = findAgyBinary({ platform: "win32", env: fakeEnv, homeDir: os.homedir() });
if (fs.existsSync(path.join(fakeEnv.LOCALAPPDATA, "agy", "bin"))) {
  assert.ok(realAgy, "installed %LOCALAPPDATA%\\agy\\bin\\agy.exe must resolve on win32");
  assert.equal(path.basename(realAgy).toLowerCase(), "agy.exe");
}

// 3. 通用 remainingLabel "--"：六张卡不可用条目全部不许出现可误读的剩余数字
for (const [name, feed] of Object.entries({
  zai: zaiQuotaUnavailable(),
  cursor: cursorQuotaUnavailable(),
  grok: grokQuotaUnavailable(),
  codex: codexQuotaUnavailable(),
  kimi: kimiQuotaUnavailable(),
  gemini: geminiQuotaUnavailable(),
})) {
  assert.ok(feed.items.length > 0, `${name} unavailable feed must expose items`);
  for (const item of feed.items) {
    assert.equal(item.remainingLabel, "--", `${name} unavailable items must carry remainingLabel "--"`);
  }
}

// 4. Cursor fail-closed 严格合规 local-only
assert.equal(readCursorAccessToken(), null, "Cursor token extraction must fail closed to null");
assert.equal(cursorStateDbPath().includes("state.vscdb"), true, "Cursor state db contract path must stay (legacy symbol)");
assert.equal(cursorStateDbPath().includes("state.vscdb") && kimiSource.includes("GetCurrentPeriodUsage"), true, "GetCurrentPeriodUsage URL constant must stay in source");
assert.ok(kimiSource.includes("function buildCursorQuotaFeed"), "buildCursorQuotaFeed must stay for contract tests");
assert.ok(kimiSource.includes("function cursorQuotaUnavailable"), "cursorQuotaUnavailable must stay");
assert.ok(/async function cachedCursorQuota\(\) \{\r?\n  return COMPLIANT_LOCAL_ONLY_FEEDS\.cursor\(\);/.test(kimiSource), "cachedCursorQuota must fail closed");
assert.ok(/async function fetchCursorQuota\(token\) \{\r?\n  return COMPLIANT_LOCAL_ONLY_FEEDS\.cursor\(\);/.test(kimiSource), "fetchCursorQuota must fail closed");
assert.ok(/function peekCursorQuota\(\) \{\r?\n  return COMPLIANT_LOCAL_ONLY_FEEDS\.cursor\(\);/.test(kimiSource), "peekCursorQuota must fail closed");
assert.ok(kimiSource.includes("cachedCursorQuota()"), "backgroundTick must keep the cachedCursorQuota() job");

const peekedCursor = peekCursorQuota();
assert.equal(peekedCursor.status, "local-only");
assert.equal(peekedCursor.reason, "compliant-local-only");
assert.deepEqual(
  Object.keys(peekedCursor).sort(),
  ["detail", "items", "key", "label", "pct", "reason", "status", "valueLabel"],
  "local-only feed must expose exactly the 8 contract fields",
);
assert.equal(peekedCursor.pct, null);
assert.deepEqual(peekedCursor.items, []);
assert.equal(peekedCursor.detail, "请在 Cursor 官方客户端或控制台查看剩余额度");
assert.equal(peekedCursor.valueLabel, "今日暂无本地消耗");

const cursorLocal = COMPLIANT_LOCAL_ONLY_FEEDS.cursor({ cursor: 12500 }, 50000);
assert.equal(cursorLocal.status, "local-only");
assert.equal(cursorLocal.valueLabel, "今日已用 1.3万 (25%)", "local usage must format with rounded percent");
assert.equal(compliantLocalOnlyQuota("x", "X", "d").pct, null);
assert.equal(formatLocalUsageLabel(0, 100), "今日暂无本地消耗");
assert.equal(formatLocalUsageLabel(-5, 100), "今日暂无本地消耗");
assert.equal(formatLocalUsageLabel(12500, 50000), "今日已用 1.3万 (25%)");
assert.ok(
  /COMPLIANT_LOCAL_ONLY_FEEDS\.cursor\(byTool, total\)/.test(kimiSource),
  "quotaFeeds slot 2 must serve the compliant local-only cursor feed",
);

// 5. 状态 schema：geminiActiveFingerprint / geminiSnapshots 贯通 normalizeLoadedState 与 setState
const normalized = normalizeLoadedState({ someLegacyField: 1 });
assert.deepEqual(normalized.geminiSnapshots, {}, "normalizeLoadedState must default geminiSnapshots");
assert.equal(normalized.geminiActiveFingerprint, "", "normalizeLoadedState must default geminiActiveFingerprint");
const kept = normalizeLoadedState({
  geminiActiveFingerprint: "agy-cli",
  geminiSnapshots: { "agy-cli": { key: "gemini", status: "ok" } },
});
assert.equal(kept.geminiActiveFingerprint, "agy-cli");
assert.equal(kept.geminiSnapshots["agy-cli"].key, "gemini");

const geminiSnapshot = {
  key: "gemini",
  label: "Antigravity (agy)",
  status: "ok",
  value: 20,
  total: 100,
  valueLabel: "剩余 80%",
  detail: "剩余 80%",
  pct: 20,
  items: [],
  capturedAt: new Date().toISOString(),
  lastSuccessfulAt: new Date().toISOString(),
};
setState({
  glmActiveFingerprint: "",
  cursorSnapshots: {},
  grokSnapshots: {},
  codexSnapshots: {},
  kimiSnapshots: {},
  geminiActiveFingerprint: "agy-cli",
  geminiSnapshots: { "agy-cli": geminiSnapshot },
});
const stored = getState();
assert.equal(stored.geminiActiveFingerprint, "agy-cli", "setState must retain geminiActiveFingerprint");
assert.equal(stored.geminiSnapshots["agy-cli"].label, "Antigravity (agy)", "setState must retain geminiSnapshots");
// 还原：清掉测试注入的 gemini 状态，避免影响其它套件对运行态的假设
setState({
  glmActiveFingerprint: "",
  cursorSnapshots: {},
  grokSnapshots: {},
  codexSnapshots: {},
  kimiSnapshots: {},
  geminiActiveFingerprint: "",
  geminiSnapshots: {},
});

// 6. quotaCacheTtl / withFetchDeadline / backgroundTick 源码契约
assert.equal(quotaCacheTtl({ status: "ok", key: "gemini" }), 30 * 60 * 1000, "Gemini ok cache must relax to 30min");
assert.equal(quotaCacheTtl({ status: "ok", key: "glm" }), 5 * 60 * 1000, "non-Gemini ok cache stays 5min");
assert.equal(quotaCacheTtl({ status: "error", reason: "auth" }), 30 * 60 * 1000, "auth errors must back off 30min");
assert.equal(quotaCacheTtl({ status: "error", reason: "not-connected" }), 30 * 60 * 1000, "not-connected must back off 30min");
assert.equal(quotaCacheTtl({ status: "error", reason: "read" }), 30 * 1000, "network read errors stay 30s");
assert.equal(feedFreshEnoughForCache({ status: "error", reason: "read" }), true, "error feeds skip freshness gate");
assert.equal(feedFreshEnoughForCache({ status: "ok", capturedAt: new Date().toISOString() }), true, "fresh ok feed passes");
assert.equal(
  feedFreshEnoughForCache({ status: "ok", capturedAt: new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString() }),
  false,
  "ok feed older than 12h must never serve from cache",
);

assert.ok(withFetchDeadline instanceof Function, "withFetchDeadline must be exported");

// backgroundTick：force 必须清 gemini 缓存时间戳，且调度 cachedGeminiQuota
assert.ok(/if \(force\) \{[\s\S]*?geminiQuotaCache\.at = 0;/.test(kimiSource), "backgroundTick force must reset geminiQuotaCache.at");
assert.ok(
  kimiSource.includes("jobs.push(cachedGeminiQuota().catch(() => null));"),
  "backgroundTick must schedule cachedGeminiQuota",
);
assert.ok(kimiSource.includes("state.geminiActiveFingerprint = fingerprint;"), "gemini ok feeds must update geminiActiveFingerprint");
assert.ok(kimiSource.includes('persistProviderQuota("geminiSnapshots"'), "gemini ok feeds must persist via persistProviderQuota");
assert.ok(kimiSource.includes("quotaCacheTtl(geminiQuotaCache.feed)"), "cachedGeminiQuota must honor quotaCacheTtl auth backoff");
assert.ok(
  !/async function fetchGeminiQuota[\s\S]{0,600}OPENCODEX/.test(kimiSource),
  "Gemini runtime path must not read opencodex admin token/quota endpoints",
);
assert.ok(kimiSource.includes('AGY_QUOTA_FINGERPRINT = "agy-cli"'), "Gemini quota fingerprint must be agy-cli");
assert.ok(kimiSource.includes('AGY_USAGE_ARGS = ["-p", "/usage", "--print-timeout", "20s", "--output-format", "text"]'), "official agy usage args must stay");

// 7. popover.html / index.html UI 契约
const popoverSource = fs.readFileSync(path.resolve(__dirname, "..", "popover.html"), "utf8");
assert.ok(popoverSource.includes("items.slice(0, 4)"), "popover must render up to 4 quota rows (agy has 4 buckets)");
assert.ok(popoverSource.includes("'local-only': '仅本地统计'"), "popover must label the local-only status");
assert.ok(/feed\.status === 'local-only'/.test(popoverSource), "popover must render the compact local-only card");
assert.ok(popoverSource.includes("[glm, gemini, cursor, grok, codex, kimi]"), "popover card order must be glm, gemini, cursor, grok, codex, kimi");
assert.ok(
  popoverSource.includes("(['not-connected', 'error', 'waiting'].includes(item.status) || (Number(item.pct) === 4 && item.status !== 'ok'))"),
  "popover must guard remaining text against unavailable pct-4 rows",
);
const indexSource = fs.readFileSync(path.resolve(__dirname, "..", "index.html"), "utf8");
assert.ok(
  indexSource.includes("(['not-connected', 'error', 'waiting'].includes(item.status) || (Number(item.pct) === 4 && item.status !== 'ok'))"),
  "index must guard remaining text against unavailable pct-4 rows",
);

// ---- 12-04：agy auth 分类 / 30m 自愈退避 / Grok OIDC 静默续期 ----

// 8. isAgyAuthRequiredError：票据过期特征识别，超时/网络错误不算 auth
assert.equal(isAgyAuthRequiredError({ stderr: "Authentication required. Run `agy auth login`." }), true);
assert.equal(isAgyAuthRequiredError({ stdout: "visit https://accounts.google.com/o/oauth2/auth?client_id=x" }), true);
assert.equal(isAgyAuthRequiredError({ stderr: "", stdout: "", message: "Command failed: agy.exe" }), false, "plain command failure is not auth");
assert.equal(isAgyAuthRequiredError({ stderr: "", stdout: "", message: "Request timed out after 25000ms" }), false, "timeout is not auth");
assert.equal(isAgyAuthRequiredError({ stderr: "", stdout: "", message: "ECONNRESET network error" }), false, "network error is not auth");
assert.equal(isAgyAuthRequiredError(null), false);
assert.equal(isAgyAuthRequiredError(undefined), false);

// 9. geminiQuotaUnavailable("auth")：文案指登录失效而非未安装；auth 走 30min 退避
const agyAuthFeed = geminiQuotaUnavailable("auth");
assert.equal(agyAuthFeed.reason, "auth");
assert.equal(quotaCacheTtl(agyAuthFeed), 30 * 60 * 1000, "agy auth feed must back off 30min");
assert.match(agyAuthFeed.detail, /登录/);
assert.doesNotMatch(agyAuthFeed.detail, /未找到/, "auth must never say the binary is missing");
assert.equal(geminiQuotaUnavailable("not-connected").reason, "not-connected", "not-connected stays reserved for a missing agy binary");

// 10. geminiQuotaFromLastGood：12h 新鲜窗内标 stale 直出且保留 auth 退避；超龄/缺失如实降级
const freshAgyGood = {
  key: "gemini",
  label: "Antigravity (agy)",
  status: "ok",
  detail: "剩余 80%",
  items: [],
  capturedAt: new Date().toISOString(),
  lastSuccessfulAt: new Date().toISOString(),
};
const agyStale = geminiQuotaFromLastGood(freshAgyGood, "auth");
assert.equal(agyStale.status, "stale");
assert.equal(agyStale.reason, "auth", "reason must stay auth so quotaCacheTtl keeps backing off 30min");
assert.equal(quotaCacheTtl(agyStale), 30 * 60 * 1000);
assert.match(agyStale.detail, /登录已过期/);
assert.ok(agyStale.lastAttemptAt);
const agedAgyGood = {
  ...freshAgyGood,
  capturedAt: new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString(),
  lastSuccessfulAt: new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString(),
};
const agyFallback = geminiQuotaFromLastGood(agedAgyGood, "auth");
assert.equal(agyFallback.reason, "auth", "over-12h lastGood must fall back to the unavailable auth feed");
assert.doesNotMatch(agyFallback.detail, /显示最近数据/);
assert.equal(geminiQuotaFromLastGood(null, "auth").reason, "auth", "missing lastGood must fall back cleanly");

// 11. ensureGrokCliAuth：临时 GROK_HOME 下的静默续期契约（真实 ~/.grok/auth.json 不许碰）→ 移入文件末尾 async IIFE

// 12. 源码契约：不许出现 12h 硬编码记忆锁（自愈靠 quotaCacheTtl auth 30min + force 清缓存）
assert.ok(
  !kimiSource.includes("agyAuthBlockedUntil"),
  "no 12h agyAuthBlockedUntil memory lock may exist (self-healing is quotaCacheTtl auth backoff)",
);
assert.ok(kimiSource.includes("function isAgyAuthRequiredError"), "agy auth classifier must stay in source");
assert.ok(
  /reason: authRequired \? "auth" : "read"/.test(kimiSource),
  "fetchGeminiQuota must log the auth/read classification",
);
assert.ok(
  kimiSource.includes("GROK_OIDC_REFRESH_SKEW_MS"),
  "grok oidc refresh skew constant must stay",
);
assert.ok(
  !/logIslandEvent\([^)]*refresh_token|logIslandEvent\([^)]*access/.test(kimiSource),
  "oidc refresh logs must never carry tokens",
);
// grokQuotaFromLastGood 与 geminiQuotaFromLastGood 同构：12h 窗内 stale 直出 + auth 退避
const freshGrokGood = {
  key: "grok",
  label: "Grok",
  status: "ok",
  detail: "剩余 37%",
  items: [],
  capturedAt: new Date().toISOString(),
  lastSuccessfulAt: new Date().toISOString(),
};
const grokStale = grokQuotaFromLastGood(freshGrokGood, "auth");
assert.equal(grokStale.status, "stale");
assert.equal(grokStale.reason, "auth");
assert.equal(quotaCacheTtl(grokStale), 30 * 60 * 1000, "grok stale-auth feed must back off 30min");
assert.match(grokStale.detail, /登录已过期/);
assert.equal(grokQuotaFromLastGood(null, "auth").reason, "auth", "grok missing lastGood falls back cleanly");

// fetchGeminiQuota 在找不到 agy 二进制时必须干净降级（不抛异常、不真跑 CLI）。
(async () => {
  await awaitTest(withFetchDeadline);
  await awaitGeminiDegrade();
  await awaitGrokOidcEnsure();
  console.log("quota providers ok");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

// 11. ensureGrokCliAuth：临时 GROK_HOME 下的静默续期契约（真实 ~/.grok/auth.json 不许碰）
async function awaitGrokOidcEnsure() {
  const grokHome = fs.mkdtempSync(path.join(os.tmpdir(), "island-grok-home-"));
  const originalGrokHome = process.env.GROK_HOME;
  process.env.GROK_HOME = grokHome;
  try {
    const authPath = path.join(grokHome, "auth.json");
    const futureAuth = {
      "https://auth.x.ai::openid": {
        key: "future-access",
        refresh_token: "future-refresh",
        oidc_client_id: "openid-client",
        expires_at: new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString(),
        email: "hidden@example.com",
        user_id: "user-42",
      },
    };
    fs.writeFileSync(authPath, JSON.stringify(futureAuth), "utf8");
    const ensured = await ensureGrokCliAuth();
    assert.ok(ensured, "a valid future expiry must resolve auth without any network call");
    assert.equal(ensured.bearer, "future-access");
    assert.equal(ensured.expired, false);
    assert.equal(ensured.refresh_token, undefined, "selectGrokCliAuth must keep refresh_token off the returned object");
    assert.equal(ensured.email, undefined, "selectGrokCliAuth must keep email off the returned object");

    const expiredAuth = {
      "https://auth.x.ai::openid": {
        key: "old-access",
        expires_at: "2026-08-01T00:00:00.000Z",
        user_id: "user-42",
      },
    };
    fs.writeFileSync(authPath, JSON.stringify(expiredAuth), "utf8");
    const expiredEnsured = await ensureGrokCliAuth();
    assert.ok(expiredEnsured, "expired auth without refresh_token must return cleanly (no throw)");
    assert.equal(expiredEnsured.expired, true, "auth stays expired when there is nothing to renew with");
  } finally {
    if (originalGrokHome === undefined) delete process.env.GROK_HOME;
    else process.env.GROK_HOME = originalGrokHome;
    fs.rmSync(grokHome, { recursive: true, force: true });
  }
}

async function awaitTest(deadlineFn) {
  try {
    await deadlineFn(new Promise(() => {}), 40);
    assert.fail("withFetchDeadline must reject on timeout");
  } catch (error) {
    assert.match(error.message, /quota fetch deadline exceeded \(40ms\)/, "deadline rejection must carry the ms budget");
  }
  const value = await deadlineFn(Promise.resolve("ok"), 1000);
  assert.equal(value, "ok", "withFetchDeadline must pass through resolved promises");
}

async function awaitGeminiDegrade() {
  const original = {
    HOME: process.env.HOME,
    USERPROFILE: process.env.USERPROFILE,
    LOCALAPPDATA: process.env.LOCALAPPDATA,
    OPENTOKEN_AGY_BIN: process.env.OPENTOKEN_AGY_BIN,
  };
  process.env.HOME = "/nonexistent-island-home";
  process.env.USERPROFILE = "/nonexistent-island-home";
  process.env.LOCALAPPDATA = "";
  delete process.env.OPENTOKEN_AGY_BIN;
  try {
    assert.equal(findAgyBinary(), "", "no whitelisted agy binary must yield an empty resolve");
    const feed = await fetchGeminiQuota();
    assert.equal(feed.status, "error");
    assert.equal(feed.reason, "not-connected", "missing agy binary must degrade to not-connected");
    for (const item of feed.items) assert.equal(item.remainingLabel, "--");
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}
