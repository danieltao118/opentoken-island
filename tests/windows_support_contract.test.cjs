const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));

const pkg = readJson("package.json");
const packageLock = readJson("package-lock.json");
assert.equal(pkg.version, "0.1.6");
assert.equal(packageLock.version, pkg.version);
assert.equal(packageLock.packages[""].version, pkg.version);
assert.equal(pkg.scripts.test, "node tests/windows_support_contract.test.cjs && node tests/usage_trends.test.cjs && node tests/data_contract.test.cjs && node tests/quota_providers.test.cjs && node tests/leaderboard_race.test.cjs && node tests/leaderboard_sync.test.cjs && node tests/sync_pipeline.test.cjs && node tests/leaderboard_city.test.cjs && node tests/leaderboard_binding.test.cjs && node tests/leaderboard_window.test.cjs && node tests/server_api.test.cjs && node tests/build_summary.test.cjs && node tests/upload_scan.test.cjs");
assert.equal(pkg.scripts["tauri:dev"], "tauri dev");
assert.equal(pkg.scripts["tauri:build"], "tauri build");
assert.equal(pkg.devDependencies["@tauri-apps/cli"], "^2.11.3");

const config = readJson("src-tauri/tauri.conf.json");
assert.equal(config.version, pkg.version);
assert.equal(config.identifier, "com.opentoken.island.windows");
assert.equal(config.productName, "OpenToken Island");
assert.equal(config.build.frontendDist, "../desktop-placeholder");
assert.equal(config.app.withGlobalTauri, false);
assert.deepEqual(config.bundle.targets, ["nsis"]);
assert.ok(config.bundle.icon.includes("icons/icon.png"));
assert.ok(config.bundle.icon.includes("icons/icon.ico"));
assert.equal(config.bundle.resources["../server.js"], "server.js");
assert.equal(config.bundle.resources["../popover.html"], "popover.html");
assert.equal(config.bundle.resources["../island.html"], "island.html");
assert.equal(config.bundle.resources["../index.html"], "index.html");
assert.equal(config.bundle.resources["../assets/"], "assets/");
assert.equal(config.bundle.windows.nsis.installMode, "currentUser");
assert.equal(config.bundle.windows.nsis.installerHooks, "nsis-hooks.nsh");
assert.ok(fs.existsSync(path.join(root, "src-tauri/icons/icon.ico")));

const cargoToml = fs.readFileSync(path.join(root, "src-tauri/Cargo.toml"), "utf8");
const cargoLock = fs.readFileSync(path.join(root, "src-tauri/Cargo.lock"), "utf8");
const cargoVersion = cargoToml.match(/^version = "([^"]+)"/m)?.[1];
const lockedAppVersion = cargoLock.match(/\[\[package\]\]\s+name = "opentoken-island"\s+version = "([^"]+)"/m)?.[1];
assert.equal(cargoVersion, pkg.version);
assert.equal(lockedAppVersion, pkg.version);
assert.match(cargoToml, /tauri = \{ version = "2"/);
assert.match(cargoToml, /features = \["tray-icon", "image-png"\]/);

const mainRs = fs.readFileSync(path.join(root, "src-tauri/src/main.rs"), "utf8");
const popoverHtml = fs.readFileSync(path.join(root, "popover.html"), "utf8");
assert.match(
  mainRs,
  /#!\[cfg_attr\(\s*all\(not\(debug_assertions\), target_os = "windows"\),\s*windows_subsystem = "windows"\s*\)\]/,
  "Windows release builds must use GUI subsystem so no cmd window appears"
);
assert.match(
  mainRs,
  /prewarm_windows\(app\.handle\(\)\)\?/,
  "Panel WebView should be created hidden during setup so first tray hover/click is fast"
);
assert.match(
  mainRs,
  /ensure_startup_registration\(\)\?/,
  "Windows release builds must register the tray app in HKCU Run for startup residency"
);
assert.match(
  mainRs,
  /MenuItem::with_id\(app, "open-panel", "打开面板"/,
  "Tray menu labels must be Chinese"
);
assert.match(
  mainRs,
  /MenuItem::with_id\(app, "show-island", "显示小岛"/,
  "Tray menu must expose the compact island window in Chinese"
);
assert.match(
  mainRs,
  /MenuItem::with_id\(app, "show-quota-bar", "显示额度条"/,
  "Tray menu must expose a persistent Coding Quota Bar style compact window"
);
assert.match(
  mainRs,
  /MenuItem::with_id\(app, "hide-quota-bar", "隐藏额度条"/,
  "Tray menu must let users hide the persistent compact quota bar"
);
assert.match(
  mainRs,
  /MenuItem::with_id\(app, "open-browser", "浏览器打开界面"/,
  "Tray menu must open the browser UI with a Chinese label"
);
assert.match(
  mainRs,
  /MenuItem::with_id\(app, "open-logs", "打开日志"/,
  "Tray menu must open logs with a Chinese label"
);
assert.match(
  mainRs,
  /MenuItem::with_id\(app, "quit", "退出 OpenToken 小岛"/,
  "Tray quit action must use the Chinese app name"
);
assert.match(
  mainRs,
  /tooltip\("OpenToken 小岛 - 悬停查看今日额度"\)/,
  "Tray tooltip must be Chinese"
);
assert.match(
  mainRs,
  /ensure_quota_bar_window\(app\)\?/,
  "The persistent quota bar should be prewarmed so opening it is fast"
);
assert.match(
  mainRs,
  /fn show_quota_bar\([\s\S]*?window\.show\(\)\?;[\s\S]*?Ok\(\(\)\)/,
  "Show Quota Bar must reveal the compact window"
);
assert.doesNotMatch(
  mainRs.match(/fn show_quota_bar[\s\S]*?fn /)?.[0] || "",
  /schedule_hide_island|schedule_hide_quota_bar/,
  "Show Quota Bar must stay resident instead of auto-hiding after a timer"
);
assert.match(
  mainRs,
  /TrayIconEvent::Enter[\s\S]*show_hover_panel/,
  "Tray hover must show the full quota panel when the cursor enters the tray icon"
);
assert.match(
  mainRs,
  /TrayIconEvent::Move[\s\S]*show_hover_panel/,
  "Tray hover should keep the full quota panel aligned while the cursor moves over the tray icon"
);
assert.match(
  mainRs,
  /TrayIconEvent::Leave[\s\S]*schedule_hide_panel/,
  "Tray hover must schedule the panel to hide after the cursor leaves the tray icon"
);
assert.match(
  mainRs,
  /TrayIconEvent::Click[\s\S]*pin_panel/,
  "Left click must pin the panel so it stays visible"
);
assert.match(
  mainRs,
  /WindowEvent::Focused\(false\)[\s\S]*hide_pinned_panel_on_blur/,
  "Pinned tray panel must hide when the user clicks outside and the window loses focus"
);
assert.match(
  mainRs,
  /external_url\("popover\.html"\)[\s\S]*WebviewWindowBuilder::new\(app, PANEL_LABEL/,
  "The tray panel must render the same popover UI used by the browser panel"
);
assert.match(
  mainRs,
  /WebviewWindowBuilder::new\(app, PANEL_LABEL[\s\S]*\.decorations\(false\)[\s\S]*\.transparent\(true\)[\s\S]*\.skip_taskbar\(true\)[\s\S]*\.always_on_top\(true\)/,
  "The tray panel must be a transparent, borderless floating layer"
);
assert.match(
  mainRs,
  /const PANEL_ANCHOR_GAP: i32 = 430;/,
  "The full tray panel should lift as far as possible above the Windows hidden-icons flyout"
);
assert.match(
  mainRs,
  /floating_position\(\s*app,\s*cursor,\s*rect,\s*PANEL_WINDOW_WIDTH,\s*PANEL_WINDOW_HEIGHT,\s*FLOATING_MARGIN,\s*PANEL_ANCHOR_GAP,?\s*\)/,
  "The full tray panel must use a larger anchor gap than the screen edge clamp margin"
);
assert.doesNotMatch(
  mainRs,
  /show_hover_island/,
  "Hover must not use the short island surface"
);
assert.match(
  popoverHtml,
  /backdrop-filter:blur\(26px\)/,
  "Popover panel should use glass blur for a refined floating surface"
);
assert.match(
  popoverHtml,
  /background:linear-gradient\([^;]+rgba\(18,18,20,\.82\)/,
  "Popover panel should have translucent glass background"
);
assert.match(
  popoverHtml,
  /body\{[^}]*padding:18px/,
  "Popover body should leave enough transparent padding for shadow and rounded corners"
);
assert.match(popoverHtml, /quotaList/, "Popover must render the GLM quota module");
assert.match(popoverHtml, /renderQuotaItems/, "Popover quota cards must render nested quota items");
assert.match(popoverHtml, /quota-items/, "Popover quota UI should support multiple rows per provider");
assert.match(popoverHtml, /renderGlmQuotaCard/, "Popover should keep the GLM quota card renderer");
assert.match(popoverHtml, /renderQuotaCard/, "Popover should reuse one quota-card renderer for GLM, Cursor, and Grok");
assert.match(popoverHtml, /key === 'cursor'/, "Popover must render a Cursor quota card");
assert.match(popoverHtml, /key === 'grok'/, "Popover must render a Grok quota card");
assert.match(popoverHtml, /key === 'codex'/, "Popover must render a Codex quota card");
assert.match(popoverHtml, /label: 'Codex'/, "Popover should keep a Codex quota fallback card");
assert.match(popoverHtml, /周额度/, "Codex quota card should show the weekly window when present");
assert.match(popoverHtml, /quota-card-wide/, "GLM quota card should span the panel width");
assert.match(popoverHtml, /quotaRemainingText/, "Quota rows should emphasize the remaining percentage");
assert.match(popoverHtml, /usedLabel/, "Cursor quota rows should headline used percent like the Cursor dashboard");
assert.doesNotMatch(popoverHtml, /item\.usageLabel\s*\|\|\s*item\.rawValueLabel\s*\|\|\s*item\.valueLabel/, "Quota rows should not repeat raw used/total values beside the remaining percentage");
assert.match(popoverHtml, /周期额度/, "Grok quota card should show the SuperGrok period bar");
assert.doesNotMatch(popoverHtml, /额外积分/, "Grok quota card should not show an extra-credits row");
assert.match(popoverHtml, /重置/, "Popover should show reset time details from Coding Quota Bar");
assert.match(popoverHtml, /\.bar\{display:block/, "Quota and tool progress bars should render as real horizontal bars");
assert.doesNotMatch(popoverHtml, /visibleTools\(data\.tools\)/, "Tool usage rows should show every tracked agent, including Codex");
assert.doesNotMatch(popoverHtml, /!\s*\/\^codex\$\/i\.test/, "Codex usage should not be filtered out of agent usage stats");
assert.match(popoverHtml, /id="pauseButton"/, "Pause button should have an explicit behavior hook");
assert.match(popoverHtml, /function toggleRefreshPause/, "Pause button should pause and resume panel auto-refresh");
assert.match(popoverHtml, /fetch\(API \+ '\/summary', \{ cache: 'no-store', signal: loadController\.signal \}\)/, "Popover summary reads should bypass WebView HTTP cache and cancel stale requests");
assert.match(popoverHtml, /loadController\.abort\(\)/, "Popover should cancel an older summary request before starting a new one");
assert.match(popoverHtml, /visibilitychange[\s\S]*load\(\)/, "Popover should refresh when a hidden WebView becomes visible again");
assert.match(popoverHtml, /addEventListener\('focus', load\)/, "Popover should refresh when the pinned panel receives focus");
assert.match(popoverHtml, /pointerenter[\s\S]*load\(\)/, "Popover should refresh when the tray-hover panel is shown again");
assert.match(popoverHtml, /id="logButton"/, "Log icon button should have an explicit behavior hook");
assert.match(popoverHtml, /function openLogs/, "Log icon button should open the local event log");
assert.match(popoverHtml, /id="leaderboardButton"/, "Panel should expose a button for the public SCYS token ranking");
assert.match(popoverHtml, /function openLeaderboard/, "Leaderboard button should open the real ranking page through the local API");
assert.match(popoverHtml, /\/open-leaderboard/, "Leaderboard button should call the local default-browser opener");
assert.match(popoverHtml, /actualTotalLabel/, "Popover hero should emphasize the actual fresh input and output total");
assert.match(popoverHtml, /\.rank\{display:grid/, "Popover should visibly render the real leaderboard rank");
assert.match(popoverHtml, /id="totalCaption" class="label">榜单分/, "Hero should show the SCYS board score");
assert.match(popoverHtml, /实际 Token（本机）/, "Local raw usage remains a rank-fact cell, not the hero");
assert.match(popoverHtml, /lastHeroScore/, "Hero board score must not flash empty while a sync is in flight");
assert.match(popoverHtml, /id="serviceText"[^>]*role="status"[^>]*aria-live="polite"/, "Service updates should be announced accessibly");
assert.ok(
  popoverHtml.indexOf('id="usageTrend"') < popoverHtml.indexOf('id="toolList"')
    && popoverHtml.indexOf('id="toolList"') < popoverHtml.indexOf('id="rankFacts"')
    && popoverHtml.indexOf('id="rankFacts"') < popoverHtml.indexOf('id="leaderboardToolList"')
    && popoverHtml.indexOf('id="leaderboardToolList"') < popoverHtml.indexOf('id="quotaList"'),
  "Panel sections should prioritize local usage and GLM trend before leaderboard details and quota",
);
assert.match(popoverHtml, /同账号全部电脑 · 按 tokenrank profile/, "The all-device model section must be visibly labeled as cross-device SCYS profile data");
assert.match(popoverHtml, /tool\.detail/, "Tool rows should expose the raw leaderboard score as secondary detail");
assert.match(popoverHtml, /id="usageTrend"/, "Panel bottom should show useful usage trend data");
assert.match(popoverHtml, /function renderUsageTrend/, "Panel should render GLM usage trend bars");
assert.match(popoverHtml, /trend-bars/, "GLM daily, seven-day, and thirty-day stats should render as bar charts");
assert.match(popoverHtml, /activeTrendPeriod\s*=\s*'24h'/, "Popover should default GLM trends to the recent 24 hours");
assert.match(popoverHtml, /class="trend-tabs"/, "Popover should switch 24h, 7d, and 30d trends in one compact chart");
assert.match(popoverHtml, /function setTrendPeriod/, "Trend tabs should update the focused usage period without crowding the panel");
assert.match(popoverHtml, /class="trend-detail"/, "Hourly trend bars should expose readable in-panel details");
assert.match(popoverHtml, /data-trend-index/, "Trend bars should support selecting an hour to inspect exact usage");
assert.match(popoverHtml, /const TREND_PERIOD_KEYS = \['24h', '7d', '30d'\]/, "Trend tabs must remain fixed even when one API period fails");
assert.match(popoverHtml, /TREND_PERIOD_KEYS\.map/, "Trend rendering should merge periods into the fixed view contract");
assert.match(popoverHtml, /本轮读取失败，将自动重试/, "Trend errors must not be mislabeled as no data");
assert.match(popoverHtml, /该时段暂无 Token 消耗/, "A valid empty period should have a distinct zero-usage message");
assert.match(popoverHtml, /峰值小时' : '峰值日期/, "Trend summary labels should distinguish hourly and daily periods");
assert.match(popoverHtml, /选中小时' : '选中日期/, "Trend selection labels should distinguish hourly and daily periods");
assert.match(popoverHtml, /aria-pressed=/, "Trend tabs and bars should expose their selected state");
assert.equal((popoverHtml.match(/function renderTrendBars\(/g) || []).length, 1, "Trend bars must have one authoritative renderer");
assert.equal((popoverHtml.match(/function renderUsageTrend\(/g) || []).length, 1, "Usage trends must have one authoritative renderer");
assert.doesNotMatch(popoverHtml, /class="badges"|function renderBadges|function renderQuests|Hot Streak|Daily Quest/, "Low-value gamification badges and quests should not crowd out quota data");
assert.doesNotMatch(popoverHtml, /Builder Lv|XP|class="game"|rankDelta|xpText|rankGap|level-line|battle/, "Panel must not show synthetic level, XP, or game battle data");
assert.match(popoverHtml, /id="rankFacts"/, "Panel should replace game data with real leaderboard facts");
assert.match(popoverHtml, /function renderRankFacts/, "Panel should render leaderboard facts from the summary payload");
assert.doesNotMatch(popoverHtml, /Codex Main/, "Static badge placeholders should not flash Codex while it is hidden");
assert.doesNotMatch(popoverHtml, /Waiting GPT\/OpenAI rows/, "Quota UI should not show GPT\/OpenAI as the Codex quota card");
assert.doesNotMatch(popoverHtml, /[^<]\/(?:span|strong)>/, "Popover HTML must not contain malformed closing tags that corrupt layout");
assert.doesNotMatch(popoverHtml, /\uFFFD|鎺|鐩|璇|绛|涓婃姤|浜縛|涓嘸/, "Popover must not contain mojibake strings");

const islandHtml = fs.readFileSync(path.join(root, "island.html"), "utf8");
assert.doesNotMatch(islandHtml, /data\.game|xpPct|Builder Lv|XP/, "Island notification must not depend on synthetic game or XP fields");
assert.match(islandHtml, /rankProgressPct/, "Island progress should use real leaderboard-derived progress");
assert.match(islandHtml, /function refreshOpenTokenIsland/, "Prewarmed island windows must refresh when shown");
assert.match(islandHtml, /setInterval\(refreshOpenTokenIsland, 10000\)/, "Island must not freeze on its prewarm snapshot");

const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.doesNotMatch(indexHtml, /Builder Lv|XP|rankDelta|xpText|rankGap|High Output|Codex Main|Hot Streak|216k|#17/, "Browser dashboard must not contain old synthetic demo metrics");
assert.match(indexHtml, /renderRankFacts/, "Browser dashboard should render real leaderboard facts");
assert.match(indexHtml, /actualTotalLabel/, "Browser dashboard hero should emphasize the actual fresh input and output total");
assert.match(indexHtml, /id="leaderboardToolList"/, "Browser dashboard should separate leaderboard tool composition from local usage");
assert.match(indexHtml, /loadController\.abort\(\)/, "Browser dashboard should reject stale overlapping summary responses");

const windowsSupport = fs.readFileSync(path.join(root, "src-tauri/src/windows_support.rs"), "utf8");
const nsisHooks = fs.readFileSync(path.join(root, "src-tauri/nsis-hooks.nsh"), "utf8");
assert.doesNotMatch(nsisHooks, /NSIS_HOOK_PREUNINSTALL/);
assert.match(nsisHooks, /NSIS_HOOK_POSTINSTALL/);
assert.match(nsisHooks, /NSIS_HOOK_POSTUNINSTALL/);
assert.match(nsisHooks, /OpenToken 小岛\.lnk/, "Installer should create a Chinese desktop shortcut");
assert.match(nsisHooks, /Delete "\$DESKTOP\\OpenToken Island\.lnk"/, "Installer should remove the English desktop shortcut name");
assert.match(
  nsisHooks,
  /NSIS_HOOK_POSTUNINSTALL[\s\S]*Delete "\$DESKTOP\\OpenToken 小岛\.lnk"/,
  "Uninstall must remove the Chinese desktop shortcut"
);
assert.match(nsisHooks, /\$\{If\} \$UpdateMode <> 1/);
assert.match(nsisHooks, /DeleteRegValue HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Run" "OpenTokenIsland"/);
assert.match(
  windowsSupport,
  /STARTUP_RUN_KEY: &str = r"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run"/,
  "Startup registration must use the current user's Run key"
);
assert.match(
  windowsSupport,
  /STARTUP_RUN_VALUE_NAME: &str = "OpenTokenIsland"/,
  "Startup Run value should be stable across releases"
);
assert.match(
  windowsSupport,
  /startup_registry_args\(exe: &Path\) -> Vec<String>/,
  "Startup registry arguments should be generated in a testable helper"
);
assert.match(
  windowsSupport,
  /server_command_context\(server: &Path\) -> \(PathBuf, OsString\)/,
  "Node server launch should reduce an installed path with spaces to a working directory plus filename"
);
assert.match(mainRs, /let \(server_dir, server_arg\) = server_command_context\(&server\)/);
assert.match(mainRs, /\.arg\(server_arg\)\s*\.current_dir\(server_dir\)/);
const officialRsCandidate = 'home.join(".opentoken").join("bin").join("opentoken.exe")';
const legacyRsCandidate = 'home.join(".local").join("bin").join("opentoken.exe")';
assert.ok(
  windowsSupport.indexOf(officialRsCandidate) >= 0 && windowsSupport.indexOf(legacyRsCandidate) >= 0,
  "Windows GUI should know both the official .opentoken and legacy .local OpenToken binaries"
);
assert.ok(
  windowsSupport.indexOf(officialRsCandidate) < windowsSupport.indexOf(legacyRsCandidate),
  "Windows GUI must prefer the official .opentoken binary over the legacy .local command"
);
assert.match(mainRs, /OPENTOKEN_ISLAND_APP_VERSION", env!\("CARGO_PKG_VERSION"\)/);
assert.match(windowsSupport, /json\.get\("appVersion"\)[\s\S]*env!\("CARGO_PKG_VERSION"\)/);

const serverJs = fs.readFileSync(path.join(root, "server.js"), "utf8");
assert.match(serverJs, /const APP_VERSION = String\(process\.env\.OPENTOKEN_ISLAND_APP_VERSION/);
assert.match(serverJs, /appVersion: APP_VERSION/);
// 0.1.5+：代理 detached 常驻 + 版本接管。固化关键行为，防止回退成「GUI 退出杀代理」。
assert.match(mainRs, /DETACHED_PROCESS/, "Server must spawn detached so the proxy survives GUI exit");
assert.doesNotMatch(mainRs, /child\.kill\(\)/, "GUI exit must NOT kill the always-on proxy");
assert.match(
  mainRs,
  /request_server_shutdown\(DEFAULT_PORT\)/,
  "Version takeover must try graceful shutdown before failing on an incompatible proxy"
);
assert.match(windowsSupport, /pub fn request_server_shutdown\(port: u16\)/);
assert.match(serverJs, /\/api\/shutdown/, "Server must expose a local shutdown endpoint for takeover and uninstall");
assert.match(
  serverJs,
  /\(Array\.isArray\(payload\.rows\) \|\| rewritten\) \? JSON\.stringify\(forwardPayload\) : body/,
  "Signed v2 envelopes must be forwarded byte-exact; unsigned v1 or unsigned v2 hourly batches may be rebuilt"
);
const officialOpenTokenCandidate = 'path.join(HOME, ".opentoken", "bin", "opentoken.exe")';
const legacyOpenTokenCandidate = 'path.join(HOME, ".local", "bin", "opentoken.exe")';
assert.ok(
  serverJs.indexOf(officialOpenTokenCandidate) < serverJs.indexOf(legacyOpenTokenCandidate),
  "Windows GUI must prefer the official .opentoken binary over a legacy .local command"
);
assert.match(
  serverJs,
  /function backgroundTick[\s\S]*localSnapshotNeedsRefresh\(today, force\)[\s\S]*refreshUsageInBackground\(today\)/,
  "A background coordinator must refresh the durable local snapshot outside summary reads"
);
assert.match(serverJs, /function backgroundTick[\s\S]*cachedCursorQuota\(\)/, "Background ticks must refresh Cursor quota outside summary reads");
assert.match(serverJs, /function backgroundTick[\s\S]*cachedGrokQuota\(\)/, "Background ticks must refresh Grok quota outside summary reads");
assert.match(serverJs, /function backgroundTick[\s\S]*cachedCodexQuota\(\)/, "Background ticks must refresh Codex quota outside summary reads");
assert.match(serverJs, /CODING_QUOTA_CONFIG_PATH/, "Server must know where Coding Quota Bar stores provider config");
assert.match(serverJs, /fetchZaiQuota/, "Server must fetch the existing Z AI quota feed");
assert.match(serverJs, /GetCurrentPeriodUsage/, "Cursor quota must use the dashboard current-period usage endpoint");
assert.match(serverJs, /cli-chat-proxy\.grok\.com\/v1\/billing/, "Grok quota must use the CLI-proxy billing JSON endpoint");
assert.match(serverJs, /chatgpt\.com\/backend-api\/wham\/usage/, "Codex quota must use the ChatGPT wham usage endpoint");
assert.match(serverJs, /function buildCursorQuotaFeed/, "Cursor spend JSON must be mapped into a quota feed");
assert.match(serverJs, /function buildGrokQuotaFeed/, "Grok credits JSON must be mapped into a quota feed");
assert.match(serverJs, /function buildCodexQuotaFeed/, "Codex rate-limit JSON must be mapped into a quota feed");
assert.match(serverJs, /function peekCursorQuota/, "Summary must peek cached Cursor quota without waiting on the network");
assert.match(serverJs, /function peekGrokQuota/, "Summary must peek cached Grok quota without waiting on the network");
assert.match(serverJs, /function peekCodexQuota/, "Summary must peek cached Codex quota without waiting on the network");
assert.match(serverJs, /state\.vscdb/, "Cursor auth must be read from the local Cursor state database");
assert.match(serverJs, /auth\.json/, "Grok auth must be read from the local Grok CLI auth file");
assert.match(serverJs, /path\.join\(HOME, "\.codex"\)/, "Codex auth must be read from the local Codex CLI home");
assert.match(serverJs, /ChatGPT-Account-Id/, "Codex usage reads must send the ChatGPT account header");
assert.match(serverJs, /windowsHide:\s*true/, "SQLite token reads must not flash a console window");
assert.doesNotMatch(serverJs, /cursorAuth\/accessToken[\s\S]{0,80}logIslandEvent/, "Cursor access tokens must not be written to the island event log");
assert.match(serverJs, /quotaFeeds/, "Summary payload must expose quota feeds to the UI");
assert.match(serverJs, /function zaiQuotaItems/, "Z.ai quota feed must expose split quota buckets");
assert.match(serverJs, /function codexQuotaItems/, "Codex quota feed must expose five-hour and weekly buckets");
assert.match(serverJs, /function quotaUsageLabel/, "Z.ai quota items must expose raw used/total labels like Coding Quota Bar");
assert.match(serverJs, /usageLabel/, "Z.ai quota items should include un-compacted usage labels for the UI");
assert.match(serverJs, /remainingLabel/, "Z.ai quota items should include remaining percentage labels");
assert.match(serverJs, /levelLabel/, "Z.ai quota feed should expose the Coding Plan level");
assert.match(serverJs, /readWindowsUserEnv/, "Server should read user-level Z_AI_API_KEY when the process env is stale");
assert.match(serverJs, /HKCU\\\\Environment/, "Windows user env lookup should use HKCU Environment");
assert.match(serverJs, /enc:/, "Encrypted Coding Quota Bar keys should not be sent as raw bearer tokens");
assert.match(serverJs, /function decryptElectronV10Payload/, "Coding Quota Bar enc: keys must be decrypted locally before use");
assert.match(serverJs, /os_crypt/, "Electron safeStorage master key is in Coding Quota Bar Local State");
assert.match(serverJs, /Local State/, "Coding Quota Bar Local State must be read for DPAPI-wrapped os_crypt");
assert.match(serverJs, /CryptUnprotectData/, "Windows DPAPI must unwrap the Electron safeStorage master key");
assert.doesNotMatch(
  serverJs,
  /authorization: `Bearer \$\{String\(account\.apiKey\)\.trim\(\)\}`[\s\S]{0,80}startsWith\("enc:"\)/,
  "Encrypted enc: blobs must never be sent as Z.ai bearer tokens",
);
assert.match(serverJs, /function requestTextOnce/, "HTTP requests should be retryable after a DNS fallback");
assert.match(serverJs, /Resolve-DnsName/, "Windows Node DNS failures should fall back to the OS resolver");
assert.match(serverJs, /servername: target\.hostname/, "DNS fallback must keep the original TLS SNI host");
assert.match(serverJs, /DNS_FALLBACK_TTL_MS/, "Windows DNS fallback should be cached between quota refreshes");
assert.match(serverJs, /quota\/limit[\s\S]*30000,\s*2/, "Z.ai quota reads need enough timeout for DNS fallback");
assert.match(serverJs, /requestTextWithRetry\([\s\S]*quota\/limit/, "Z.ai quota reads should use retry logic");
assert.match(serverJs, /QUOTA_ERROR_CACHE_TTL_MS\s*=\s*30 \* 1000/, "Transient Z.ai quota errors should only be cached briefly");
assert.match(serverJs, /function quotaCacheTtl/, "Z.ai quota cache TTL should depend on success or error state");
assert.match(serverJs, /quotaCacheTtl\(quotaCache\.zai\)/, "Cached Z.ai quota errors should not reuse the full success TTL");
assert.match(serverJs, /TOKENRANK_URL = "https:\/\/scys\.com\/tokenrank\/"/, "Server should keep the public ranking URL in one audited constant");
assert.match(serverJs, /\/api\/open-leaderboard/, "Server should expose an endpoint to open the public ranking page");
assert.match(serverJs, /openExternalUrl\(TOKENRANK_URL\)/, "Leaderboard endpoint should use the system default browser opener");
assert.match(serverJs, /\/api\/open-logs/, "Server should expose an API endpoint for the log icon button");
assert.match(serverJs, /function openLogsFile/, "Server should open the local OpenToken Island event log");
assert.match(serverJs, /function liveLeaderboardMatch/, "Live leaderboard match must ignore retained stale own rows");
assert.match(serverJs, /function outsidePublicWindowError/, "Unranked accounts should explain the public top-N cutoff");
assert.match(popoverHtml, /id="rankCaption"/, "Rank badge should label 总榜 vs 未进公开榜");
assert.match(popoverHtml, /rankCaption/, "Popover must render the rank caption from the summary payload");
assert.match(popoverHtml, /classList\.toggle\('stale'/, "Unmatched rank badge should not look like a live #87");
assert.match(serverJs, /leaderboardMatched/, "Sync state must distinguish uploaded data from leaderboard matches");
assert.match(serverJs, /if \(!uploadSummary && leaderboardMatched\)[\s\S]{0,260}status: "leaderboard"/, "A matched public leaderboard must remain visible when the latest local payload has no token rows");
assert.match(serverJs, /function mergeLocalUsageSnapshot/, "Local usage must have a durable incremental accumulator");
assert.match(serverJs, /const localSnapshot = state\.localUsage\?\.date === today/, "Summary must read the persisted local snapshot");
assert.match(serverJs, /completeness: replace \|\| \(!reset && previous\?\.completeness === "full"\) \? "full" : "observed"/, "Local usage must distinguish full previews from observed incremental data");
assert.match(serverJs, /\["upload", "--since", localDateString\(\)\]/, "Daily uploads should still pass --since today");
assert.match(serverJs, /function prepareDatedCodexHome/, "Codex scans must be bounded to date folders instead of walking the full session store");
assert.match(serverJs, /function cleanupDatedCodexHome/, "Temporary Codex scan homes must be removed without deleting real session files");
assert.match(serverJs, /CODEX_HOME/, "Dated Codex scans should pin CODEX_HOME for the upload child process");
assert.match(serverJs, /function finalizeManualUploadStatus/, "Upload status must distinguish CLI timeout from SCYS acknowledgement");
assert.match(serverJs, /function uploadTransportAcked/, "SCYS transport ack must not require the CLI process to exit 0");
assert.match(serverJs, /function backgroundTick/, "Network and scan work must be coordinated outside the summary read path");
assert.match(serverJs, /function scheduleLeaderboardSync/, "Leaderboard pulls must be an explicit scheduled state, not an updatedAt guess");
assert.match(serverJs, /function onManualUploadFinished/, "CLI upload completion must schedule a board pull for both usage ack and no-new-rows");
assert.match(serverJs, /reason: "no-new-rows"/, "A completed upload with no new rows must still sync the public board");
assert.match(serverJs, /function applyLeaderboardSyncOutcome/, "Usage ack must retry quickly instead of waiting two minutes");
assert.doesNotMatch(serverJs, /await flushPendingLocalUsage/, "CLI completed must not forge a usage-v1 POST");
assert.doesNotMatch(serverJs, /hasTokenUsage && accountStillActive[\s\S]{0,80}force: true/, "A successful usage ack must not immediately force a public leaderboard pull");
const summaryRoute = serverJs.match(/if \(url\.pathname === "\/api\/summary"\)[\s\S]*?\n  \}/)?.[0] || "";
assert.doesNotMatch(summaryRoute, /await refreshLeaderboard|await serviceStatus|await refreshUsage/, "Summary must not wait for network or CLI work");
assert.doesNotMatch(summaryRoute, /backgroundTick|refreshLeaderboard|serviceStatus|refreshUsage/, "Summary GET must remain a side-effect-free local projection");
assert.match(serverJs, /url\.pathname === "\/api\/refresh"[\s\S]*req\.method !== "POST"[\s\S]*void backgroundTick\(\{ force: true \}\)/, "Explicit refresh must use a locally protected POST route");
assert.match(serverJs, /排行榜仅返回前/, "Sync detail should explain when the current account is not in the returned leaderboard page");
assert.match(serverJs, /function requestTextWithRetry/, "Read-only quota and leaderboard requests should retain bounded retry support");
assert.match(serverJs, /ENOTFOUND|EAI_AGAIN|ECONNRESET|ETIMEDOUT/, "Retry logic should cover common DNS and socket failures");
assert.doesNotMatch(serverJs, /requestTextWithRetry\("POST", upstreamUrl/, "SCYS POST must not retry without an upstream idempotency contract");
assert.match(serverJs, /requestText\("POST", upstreamUrl/, "SCYS POST should make one transport attempt and report its real outcome");
assert.match(serverJs, /function sanitizeUploadPayload/, "Every outbound payload must cross a versioned field allowlist");
assert.match(serverJs, /function validateScysUpstreamUrl/, "Upload destination must be pinned to the SCYS HTTPS endpoint");
assert.match(serverJs, /url\.origin === DEFAULT_UPSTREAM_ORIGIN/, "Upload pinning must reject alternate SCYS ports");
assert.match(serverJs, /MAX_UPLOAD_BODY_BYTES/, "Upload proxy must cap request body size");
assert.doesNotMatch(serverJs, /"access-control-allow-origin": "\*"/, "Local write APIs must not expose wildcard CORS");
assert.match(serverJs, /cross-origin write blocked/, "Cross-origin browser writes must be rejected");
assert.match(serverJs, /sec-fetch-site[\s\S]*cross-site/, "Cross-site writes must also be blocked when browsers omit Origin");
assert.doesNotMatch(serverJs, /sensitiveCheck: false/, "Opaque protocol tokens must not bypass every sensitive-content check");
assert.match(serverJs, /function safeOpaqueToken/, "Nonce and signature fields must use a bounded token alphabet");
assert.doesNotMatch(serverJs, /uploadRecord\.payload\s*=|payload,\s*summary/, "Raw upload payloads must not be persisted");
assert.doesNotMatch(serverJs, /upstream:\s*\{[\s\S]{0,180}body:/, "Raw upstream response bodies must not be persisted");
assert.match(serverJs, /function isAnyLocalWebhook/, "Proxy setup must detect localhost webhooks even when they were created by a different temporary port");
assert.match(serverJs, /isAnyLocalWebhook\(current\)[\s\S]*state\.upstreamUrl = upstreamFromLocal\(current\)/, "Proxy setup must never persist a localhost webhook as the real upstream URL");
assert.match(serverJs, /state\.upstreamUrl && isAnyLocalWebhook\(state\.upstreamUrl\)[\s\S]*state\.upstreamUrl = upstreamFromLocal\(state\.upstreamUrl\)/, "Proxy setup should repair previously poisoned localhost upstream URLs");
assert.match(serverJs, /5小时额度/, "Server should label the five-hour quota bucket");
assert.match(serverJs, /MCP额度/, "Server should label the Z.ai MCP quota bucket");
assert.match(serverJs, /周额度/, "Server should label the weekly quota bucket");
assert.match(serverJs, /Ready|准备|就绪|OpenToken/, "Service detection should treat a ready Windows scheduled task as healthy");
assert.match(serverJs, /function normalizeToolName/, "Tool names should be normalized before ranking");
assert.match(serverJs, /normalizedByTool/, "Upload summaries should preserve normalized usage per tool");
assert.match(serverJs, /function isSameLocalDate/, "Summary must compare persisted timestamps against the current local day");
assert.match(serverJs, /const date = preferredDate \|\| dates\[dates\.length - 1\] \|\| ""/, "An explicit daily summary date must not fall back to the previous day");
assert.doesNotMatch(serverJs, /openTokenPreviewSnapshot\(uploadSummary\?\.date \|\| localDateString\(\)\)/, "Daily summary must not keep previewing yesterday because the last upload summary is stale");
assert.match(serverJs, /const today = localDateString\(\)/, "Summary should anchor all local preview and stale-cache checks to today's date");
assert.match(serverJs, /currentUploadSummary\(today\)/, "Summary should ignore uploads from another day or SCYS account");
assert.match(serverJs, /currentLeaderboardSnapshot\(today\)/, "Summary should ignore leaderboard matches from another day or SCYS account");
assert.match(serverJs, /LEADERBOARD_AUTO_REFRESH_INTERVAL_MS/, "Normal panel refreshes should retry stale leaderboard matches without hammering SCYS");
assert.doesNotMatch(serverJs, /function leaderboardBehindUsage|score < usageTotal/, "Raw local Token and SCYS score must never be compared as the same metric");
assert.match(serverJs, /function refreshLeaderboardIfStale/, "Summary endpoint should automatically retry public leaderboard refresh after eventual-consistency lag");
assert.match(serverJs, /url\.searchParams\.set\("_ts"/, "Leaderboard refresh should bypass stale intermediary cache");
assert.match(serverJs, /"cache-control": "no-cache"/, "Leaderboard refresh should explicitly request uncached data");
assert.match(serverJs, /status: "leaderboard-refreshing"/, "Sync status should say the public leaderboard is still refreshing instead of claiming synced");
assert.match(serverJs, /function leaderboardProjection/, "SCYS score, rank, tools and city must be projected as their own domain");
assert.match(serverJs, /function leaderboardTools/, "Leaderboard-only Hermes and OpenClaw need an independent tool list");
assert.match(serverJs, /function leaderboardCity/, "City ranking must have an explicit unavailable state instead of being guessed");
assert.match(serverJs, /function accountKeyForUpstreamUrl/, "SCYS state should be partitioned by a one-way webhook account fingerprint");
assert.match(serverJs, /function isolateAccountState/, "Changing the SCYS webhook account must clear its prior identity, upload ack, and leaderboard projection");
assert.match(serverJs, /function selectOwnEntry/, "Leaderboard identity selection should have one explicit priority contract");
assert.doesNotMatch(serverJs, /sameToolScores|entry\.score[\s\S]{0,160}normalizedByTool/, "Public leaderboard metrics must never be used to guess an identity");
assert.match(serverJs, /url\.pathname === "\/api\/leaderboard-bind"/, "A new computer must have an explicit first-bind API instead of depending on top-N metric guessing");
assert.match(popoverHtml, /id="identityBind"/, "The GUI must expose first-time leaderboard identity binding");
assert.match(popoverHtml, /boardSyncCaption/, "GUI must distinguish upload success from leaderboard sync");
assert.doesNotMatch(popoverHtml, /更换账号|更换榜单账号/, "A matched personal board must not offer switching to another public account");
assert.match(popoverHtml, /if \(leaderboard\.matched\) identityPanelOpen = false/, "First-bind UI must close after the personal row is matched");
assert.match(popoverHtml, /manage\.hidden = true/, "Do not show an account-switch control once identity is a personal rank view");
assert.match(popoverHtml, /只保存所选公开榜单 ID/, "The identity UI should state its local-only privacy boundary");
assert.match(popoverHtml, /fetch\(API \+ '\/leaderboard-candidates', \{ method: 'POST' \}\)/, "Refreshing candidate data must use the protected POST route");
assert.match(serverJs, /scysAccountGeneration/, "In-flight leaderboard work must be guarded by an account and identity generation");
assert.match(serverJs, /if \(leaderboardAutoRefresh\.promise === tracked\)/, "An old leaderboard promise must not clear a newer account's single-flight request");
assert.match(serverJs, /cityDirectory:[\s\S]*members:/, "SCYS cities.count must be exposed only as participant count");
assert.match(serverJs, /leaderboardTotalLabel: leaderboard.scoreLabel \|\| "--"/, "Hero board score may come from a city row when the public window misses");
// ===== SCYS tokenrank profile 跨设备模型构成（12-04） =====
assert.match(serverJs, /SCYS_PROFILE_ENDPOINT = "https:\/\/scys\.com\/tokenrank\/api\/subapp\/profile"/, "Cross-device model stats must be pinned to the public zero-auth profile endpoint");
assert.match(serverJs, /PROFILE_MODELS_TTL_MS = 5 \* 60 \* 1000/, "Profile model refreshes must respect a five-minute TTL");
assert.match(serverJs, /function canonicalModelName/, "Model names must strip OpenCodex wrapper and provider slash prefixes before grouping");
assert.match(serverJs, /\^ocx-\[a-z0-9-\]\+--\/i/, "OpenCodex wrapper prefix must be stripped (ocx-<alias>--<real>)");
assert.match(serverJs, /function normalizeScysProfileModels/, "Profile byModel rows must be grouped by canonical model and sorted by total");
assert.match(serverJs, /function updateProfileModelBaseline/, "Daily per-model baselines must be deterministic for today-delta math");
assert.match(serverJs, /function refreshScysProfileModels/, "Profile fetching must be a single-flight guarded background refresh");
assert.match(serverJs, /scysRequestIsCurrent\(accountKey, generation\)/, "In-flight profile writes must be guarded by account and generation");
assert.match(serverJs, /function profileModelsView/, "Summary must project cached profile models through a pure read-only view");
assert.match(serverJs, /profileModelsCache = \{ at: 0, userId: "", promise: null \}/, "Profile cache must reset on account switch and setState");
assert.match(serverJs, /jobs\.push\(refreshScysProfileModels\(\)/, "Background ticks must refresh profile models outside summary reads");
assert.match(serverJs, /primaryModel: String\(entry\.primaryModel \|\| ""\)\.trim\(\)\.slice\(0, 160\)/, "Leaderboard entries must keep each row's primary model");
assert.match(serverJs, /primaryModel: String\(board\?\.own\?\.primaryModel \|\| ""\)/, "Leaderboard projection must surface the own-row primary model");
assert.match(serverJs, /if \(!plainObject\(next\.profileModels\)\) next\.profileModels = null;/, "State migration must default profileModels to null on bad types");
assert.match(serverJs, /if \(!plainObject\(next\.profileModelBaseline\)\) next\.profileModelBaseline = null;/, "State migration must default profileModelBaseline to null on bad types");
assert.doesNotMatch(serverJs.match(/async function buildSummary[\s\S]*?\n\}/)?.[0] || "", /refreshScysProfileModels/, "Summary must only project cached profile data and never fetch on the read path");
assert.match(serverJs, /fromRollover: true/, "Rollover baselines must record their origin for auditability");
assert.match(popoverHtml, /全设备模型构成/, "Panel must present the section as all-device model composition");
assert.match(popoverHtml, /function renderModelRows/, "Panel must render profile model rows with a dedicated renderer");
assert.match(popoverHtml, /renderModelRows\(leaderboard\.tools \|\| data\.leaderboardTools, profileModels/, "Profile rows must win over legacy leaderboard tool rows");
assert.match(popoverHtml, /const profileModels = data\.profileModels \|\| null/, "render(data) must bind profileModels from data payload");
assert.match(popoverHtml, /data-model-mode="today"/, "All-device model panel must offer today-active vs all-time top switching");
assert.match(popoverHtml, /绑定榜单账号后展示全部电脑的模型消耗/, "Unbound accounts must see an actionable empty state");
assert.match(indexHtml, /SCYS 全设备模型构成/, "Browser dashboard must label the all-device model section");
assert.match(indexHtml, /function renderModelTools/, "Browser dashboard must render profile model rows");
assert.match(indexHtml, /renderModelTools\(data\.leaderboard\.tools \|\| data\.leaderboardTools, data\.profileModels\)/, "Browser dashboard must pass the profile payload to the model renderer");
  assert.doesNotMatch(serverJs.match(/async function buildSummary[\s\S]*?\n\}/)?.[0] || "", /mergeKnownToolUsage/, "Summary must never merge leaderboard score into local actual Token");
  assert.match(serverJs, /usageScope: "local"/, "Actual Token scope must stay local even when a leaderboard row exists");
  assert.match(popoverHtml, /id="totalCaption"/, "Popover should identify the scope of the visible Token total");
  assert.match(serverJs, /openTokenClaudeCodeUsage[\s\S]*"preview",\s*"--tool",\s*"claude-code"/, "Claude Code usage should be backfilled via a single-tool preview scan that avoids the full-scan timeout");
  assert.match(serverJs, /jobs\.push\(refreshClaudeCodeInBackground\(today\)/, "The background coordinator must refresh Claude Code independently of the leaderboard");
  assert.match(serverJs, /claudeCodeRefresh\.promise[\s\S]*return claudeCodeRefresh\.promise/, "Concurrent panel polls should share one Claude Code scan");
  assert.match(serverJs, /function retainLastGoodClaudeUsage/, "Transient Claude Code scan failures should retain the latest successful daily value");
  assert.match(serverJs, /function uploadableClaudeRows[\s\S]*status !== "ok"[\s\S]*return \[\]/, "Stale Claude GUI rows must never replace a newer upload payload");
  assert.match(serverJs, /claudeCodeStatus:/, "Summary diagnostics should expose whether Claude Code data is fresh, stale, or still loading");
  assert.match(serverJs, /const claudeByTool = claudeCodeCache\.date === today \? claudeCodeCache : null;[\s\S]*localByTool\["claude-code"\] = Math\.max/, "Claude Code usage should update only the local usage projection");
  assert.match(serverJs, /function augmentClaudeCodeRows/, "Upload proxy must expose a helper that augments missing claude-code rows before forwarding to SCYS");
  assert.match(serverJs, /const ccRows = augmentClaudeCodeRows\(summary\.date\)/, "Upload proxy may use only a completed Claude cache and must not block on a scan");
  assert.match(serverJs, /String\(r\.date \|\| ""\) === String\(summary\.date\)/, "Upload proxy must replace only same-day Claude rows and preserve other dated records");
assert.match(serverJs, /function scysLocalByTool/, "Local hero total must project SCYS per-tool scores without importing other computers");
assert.match(serverJs, /生财口径（本机）/, "Matched boards should label the hero as the SCYS local metric");
assert.match(serverJs, /const actualTotal = Number\(actualUsage\.total \|\| 0\)/, "The main visible total must equal the sum of deduplicated visible tool rows");
assert.match(serverJs, /function retainLeaderboardSnapshot/, "A transient leaderboard miss should retain the latest same-day multi-device tool snapshot");
assert.match(serverJs, /actualTotalLabel/, "Summary payload should expose raw actual usage for the main UI");
assert.match(serverJs, /overallUsage,/, "Summary payload should expose a standalone local usage domain");
assert.match(serverJs, /leaderboardTotalLabel/, "Summary payload should keep the raw leaderboard score as secondary metadata");
assert.match(serverJs, /label: "实际 Token（本机）"/, "Rank facts should keep local usage after the hero shows board score");
assert.match(serverJs, /label: distanceLabel/, "Rank facts should show the distance to an adjacent rank instead of duplicating the hero rank");
assert.match(serverJs, /key: "city-rank"/, "Rank facts should expose the SCYS city rank when available");
assert.match(serverJs, /function resolveLeaderboardCity/, "City rank may be discovered by locating the bound userId in a public city board");
assert.doesNotMatch(serverJs, /label: "上报接收"[\s\S]*`\$\{accepted\} 条`/, "Panel facts must not show accepted row counts as a visible usage metric");
assert.match(serverJs, /function toolsFromUsageMaps/, "Tool usage rows should distinguish normalized usage from raw leaderboard score");
assert.match(serverJs, /rawValueLabel/, "Tool usage rows should expose the raw leaderboard score separately");
assert.match(serverJs, /normalizedValue/, "Tool usage rows should expose normalized effective usage separately");
assert.doesNotMatch(serverJs, /const value = normalizedValue > 0 \? normalizedValue : rawValue/, "Tool rows must not use normalized input+output as the primary visible usage");
assert.match(serverJs, /const value = rawValue > 0 \? rawValue : normalizedValue/, "Tool rows should use raw actual usage as the primary visible value");
assert.match(serverJs, /function actualUsageSummary/, "Summary should build one audited actual-usage total across live sources");
assert.match(serverJs, /const hasTokenUsage = Boolean\(summary\.date\) && \(Array\.isArray\(payload\.rows\) \|\| hasV2Hours\)/, "Activity payloads must not overwrite the last daily usage snapshot while valid zero-usage days remain representable");
assert.match(serverJs, /if \(hasTokenUsage\) \{[\s\S]{0,260}state\.lastUpload =/, "Only payloads with token rows may replace the last daily usage snapshot");
assert.doesNotMatch(serverJs, /usageToolEntry\(\s*"glm"[\s\S]*Coding Quota Bar 24h/, "Coding Quota Bar GLM provider trends must not be included in the actual usage total");
assert.match(serverJs, /const codexValue = Number\(rawByTool\.codex \|\| 0\)/, "Codex actual usage should use raw OpenToken tokens including cache reads");
assert.match(serverJs, /const claudeValue = Number\(rawByTool\["claude-code"\] \|\| 0\)[\s\S]*if \(claudeValue > 0\)/, "Claude Code OpenToken rows should remain in the actual usage total");
assert.doesNotMatch(serverJs, /const actualByTool = normalizedByTool/, "Actual totals must not collapse to normalized OpenToken rows only");
assert.doesNotMatch(serverJs, /summarizeRows\(rowsFromPayload\(state\.lastUpload\?\.payload\)/, "Summary must not depend on a persisted raw upload payload");
assert.match(serverJs, /function zaiUsagePeriod/, "Server should build GLM usage periods from Coding Quota Bar model-usage data");
assert.match(serverJs, /history1d[\s\S]*history7d[\s\S]*history30d/, "Server should expose GLM daily, seven-day, and thirty-day trend data");
assert.match(serverJs, /history24h/, "Server should expose a recent-24-hour GLM trend for the default panel view");
assert.match(serverJs, /zaiUsagePeriod\("24h",\s*"24小时"[\s\S]*24/, "Recent-24-hour GLM trend should keep hourly buckets instead of compacting to three coarse blocks");
assert.match(serverJs, /const periods = \[history24h, history7d, history30d\]/, "Server should order trend periods for compact 24h-first switching");
assert.match(serverJs, /recentDailyUsageHistory\(resp30d, 7\)/, "Seven-day usage should be derived from the validated 30-day detail response");
assert.match(serverJs, /function zaiUsageResponseState/, "Z.ai trend responses should validate both payload code and array shape");
assert.match(serverJs, /function retainLastGoodZaiQuota/, "Transient Z.ai failures should retain the most recent successful trend data");
assert.match(serverJs, /ZAI_STALE_MAX_AGE_MS = 12 \* 60 \* 60 \* 1000/, "Stale GLM trends must have a hard maximum age");
assert.match(serverJs, /function buildZaiQuotaFeed/, "GLM trend projection must remain available when only the quota endpoint fails");
assert.match(popoverHtml, /period\.capturedAt[\s\S]*period\.status === 'expired'/, "Trend timestamps must describe the selected period rather than the latest failed attempt");
assert.match(serverJs, /const activeRefresh = quotaRefreshPromises\.get\(fingerprint\)[\s\S]*if \(activeRefresh\) return activeRefresh/, "Concurrent panel polls should share one Z.ai refresh request");
assert.match(serverJs, /function zaiAccountFingerprint[\s\S]*zaiLastGoodByAccount\.get\(fingerprint\)/, "Last-known-good trends must be isolated when the Z.ai account changes");
assert.match(serverJs, /model-usage\?startTime/, "GLM trends should use the same model-usage endpoint as Coding Quota Bar");
assert.match(serverJs, /usageTrends/, "Summary payload should include chart-ready usage trends");
assert.match(serverJs, /function buildQuotaAudit/, "Summary payload should explain which agents have reliable quota sources");
assert.match(serverJs, /function buildRankFacts/, "Summary payload should expose real leaderboard facts for the panel");
assert.doesNotMatch(serverJs, /function buildGame|Builder Lv|rewardLabel|High Output|Codex Main|xpMax|quests: game|badges: game/, "Summary must not expose synthetic game data");
assert.match(serverJs, /glm[\s\S]*GLM \/ Z\.ai/, "GLM/Z.ai usage should have an explicit label");
assert.match(serverJs, /codexQuotaFromTools/, "Quota feeds should expose a Codex quota card");
assert.doesNotMatch(serverJs, /function gptQuotaFromTools/, "Quota feeds should not use the old GPT/OpenAI card");
assert.match(serverJs, /toFixed\(2\)}亿/, "Large token counts should render with the 亿 unit");
assert.match(serverJs, /toFixed\(1\)}万/, "Mid-size token counts should render with the 万 unit");
assert.doesNotMatch(serverJs, /\uFFFD|浜縛|涓嘸|鎺掑悕|鐜嬪骇|浠诲姟/, "Server user-facing strings must not contain mojibake");

console.log("windows scaffold contract ok");
