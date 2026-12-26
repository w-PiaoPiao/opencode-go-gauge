/* GoGauge - 4 页 (首页/用量统计/设置/关于) + 双主题 + 中英国际化 */
"use strict";
const $ = (id) => document.getElementById(id);
/* 平台/图标风格根类尽早写入: 顶栏与登录页的品牌 Logo 由 CSS 按
   (平台 os-mac/os-win × 图标风格 data-icon) 从 4 个候选里择一显示.
   本脚本位于 </body> 前且在首帧绘制前执行, 因此不会先闪出错误平台的字母.
   设置值来自 localStorage 镜像 (服务端真值在 /api/settings 返回后覆盖). */
(function bootBrandClasses() {
  const mac = isMac();
  const root = document.documentElement;
  root.classList.toggle("os-mac", mac);
  root.classList.toggle("os-win", !mac);
  let style = "blue";
  try {
    style = localStorage.getItem("gousage-icon-style") === "terracotta" ? "terracotta" : "blue";
  } catch (e) { /* localStorage 不可用时用默认 blue */ }
  root.dataset.icon = style;
})();
/* ================= 国际化 ================= */
const I18N = {
  zh: {
    syncing: "同步中", themeDark: "暗色", themeLight: "亮色", refresh: "刷新",
    homeTitle: "用量统计总览", today: "今天", d7: "近7天", d30: "近30天", month: "本周期", all: "全部",
    overviewTitle: "用量概览", followRange: "数据跟随时间范围",
    todayTrend: "今日趋势", hours24: "24 小时",
    ttPlain: "不含缓存", ttTotal: "含缓存",
    statsTitle: "用量统计", tokenBreakdown: "Token 构成",
    modelUsage: "模型用量", input: "输入", output: "输出", cost: "成本",
    mtTitle: "模型用量趋势",
    usageTrend: "用量趋势", usageRecords: "使用记录", allModels: "全部模型",
    recordsPage: "使用记录",
    sessionUsage: "会话用量", colSession: "会话", colKey: "Key 名称", colLastUsed: "最后使用", colRequests: "请求/Token", unassigned: "未归属",
    accountOverview: "账户总览", costTrend7d: "7 日费用趋势对比",
    todayTotalReq: "今日总请求", todayTotalTokens: "今日总 TOKEN", todayTotalCost: "今日总费用", todayTotalInput: "今日总输入",
    activeAccount: "当前活跃", quotaNotReady: "配额获取中…",
    overviewPanel: "账户总览面板", overviewPanelDesc: "侧边栏显示多账户总览入口，聚合展示各账户配额与用量",
    setUpdate: "软件更新", currentVersion: "当前版本", checkUpdate: "检查更新", checkUpdateDesc: "检查 GitHub 上是否有新版本", checkUpdateBtn: "检查更新",
    checkingUpdate: "检查中…", updateFound: "发现新版本", updateNone: "已是最新版本", updateFailed: "检查更新失败", goDownload: "前往下载",
    autostart: "开机自启", autostartDesc: "登录系统时自动启动并驻留菜单栏",
    downloading: "下载中…", updateReady: "新版本已下载到「下载」文件夹", downloadFailed: "下载失败", openReleasePage: "打开发布页", autostartFail: "开机自启设置失败",
    colTime: "时间", colModel: "模型", colInput: "输入", colOutput: "输出",
    colReasoning: "推理", colCacheRead: "缓存读", colCost: "费用",     prev: "上一页", next: "下一页",
    settingsTitle: "设置",  accountCard: "用量账户",      setLoginMethod: "登录方式",
    loginMethodDesc: "内置浏览器 (WebView2) 打开 opencode.ai 控制台登录页，自动回填",
    relogin: "重新登录",   logout: "退出登录",
    setAutoSync: "自动同步", autoSync: "自动增量同步", autoSyncDesc: "按间隔拉取最新用量记录",
    syncInterval: "同步间隔", syncIntervalDesc: "多久自动同步一次",
    min1: "1 分钟", min5: "5 分钟", min15: "15 分钟", min30: "30 分钟",
    syncRange: "同步范围", syncRangeDesc: "只决定取数与全量同步的回溯深度，不删除本地已有数据；\"所有\"= 拉取全部（1000 页保险）",
    d30short: "30天", d60: "60天", d90: "90天", d180: "180天",
    fullSync: "立即全量同步", fullSyncDesc: "重新拉取历史记录，补全数据", startFullSync: "开始全量同步",
    pruneNow: "按同步范围清理",
    setAppearance: "外观", theme: "主题", themeDesc: "亮色 / 深色，顶栏按钮快捷切换",
    chartAnim: "图表动画", chartAnimDesc: "数据刷新时的过渡动画；低配设备建议关闭以减少卡顿",
    light: "浅色", dark: "深色", currency: "默认货币", currencyDesc: "费用主显示货币（实时汇率）",
    language: "语言 / Language", languageDesc: "界面显示语言",
    setData: "数据", dataDir: "数据目录", syncInfo: "同步记录",
    aboutTitle: "关于", aboutIntro: "简介",
    introText: "是一款本地优先的 OpenCode Go 用量面板：配额窗口、Token 构成、模型排行与使用记录整理在同一处，打开即见。所有数据仅保存在本地，登录凭证只用于同步官方接口。",
    aboutFeatures: "功能", feat1: "配额窗口实时监控（滚动 5 小时 / 每周 / 每月）",
    feat2: "今日用量与 24 小时趋势", feat3: "各模型 Token 消耗排行与用量趋势",
    feat4: "详细使用记录分页浏览（10 条/页）", feat5: "自动同步数据，无需手动刷新",
     aboutLinks: "链接", aboutThanks: "致谢", thanksText: "数据提供",
     thanksSub: "感谢 yphyphyph 开源原始项目。",
    pageFoot: "{version} · GoGauge · 数据仅保存在本地 · 数据提供 OpenCode",
        welcomeDesc: "本地优先的 OpenCode Go 用量仪表盘 — 配额窗口、Token 构成、模型排行、使用记录，打开即见。",
    welcomeFeat1: "配额实时监控（5 小时 / 每周 / 每月）",
    welcomeFeat2: "Token 全维度统计与 24 小时趋势",
    welcomeFeat3: "数据仅保存在本机，安全私密",
    loginBtn: "立即登录",
    loginNote: "点击后将打开 opencode.ai 控制台登录页完成登录。",
    quitApp: "退出应用",
    rolling: "滚动用量", weekly: "每周用量", monthly: "每月用量",
    remaining: "剩余", used: "已用", resetsIn: "重置于",
    windowIdle: "窗口未开始", resetUnknown: "重置时间未知",
    fcExhaust: "预计耗尽于 %1", fcNeverFull: "预计不会打满（%1%）",
    hitRate: "缓存命中率", hitAmount: "缓存命中量", totalTokens: "总 TOKEN 消耗",
    totalRequests: "总请求", totalCost: "总费用", sessions: "会话数",
    hit: "命中", miss: "未命中", pctOfInput: "占输入", inclCache: "含缓存命中",
    currentRange: "当前范围", avgPer: "均", perReq: "/次", dedup: "去重 sessionID",
    noData: "暂无记录", loadFailed: "加载失败", totalN: "共", items: "条",
    pageOf: "第", ofPages: "页",
    loggedIn: "已登录", notLoggedIn: "未登录",      lastSync: "上次同步", records: "条记录", updatedAt: "更新于",
    justNow: "刚刚", minAgo: "分钟前", hrAgo: "小时前", dayAgo: "天前", never: "从未同步",
       soon: "即将重置",
    dUnit: "天", hUnit: "小时", mUnit: "分钟",
    confirm: "确认", cancel: "取消", ok: "确定",
    fullSyncConfirm: "将重新拉取历史记录（按同步范围），确定开始？", startSync: "开始同步",
    pruneConfirm: "将删除本地 %1 天前（早于 %2）的 %3 条用量记录、%4 条聚合图表，删除后不可恢复，确定继续？",
    pruneNone: "同步范围为「所有」，本地数据不受限制，无需清理",
    pruneEmpty: "同步范围内没有需要清理的记录",
    pruneDone: "已清理 %1 条用量记录、%2 条聚合图表", pruneFailed: "清理失败，请重试",
              quotaFail: "配额获取失败", retryTip: "点击右上角刷新重试",
    syncIntervalSet: "同步间隔已设为", syncRangeUpdated: "同步范围已更新（只影响取数，不删本地数据）",
    trendHint: "30 天",     setUsers: "用户管理", addUser: "添加 OpenCode 账号", addGoatUser: "添加 GOAT 账号",     provOpencode: "OpenCode", provGoat: "Command Code GOAT", provTagOpencode: "GO", provTagGoat: "GOAT",
    goatLoginNote: "打开 Command Code 登录页，完成后自动回填会话",
    goatLoginWin: "打开内置登录窗口",
    goatLoginOr: "或",
    goatCookiePh: "粘贴完整 Cookie（含 __Secure-commandcode_prod_.session_token=…），可从已登录浏览器 DevTools 复制",
    goatLoginPaste: "用粘贴的 Cookie 登录",
    goatCookieEmpty: "请先粘贴 Cookie",
    loginDialogTitleOpencode: "添加 OpenCode Go 账号",
    loginExternalBtn: "在系统浏览器中打开登录页",
    loginExternalTip: "内置窗口白屏时：在系统浏览器完成登录 → DevTools 复制 Cookie → 粘贴到下方",
    ccSyncCounts: "全周期 {m} 请求 / 明细 {n} 条",
    timeout: "请求超时",
    syncingQuota: "同步配额",
    loginGoatBtn: "登录 Command Code GOAT",
    userSwitchTip: "切换用户", userCountTip: "已登录用户数",
    switchTo: "切换", currentUserBadge: "当前", renameBtn: "重命名", deleteUser: "删除",
    renameTitle: "重命名用户", save: "保存", deleteUserTitle: "删除用户",
    deleteUserConfirm: "确定删除用户「{name}」？其本地用量数据与同步记录将一并清除，且无法恢复。",
    userDeleted: "用户已删除", userRenamed: "已重命名", switchedAccount: "已切换账号",
    noUsers: "暂无账号，点击右上角「添加用户」登录",
     loggedOut: "已退出登录",
    logoutUserConfirm: "将退出「{name}」并清除其本地用量数据与同步记录，确定？",
        heatmapTitle: "日历热力图", heatmapNoData: "本地暂无历史数据", fewer: "少", more: "多",
    heatmapZero: "无用量",
    hmNote: "档位按有量日的分位划分（中位 / 上四分位 / P90），峰值日另加描边",
    hmPeak: "峰值", hmCurStreak: "当前连续", hmMaxStreak: "最长连续", hmDay: "天", hmDayOne: "天",
    trendHintGap: "30 天（{n} 天前无数据）",
    exportCsv: "导出 CSV", exportCsvDesc: "用量明细导出为表格文件（时间/模型/Token/费用）",
    peakSplit: "区分 DeepSeek 峰谷", peakSplitDesc: "统计页把 deepseek flash 拆成「峰」「谷」两条；只改统计口径，不动同步数据",
    peakSplitOn: "已按峰谷拆分（统计页）", peakSplitOff: "已恢复为整模型统计",
    exportBackup: "导出 JSON 备份", exportBackupDesc: "账号（不含凭证）与全部用量记录打包 (.json.gz)，与移动端互通",
    importBackup: "导入备份", importBackupDesc: "从 JSON 备份合并数据；凭证不可迁移，恢复后需重新登录",
    exportDone: "已导出", exportFailed: "导出失败", importDone: "导入完成，新增 %1 条记录",
    needDesktopApp: "需要在桌面客户端中使用",
    /* v2.2.3 审查修复新增: 侧边栏/窗口按钮 title、记录表「缓存写」列、
       同步状态文案、设置保存失败提示 (P3-14/P3-15/P3-16) */
    navHome: "首页", navStats: "用量统计", navRecords: "使用记录", navOverview: "账户总览", navSettings: "设置", navAbout: "关于",
    themeTip: "切换主题", winMinimize: "最小化", winClose: "关闭",
    colCacheWrite: "缓存写", cacheWriteDesc: "新写入缓存",
    syncOk: "同步成功", syncError: "同步失败", syncPartial: "部分成功",
    saveFailed: "保存失败，请重试", syncFailed: "同步失败",
    loginExpired: "登录已过期",
    loginExpiredDesc: "登录凭据已失效，配额与用量同步都已暂停；重新登录后自动恢复。",
    iconStyle: "图标风格", iconStyleDesc: "Dock / 任务栏图标与应用内 Logo 风格；安装包内图标在构建时固定",
    iconBlue: "蓝色", iconTerracotta: "陶土橙", iconStyleSet: "图标风格已切换",
    loginExpiredBadge: "登录已过期",
    reloginLater: "稍后",
    retry: "重试",
    dismiss: "忽略",   },
  en: {
    syncing: "Syncing", themeDark: "Dark", themeLight: "Light", refresh: "Refresh",
    homeTitle: "Usage Overview", today: "Today", d7: "7 Days", d30: "30 Days", month: "This Cycle", all: "All",
    overviewTitle: "Usage Overview", followRange: "Follows selected range",
    todayTrend: "Today's Trend", hours24: "24 Hours",
    ttPlain: "Excl. cache", ttTotal: "Incl. cache",
    statsTitle: "Usage Stats", tokenBreakdown: "Token Breakdown",
    modelUsage: "Model Usage", input: "Input", output: "Output", cost: "Cost",
    mtTitle: "Model Usage Trend",
    usageTrend: "Usage Trend", usageRecords: "Usage Records", allModels: "All Models",
    recordsPage: "Records",
    sessionUsage: "Session Usage", colSession: "Session", colKey: "Key Name", colLastUsed: "Last Used", colRequests: "Requests/Token", unassigned: "Unassigned",
    accountOverview: "Accounts Overview", costTrend7d: "7-Day Cost Trend",
    todayTotalReq: "Today Requests", todayTotalTokens: "Today Tokens", todayTotalCost: "Today Cost", todayTotalInput: "Today Input",
    activeAccount: "Active", quotaNotReady: "Fetching quota…",
    overviewPanel: "Accounts Panel", overviewPanelDesc: "Show multi-account overview entry in sidebar",
    setUpdate: "Software Update", currentVersion: "Current Version", checkUpdate: "Check Updates", checkUpdateDesc: "Check GitHub for new versions", checkUpdateBtn: "Check Updates",
    checkingUpdate: "Checking…", updateFound: "New Version Available", updateNone: "You're up to date", updateFailed: "Check failed", goDownload: "Go to Download",
    autostart: "Launch at Login", autostartDesc: "Start automatically and stay in the menu bar when you log in",
    downloading: "Downloading…", updateReady: "New version saved to Downloads", downloadFailed: "Download failed", openReleasePage: "Open Releases Page", autostartFail: "Failed to update launch-at-login",
    colTime: "Time", colModel: "Model", colInput: "Input", colOutput: "Output",
    colReasoning: "Reasoning", colCacheRead: "Cache Read", colCost: "Cost",     prev: "Prev", next: "Next",
    settingsTitle: "Settings",  accountCard: "Usage Accounts",      setLoginMethod: "Login Method",
    loginMethodDesc: "Built-in browser (WebView2) opens the opencode.ai console sign-in page and auto-captures",
    relogin: "Re-login",   logout: "Logout",
    setAutoSync: "Auto Sync", autoSync: "Auto incremental sync", autoSyncDesc: "Fetch latest usage records at interval",
    syncInterval: "Sync Interval", syncIntervalDesc: "How often to auto sync",
    min1: "1 min", min5: "5 min", min15: "15 min", min30: "30 min",
    syncRange: "Sync Range", syncRangeDesc: "Controls fetch depth (and full-sync lookback) only — never deletes local data; \"All\" = fetch everything (1000-page safety cap)",
    d30short: "30d", d60: "60d", d90: "90d", d180: "180d",
    fullSync: "Full Sync Now", fullSyncDesc: "Re-fetch history records to fill gaps", startFullSync: "Start Full Sync",
    pruneNow: "Purge by Range",
    setAppearance: "Appearance", theme: "Theme", themeDesc: "Light / Dark, quick toggle in top bar",
    chartAnim: "Chart Animation", chartAnimDesc: "Transition animation on data refresh; disable on low-end devices",
    light: "Light", dark: "Dark", currency: "Currency", currencyDesc: "Primary currency for costs (live FX rate)",
    language: "Language", languageDesc: "Interface language",
    setData: "Data", dataDir: "Data Directory", syncInfo: "Sync History",
    aboutTitle: "About", aboutIntro: "Intro",
    introText: "is a local-first OpenCode Go usage dashboard: quota windows, token breakdown, model ranking and usage records in one place. All data stays on your machine; credentials are only used to sync official APIs.",
    aboutFeatures: "Features", feat1: "Quota window monitoring (5h rolling / weekly / monthly)",
    feat2: "Today's usage with 24-hour trend", feat3: "Per-model token ranking and usage trend",
    feat4: "Paginated usage records (10 per page)", feat5: "Auto sync — no manual refresh needed",
     aboutLinks: "Links", aboutThanks: "Thanks", thanksText: "Data provided by",
     thanksSub: "Thanks to yphyphyph for the original open-source project.",
    pageFoot: "{version} · GoGauge · Local-only data · Data by OpenCode",
        welcomeDesc: "A local-first OpenCode Go usage dashboard — quota windows, token breakdown, model ranking and usage records in one place.",
    welcomeFeat1: "Real-time quota monitoring (5h / weekly / monthly)",
    welcomeFeat2: "Full token stats with 24-hour trend",
    welcomeFeat3: "All data stays on your machine — private & safe",
    loginBtn: "Login Now",
    loginNote: "Clicking opens the opencode.ai console sign-in page.",
    quitApp: "Quit App",
    rolling: "Rolling Usage", weekly: "Weekly Usage", monthly: "Monthly Usage",
    remaining: "Remaining", used: "Used", resetsIn: "Resets in",
    windowIdle: "Window not started", resetUnknown: "Reset time unknown",
    fcExhaust: "Runs out in %1", fcNeverFull: "Won't fill before reset (%1%)",
    hitRate: "Cache Hit Rate", hitAmount: "Cache Hits", totalTokens: "Total Tokens",
    totalRequests: "Requests", totalCost: "Total Cost", sessions: "Sessions",
    hit: "hit", miss: "missed", pctOfInput: "of input", inclCache: "incl. cache hits",
    currentRange: "current range", avgPer: "avg", perReq: "/req", dedup: "dedup sessionID",
    noData: "No records", loadFailed: "Failed to load", totalN: "Total", items: "records",
    pageOf: "Page", ofPages: "of",
    loggedIn: "Logged in", notLoggedIn: "Not logged in",      lastSync: "Last sync", records: "records", updatedAt: "Updated",
    justNow: "just now", minAgo: "min ago", hrAgo: "hr ago", dayAgo: "d ago", never: "Never synced",
       soon: "resets soon",
    dUnit: "d", hUnit: "h", mUnit: "m",
    confirm: "Confirm", cancel: "Cancel", ok: "OK",
    fullSyncConfirm: "This will re-fetch all history records (per sync range). Continue?", startSync: "Start Sync",
    pruneConfirm: "Delete %3 local usage records and %4 aggregated chart rows older than %1 days (before %2)? This cannot be undone.",
    pruneNone: "Sync range is \"All\" — local data is unlimited, nothing to purge",
    pruneEmpty: "Nothing to purge within the current sync range",
    pruneDone: "Purged %1 usage records and %2 chart rows", pruneFailed: "Purge failed, please retry",
              quotaFail: "Quota fetch failed", retryTip: "Click refresh in top bar to retry",
    syncIntervalSet: "Sync interval set to", syncRangeUpdated: "Sync range updated (fetch depth only, local data untouched)",
    trendHint: "30 days",     setUsers: "User Management", addUser: "Add OpenCode account", addGoatUser: "Add GOAT account",     provOpencode: "OpenCode", provGoat: "Command Code GOAT", provTagOpencode: "GO", provTagGoat: "GOAT",
    goatLoginNote: "Opens Command Code sign-in; session is captured automatically",
    goatLoginWin: "Open built-in login window",
    goatLoginOr: "or",
    goatCookiePh: "Paste full Cookie header (with __Secure-commandcode_prod_.session_token=…) from a signed-in browser DevTools",
    goatLoginPaste: "Sign in with pasted Cookie",
    goatCookieEmpty: "Paste a Cookie first",
    loginDialogTitleOpencode: "Add OpenCode Go account",
    loginExternalBtn: "Open sign-in page in system browser",
    loginExternalTip: "If the built-in window is blank: sign in via your system browser → copy Cookie from DevTools → paste below",
    ccSyncCounts: "{m} requests (billing period) / {n} detail rows",
    timeout: "Request timed out",
    syncingQuota: "Syncing quota",
    loginGoatBtn: "Sign in to Command Code GOAT",
    userSwitchTip: "Switch user", userCountTip: "Logged-in users",
    switchTo: "Switch", currentUserBadge: "Active", renameBtn: "Rename", deleteUser: "Delete",
    renameTitle: "Rename User", save: "Save", deleteUserTitle: "Delete User",
    deleteUserConfirm: "Delete user \"{name}\"? Their local usage data and sync history will be removed permanently.",
    userDeleted: "User deleted", userRenamed: "Renamed", switchedAccount: "Account switched",
    noUsers: "No accounts yet — click \"Add User\" to sign in",
     loggedOut: "Signed out",
    logoutUserConfirm: "Sign out \"{name}\" and remove their local usage data and sync history?",
        heatmapTitle: "Daily Heatmap", heatmapNoData: "No local history yet", fewer: "less", more: "more",
    heatmapZero: "no usage",
    hmNote: "Levels split by quantiles of active days (median / p75 / p90); record day gets an outline",
    hmPeak: "Peak", hmCurStreak: "Current streak", hmMaxStreak: "Longest streak", hmDay: "days", hmDayOne: "day",
    trendHintGap: "30 days (no data for the first {n} days)",
    exportCsv: "Export CSV", exportCsvDesc: "Export usage records as a spreadsheet (time/model/tokens/cost)",
    peakSplit: "Split DeepSeek peak / off-peak", peakSplitDesc: "Stats page lists deepseek flash as peak and off-peak entries; display only, synced data is untouched",
    peakSplitOn: "Peak / off-peak split enabled (stats page)", peakSplitOff: "Back to whole-model stats",
    exportBackup: "Export JSON Backup", exportBackupDesc: "Pack accounts (no tokens) and all usage records (.json.gz), interchangeable with mobile",
    importBackup: "Import Backup", importBackupDesc: "Merge data from a JSON backup; tokens can't migrate — re-login after restore",
    exportDone: "Exported", exportFailed: "Export failed", importDone: "Imported, %1 new records",
    needDesktopApp: "Available in the desktop client only",
    navHome: "Home", navStats: "Stats", navRecords: "Records", navOverview: "Accounts Overview", navSettings: "Settings", navAbout: "About",
    themeTip: "Toggle theme", winMinimize: "Minimize", winClose: "Close",
    colCacheWrite: "Cache Write", cacheWriteDesc: "new cache writes",
    syncOk: "Synced", syncError: "Sync failed", syncPartial: "Partially synced",
    saveFailed: "Failed to save, please retry", syncFailed: "Sync failed",
    loginExpired: "Login expired",
    loginExpiredDesc: "Your credentials have expired. Quota and usage sync are paused until you sign in again.",
    iconStyle: "Icon Style", iconStyleDesc: "Dock / taskbar icon and in-app logo style; the installed package icon is fixed at build time",
    iconBlue: "Blue", iconTerracotta: "Terracotta", iconStyleSet: "Icon style updated",
    loginExpiredBadge: "Login expired",
    reloginLater: "Later",
    retry: "Retry",
    dismiss: "Dismiss",   },
};
let lang = "zh";
function t(key) { return (I18N[lang] && I18N[lang][key]) || I18N.zh[key] || key; }
let state = {
  page: "home",
  range: "today",
  statsRange: "7d",
  modelDim: "input",
  heatmapDim: "tokens",
  // 首页今日趋势口径: plain=未缓存输入/输出两列 (旧行为); total=含缓存总 TOKEN 单列
  ttMode: "plain",
  data: null,
  exchangeRate: 7.0,
  currency: "CNY",
  darkMode: false,
  syncTimer: null,
  quotaRetryTimer: null,
  ovRetryTimer: null,
  // 统计页环形图图例点击排除的模型: 顶部总卡/Token 构成/排行/趋势全部联动排除
  excludedModels: new Set(),
  records: { page: 1, total: 0, model: "" },
  sessions: { page: 1, total: 0 },
  settings: { sync_interval_sec: 300, window_days: 60, auto_sync: true, icon_style: "blue" },
  iconStyle: "blue",  // 当前图标风格 (blue / terracotta); 根元素 data-icon 由它驱动
  // I4: 从 URL fragment 读取的本地 HTTP token (仅驻内存; 所有 /api 请求带 X-GoGauge-Token)
  authToken: "",
  // 登录失效引导: 每次账号变化/手动重试后只自动弹一次, 防自动同步每轮弹窗
  reloginPrompted: false,
  // 首页同步错误条「忽略」对应的时间戳: 下一次同步 (last_sync_at 变化) 后重新出现
  syncErrorDismissedFor: "",
};
/* 分页大小单一来源: 请求 page_size / totalPages / 补空行都用它, 避免 7 这个魔法数漂移 */
const PAGE_SIZE = 7;
const COLOR = { input: "#4f8ef7", output: "#22c55e", reasoning: "#a78bfa", cache: "#06b6d4", cost: "#d97706" };
/* 模型环形图 / 堆叠趋势图共享配色: 同一模型在两图中同色 (第 6 槽粉红为扩展位) */
const MODEL_PALETTE = [COLOR.input, COLOR.output, COLOR.reasoning, COLOR.cache, COLOR.cost, "#ec4899"];
/* 峰谷档位是语义而不是排名: 统计页拆档后模型名带「 峰 / 谷」后缀 (见 db._PEAK_SUFFIX),
   峰恒蓝、谷恒绿 —— 换维度/换窗口/其他模型插队时颜色都不跳. 其余模型颜色不固定,
   仍按排行动态取色, 只是跳过峰/谷已占用的槽位, 避免普通模型和档位撞成同色;
   未拆档 (无后缀) 时分配结果与改动前完全一致. */
const TIER_SUFFIX_COLOR = { " 峰": COLOR.input, " 谷": COLOR.output };
function tierColorOf(model) {
  const s = String(model || "");
  if (s.endsWith(" 峰")) return TIER_SUFFIX_COLOR[" 峰"];
  if (s.endsWith(" 谷")) return TIER_SUFFIX_COLOR[" 谷"];
  return "";
}
/* 按入参顺序分配模型颜色, 返回 Map<模型名, 颜色>: 环形图与趋势图共用本规则才能同模型同色 */
function modelColorMap(models) {
  const colors = new Map();
  const taken = new Set();
  models.forEach((m) => {
    const fixed = tierColorOf(m);
    if (fixed) {
      colors.set(m, fixed);
      taken.add(fixed);
    }
  });
  let slot = 0;
  models.forEach((m) => {
    if (colors.has(m)) return;
    while (slot < MODEL_PALETTE.length && taken.has(MODEL_PALETTE[slot])) slot += 1;
    const color = MODEL_PALETTE[slot % MODEL_PALETTE.length];
    colors.set(m, color);
    taken.add(color);
    slot += 1;
  });
  return colors;
}
/* 模型在当前维度 (输入/输出/成本) 的取值口径 —— 环形图与堆叠图共用, 保证排序同源 */
function modelDimValue(m, dim) {
  return dim === "input" ? m.total_input_tokens : dim === "output" ? m.total_output_tokens : m.total_cost_usd;
}
/* 图表动画由设置 chart_animation 控制 (默认关闭: 低配设备上每次刷新重建
   动画要在 N100 级小主机/软件渲染的 WebView 里重合成上百帧, 是掉帧大头).
   关闭用 false; 开启必须还原"出厂默认对象"而非 true —— Chart.js 的
   animation 选项合法形态是 false | 配置对象 (duration/easing/...), 布尔
   true 会让 Animations.configure 直接跳过、duration 等参数全部丢失,
   动画静默不跑 (曾因此开关打开后无效果). 设置未就绪前保持关闭 (安全默认). */
const CHART_ANIM_DEFAULTS = window.Chart ? Chart.defaults.animation : null;
function applyChartAnimation(on) {
  if (!window.Chart) return;
  Chart.defaults.animation = on ? CHART_ANIM_DEFAULTS : false;
  renderGen += 1;  // 图表创建参数变了: 缓存命中路径也要重建图表 (P3-13)
}
const QUOTA_LABEL = { "5h Rolling": () => t("rolling"), "Weekly": () => t("weekly"), "Monthly": () => t("monthly") };
/* 窗口标签来自远端配额 API, 属不可信输入. 未命中已知键时回退原值, 必须先转义
   再进 innerHTML —— 否则任意窗口名都能注入标签破坏版式 (与全文其余转义口径一致). */
function quotaLabel(label) {
  const known = QUOTA_LABEL[label];
  return known ? known() : escapeHtml(label);
}
/* ---------------- 格式化 ---------------- */
/* Token 简写. 阈值取「四舍五入后会进位到下一档」的边界 (999.95k / 999.95M),
   否则 999999 会显示成 "1000.0k"、999999999 显示成 "1000.00M" (P3-14) */
function fmtTokens(n) {
  n = Number(n) || 0;
  const a = Math.abs(n);
  if (a >= 999.95e6) return (n / 1e9).toFixed(2) + "B";
  if (a >= 999.95e3) return (n / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return (n / 1e3).toFixed(1) + "k";
  return String(Math.round(n));
}
function fmtInt(n) { return Number(n || 0).toLocaleString("en-US"); }
function fmtMoney(usd) {
  usd = Number(usd) || 0;
  if (state.currency === "CNY") {
    const v = usd * state.exchangeRate;
    if (v === 0) return "¥0";
    const a = Math.abs(v);
    return (v < 0 ? "-¥" : "¥") + (a >= 1 ? a.toFixed(2) : a.toFixed(4));
  }
  if (usd === 0) return "$0";
  return (usd < 0 ? "-$" : "$") + (Math.abs(usd) >= 1 ? Math.abs(usd).toFixed(2) : Math.abs(usd).toFixed(4));
}
function fmtDur(sec) {
  sec = Math.max(0, Number(sec) || 0);
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d > 0) return d + " " + t("dUnit") + " " + h + " " + t("hUnit");
  if (h > 0) return h + " " + t("hUnit") + " " + m + " " + t("mUnit");
  if (m > 0) return m + " " + t("mUnit");
  return t("soon");
}
/* 窗口重置倒计时. reset_at 为空 = 接口未给该窗口的重置时间: 5h 滚动窗口自窗口内
   第一条请求起算, 空闲时 (最近 5 小时无请求) 窗口未开始, 接口不带 resetsAt ——
   此时不显示倒计时 (旧版借月周期兜底, 会把滚动窗口显示成「重置于 24 天 23 小时」).
   仍有用量的窗口缺 reset_at 属接口没给周期边界, 只能标注未知 */
function resetText(w) {
  if (w && w.reset_at) return `${t("resetsIn")} ${fmtDur(w.reset_in_sec)}`;
  return Number(w && w.used) > 0 ? t("resetUnknown") : t("windowIdle");
}
function fmtDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return "—";
  const pad = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function fmtRelative(iso) {
  if (!iso) return t("never");
  const d = new Date(iso);
  if (isNaN(d)) return t("never");
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return t("justNow");
  if (diff < 3600) return Math.floor(diff / 60) + " " + t("minAgo");
  if (diff < 86400) return Math.floor(diff / 3600) + " " + t("hrAgo");
  return Math.floor(diff / 86400) + " " + t("dayAgo");
}
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
/* 同步状态枚举 → i18n 文案 (服务端返回 ok/error/partial; 未知值原样展示, 不漏文案) */
const SYNC_STATUS_KEYS = { ok: "syncOk", error: "syncError", partial: "syncPartial" };
function syncStatusText(status) {
  if (!status) return "";
  const key = SYNC_STATUS_KEYS[status];
  return key ? t(key) : String(status);
}
/* ---------------- API ---------------- */
const API_TIMEOUT_MS = 15000;  // 本地服务异常时避免永久"加载中"
/* I4: 本地 HTTP token. main.py 通过 URL fragment 传入, init 时读出后立刻清 hash;
   只驻内存. 所有请求统一带 X-GoGauge-Token (静态资源由服务端放行, 不校验). */
async function api(path, opts = {}) {
  const ctrl = new AbortController();
  // opts.timeout: 单请求超时覆盖 (I5 异步更新检查等后端可能跑几十秒的接口用)
  const timeoutMs = Number(opts.timeout) > 0 ? Number(opts.timeout) : API_TIMEOUT_MS;
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  // 可选外部取消信号 (opts.signal): 与超时共用同一个 fetch 信号; 外部取消与超时
  // 都抛 AbortError, 用 err.cancelled 区分 —— 外部取消要静默 (不弹 toast)
  const ext = opts.signal;
  const { signal: _sig, timeout: _timeout, headers: optHeaders, ...rest } = opts;
  const headers = { "Content-Type": "application/json", ...(optHeaders || {}) };
  if (state.authToken) headers["X-GoGauge-Token"] = state.authToken;
  const onAbort = () => ctrl.abort();
  if (ext) {
    if (ext.aborted) ctrl.abort();
    else ext.addEventListener("abort", onAbort, { once: true });
  }
  try {
    const resp = await fetch(path, { ...rest, headers, signal: ctrl.signal });
    if (!resp.ok) {
      let msg = "HTTP " + resp.status;
      try { const b = await resp.json(); if (b && b.error) msg = b.error; } catch (e) { /* 无 body 或非 JSON 时保持默认 */ }
      const httpErr = new Error(msg);
      httpErr.status = resp.status;  // 调用方据此区分 404/409 等语义 (如 I5 旧服务端回退)
      throw httpErr;
    }
    return await resp.json();
  } catch (e) {
    if (e && e.name === "AbortError") {
      const err = new Error(t("timeout"));
      err.name = "AbortError";
      err.cancelled = !!(ext && ext.aborted);
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
    if (ext) ext.removeEventListener("abort", onAbort);
  }
}
/* 连点防抖: ms 内的多次触发只执行最后一次 (range pill / 模型图例用) */
function debounce(fn, ms = 180) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; fn(...args); }, ms);
  };
}
/* ---------------- 语言切换 ---------------- */
function applyLang(l) {
  lang = l === "en" ? "en" : "zh";
  try { localStorage.setItem("gousage-lang", lang); } catch (e) { /* ignore */ }
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  // 静态 data-i18n 文案
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  document.querySelectorAll("#set-lang-pills .pill").forEach((b) => b.classList.toggle("active", b.dataset.v === lang));
  renderGen += 1;  // 图表图例/提示文案随语言变: 缓存命中路径也要重建图表 (P3-13)
  // 版本号: 唯一来源为后端 /api/version (app/__init__.py), 前端动态获取
  const ver = APP_VERSION ? "v" + APP_VERSION : "GoGauge";
  document.getElementById("about-sub").textContent = `${ver} · OpenCode Go Usage Panel`;
  const pf = document.querySelector('[data-i18n="pageFoot"]');
  if (pf) pf.textContent = t("pageFoot").replace("{version}", ver);
  const sv = document.getElementById("set-version");
  if (sv) sv.textContent = APP_VERSION ? `v${APP_VERSION}` : "—";
  // 动态内容重渲染
  if (state.data) {
    renderAll(state.data);
    renderSettings();
    loadRecords().catch(() => {});
    loadSessions().catch(() => {});  // 会话表含 t("unassigned") 等动态文案, 也要重渲染
  }
}
/* ---------------- 弹框焦点管理 (P3-15) ---------------- */
/* 弹窗打开时记住触发元素, 焦点移入弹窗, Tab 在弹窗内循环, Esc 关闭, 关闭后归还焦点.
   aria-modal 只有在焦点真的被限制在弹窗内时才成立, 否则键盘用户会 Tab 到遮罩后面. */
function modalFocusables(root) {
  return Array.from(root.querySelectorAll("button, input, textarea, select, a[href]"))
    .filter((el) => !el.hidden && !el.disabled && el.offsetParent !== null);
}
function trapModalTab(e, root) {
  const list = modalFocusables(root);
  if (!list.length) return;
  const first = list[0], last = list[list.length - 1];
  const cur = document.activeElement;
  if (e.shiftKey) {
    if (cur === first || !root.contains(cur)) { e.preventDefault(); last.focus(); }
  } else if (cur === last || !root.contains(cur)) { e.preventDefault(); first.focus(); }
}
function restoreFocus(el) {
  if (el && typeof el.focus === "function") { try { el.focus(); } catch (e) { /* ignore */ } }
}
/* ---------------- 弹框 / Toast ---------------- */
function showModal({ title = t("confirm"), message = "", okText = t("ok"), cancelText = t("cancel"), danger = false, onOk }) {
  const overlay = $("modal-overlay");
  const prevFocus = document.activeElement;
  $("modal-title").textContent = title;
  $("modal-message").innerHTML = message;
  $("modal-ok").textContent = okText;
  $("modal-cancel").textContent = cancelText;
  $("modal-cancel").hidden = !cancelText;
  const icon = $("modal-icon");
  icon.className = "modal-icon" + (danger ? " danger" : "");
  icon.textContent = danger ? "⚠" : "?";
  overlay.hidden = false;
  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    overlay.hidden = true;
    $("modal-ok").onclick = null;
    $("modal-cancel").onclick = null;
    document.removeEventListener("keydown", onKey);
    restoreFocus(prevFocus);
  };
  const cancel = () => { cleanup(); };
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); cancel(); return; }
    if (e.key === "Tab") trapModalTab(e, overlay);
  };
  document.addEventListener("keydown", onKey);
  // 初始焦点: 危险操作落「取消」(防误触 Enter), 其余落主按钮 (改名 input 会在返回后自行聚焦)
  const firstBtn = danger ? $("modal-cancel") : $("modal-ok");
  (firstBtn.hidden ? (modalFocusables(overlay)[0] || firstBtn) : firstBtn).focus();
  $("modal-ok").onclick = () => { cleanup(); onOk && onOk(); };
  $("modal-cancel").onclick = cancel;
}
function toast(msg, type = "ok") {
  const wrap = $("toast-wrap");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 300); }, 3200);
}
/* ---------------- 标题栏 ---------------- */
// macOS 使用原生标题栏 + 左上角红黄绿交通灯; 隐藏自定义窗口控制按钮.
function isMac() {
  return /Mac|iPhone|iPod|iPad/i.test((navigator.platform || "") + (navigator.userAgent || ""));
}
async function pywebviewApi() {
  try { if (window.pywebview && window.pywebview.api) return window.pywebview.api; } catch (e) { /* ignore */ }
  return null;
}
function adaptTitlebar() {
  // macOS: 原生标题栏提供 关闭/最小化/缩放, 移除页内自定义窗口按钮.
  const mac = isMac();
  ["tb-min", "tb-close", "tb-sep"].forEach((id) => { const el = $(id); if (el) el.hidden = mac; });
  document.documentElement.classList.toggle("os-mac", mac);
  document.documentElement.classList.toggle("os-win", !mac);
}
function bindTitlebar() {
  adaptTitlebar();
  $("tb-min").addEventListener("click", async () => { const a = await pywebviewApi(); if (a) a.minimize(); });
  $("tb-close").addEventListener("click", async () => { const a = await pywebviewApi(); if (a) a.close(); });
  $("tb-theme").addEventListener("click", () => applyDarkMode(document.documentElement.dataset.theme !== "dark"));
  /* 标题栏拖动 (自实现, 替代 pywebview easy_drag):
     easy_drag 的 JS 用 clientX 记起点、screenX 算增量 (DPI 缩放下两坐标系
     不同源), 后端 move() 再乘一次缩放, 高 DPI 屏幕拖动会漂移抽动.
     这里用相邻两次 mousemove 的屏幕增量 (screenX/screenY 物理像素) 交给
     后端 move_by, 后端以同坐标系 SetWindowPos 增量移动, 1:1 跟随.
     关键点:
     1) 增量取相邻事件差值, 不能取按下点差值 — 否则每次都按总位移叠加到
        窗口当前位置, 连续触发会累积放大, 拖远一点就飞出屏幕;
     2) mousemove 频率远高于 js_api 往返速度, 逐事件调用会丢消息/乱序,
        先把增量累积到 pending, 用 requestAnimationFrame 合并成一次
        move_by 再发, 保证每次移动都精确送达. */
  let drag = null;
  let pending = { x: 0, y: 0 };
  let rafId = null;
  function flushDrag() {
    rafId = null;
    if (pending.x === 0 && pending.y === 0) return;
    const dx = pending.x, dy = pending.y;
    pending = { x: 0, y: 0 };
    pywebviewApi().then((a) => { if (a && a.move_by) a.move_by(dx, dy); });
  }
  document.querySelector(".tb").addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    if (e.target.closest("button, a")) return;  // 标题栏控件不触发拖动
    drag = { lx: e.screenX, ly: e.screenY };
    pending = { x: 0, y: 0 };
    e.preventDefault();
  });
  window.addEventListener("mousemove", (e) => {
    if (!drag) return;
    pending.x += e.screenX - drag.lx;
    pending.y += e.screenY - drag.ly;
    drag.lx = e.screenX;
    drag.ly = e.screenY;
    if (!rafId) rafId = requestAnimationFrame(flushDrag);
  });
  window.addEventListener("mouseup", () => {
    drag = null;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    flushDrag();  // 释放残留增量, 避免窗口停在半路
  });
}
/* ---------------- 图标风格 (蓝色 / 陶土橙) ---------------- */
/* 本地生效 (根元素 data-icon → CSS 切换 4 个 Logo 候选 + 设置页选中态) */
function setIconStyleLocal(style) {
  const normalized = style === "terracotta" ? "terracotta" : "blue";
  state.iconStyle = normalized;
  document.documentElement.dataset.icon = normalized;
  try { localStorage.setItem("gousage-icon-style", normalized); } catch (e) { /* ignore */ }
  document.querySelectorAll("#set-icon-pills .pill").forEach((b) => {
    b.classList.toggle("active", b.dataset.v === normalized);
  });
}
/* 应用图标风格. persist=true 时写服务端设置 (设置页点击);
   persist=false 用于初始化/设置页重渲染 (服务端值已存在, 不重复写).
   系统层图标 (macOS Dock / Windows 任务栏) 通过主进程 js_api 同步切换;
   浏览器/其它环境没有该 API 时静默跳过. 返回是否成功 (失败已 toast). */
async function applyIconStyle(style, { persist = false } = {}) {
  setIconStyleLocal(style);
  state.settings = { ...state.settings, icon_style: state.iconStyle };
  if (persist) {
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ icon_style: state.iconStyle }) });
    } catch (e) {
      toast(e.message || t("saveFailed"), "err");
      return false;
    }
  }
  try {
    const a = await pywebviewApi();
    if (a && typeof a.apply_icon_style === "function") a.apply_icon_style(state.iconStyle);
  } catch (e) { /* 非桌面环境/旧后端: 仅应用内 Logo 生效 */ }
  return true;
}
/* ---------------- 主题 / 货币 ---------------- */
function applyDarkMode(on) {
  state.darkMode = on;
  document.documentElement.dataset.theme = on ? "dark" : "light";
  $("tb-theme").innerHTML = `◐ <span data-i18n="${on ? "themeLight" : "themeDark"}">${on ? t("themeLight") : t("themeDark")}</span>`;
  try { localStorage.setItem("gousage-dark", on ? "1" : "0"); } catch (e) { /* ignore */ }
  renderGen += 1;  // 图表坐标/图例颜色在创建时固化, 主题变了缓存命中路径也要重建 (P3-13)
  syncThemePills();
  rerenderCharts();  // 统一重绘首页+统计页图表 (勿在此重复创建统计页图表)
}
function syncThemePills() {
  document.querySelectorAll("#set-theme-pills .pill").forEach((b) => b.classList.toggle("active", b.dataset.v === (state.darkMode ? "dark" : "light")));
}
function applyCurrency(cur) {
  state.currency = cur;
  document.querySelectorAll("#set-currency-pills .pill").forEach((b) => b.classList.toggle("active", b.dataset.v === cur));
  try { localStorage.setItem("gousage-currency", cur); } catch (e) { /* ignore */ }
  if (!state.data) return;
  renderGen += 1;  // 金额轴/提示框货币变了: 缓存命中路径也要重建图表 (P3-13)
  rerenderCharts();
  renderOverview(state.data.totals);
  renderStatsTotal(state.data.totals);
  renderDetail6(state.data.totals);
  loadRecords().catch(() => {});
  if (state.page === "overview") loadOverview(true).catch(() => {});  // 总览页费用随货币即时换算
}
/* ---------------- 页面路由 ---------------- */
function switchPage(page) {
  state.page = page;
  document.querySelectorAll(".page").forEach((p) => (p.hidden = true));
  $("page-" + page).hidden = false;
  document.querySelectorAll(".side-item").forEach((b) => b.classList.toggle("active", b.dataset.page === page));
  if (page === "home" || page === "stats") loadDashboard();
  if (page === "stats") {  // 热力图/模型趋势为独立端点: 不随 dashboard 每次刷新重拉
    loadHeatmap().catch(() => {});
    loadModelTrend().catch(() => {});
  }
  if (page === "overview") loadOverview().catch(() => {});
  if (page === "records") { loadSessions().catch(() => {}); loadRecords().catch(() => {}); }
  if (page === "settings") renderSettings();
}
/* ---------------- 骨架屏 ---------------- */
function renderSkeletons() {
  const sBlock = `<div class="ub skeleton"><div class="sk-line w40"></div><div class="sk-line w20 lg"></div><div class="sk-bar"></div><div class="sk-line w60"></div></div>`;
  $("usage-blocks").innerHTML = sBlock.repeat(3);
  const sKpi = `<div class="card kpi skeleton"><div class="sk-line w30"></div><div class="sk-line w40 lg"></div><div class="sk-line w50"></div></div>`;
  $("overview-grid").innerHTML = sKpi.repeat(6);
  // 趋势图骨架: 保留 canvas, 叠加灰色遮罩 (数据到后移除)
  const trendBox = document.querySelector(".today-trend .chart-box");
  if (trendBox) trendBox.classList.add("sk-box");
  if (!$("stats-total-cards").innerHTML) $("stats-total-cards").innerHTML = sKpi.repeat(4);
  if (!$("stats-detail6").innerHTML) $("stats-detail6").innerHTML = `<div class="tc skeleton"><div class="sk-line w40"></div><div class="sk-line w50 lg"></div><div class="sk-line w30"></div></div>`.repeat(6);
}
/* ---------------- 数据加载 ---------------- */
let loadSeq = 0;
const DASH_REUSE_MS = 5000;  // 同口径复用窗口 (数据只在同步成功时变, 默认 300s 一轮)
const DASH_CACHE_MAX = 8;  // 客户端复用条目上限 (账号/口径/排除集组合也不至于无界)
const dashCache = new Map();  // dashboardQuery() -> {at, data}: 最近成功的同口径响应
let dashInflight = null;  // 在途 dashboard 请求控制器: 口径变化时取消, 不再白等/白渲染
let dashRendered = { page: "", key: "", gen: -1 };  // 已渲染到界面上的 (页面, 口径, 渲染配置世代)
/* P3-13: 渲染配置世代. 图表配色/文本/尺寸在创建时固化, 主题/语言/货币/动画/窗口尺寸
   变化后必须让「缓存命中 + 已渲染」快路径重建图表, 因此把世代计数也纳入缓存键.
   applyDarkMode / applyLang / applyCurrency / applyChartAnimation / resize 里 ++ */
let renderGen = 0;
/* dashboard 查询串: 统计页携带模型排除项 (环形图图例点击 → 全局联动), 其他页不带。
   峰谷分档同理只在统计页生效: 首页的模型构成保持整条, 开关仍由服务端把关。 */
function dashboardQuery() {
  const params = new URLSearchParams();
  params.set("range", state.page === "stats" ? state.statsRange : state.range);
  if (state.page === "stats") {
    state.excludedModels.forEach((m) => params.append("exclude_models", m));
    params.set("peak_split", "1");
  }
  return params.toString();
}
/* 缓存内容是否已经渲染到当前页面: renderAll 只重建**可见页面**的图表
   (隐藏页 canvas 尺寸为 0), 所以「页面」也是渲染态的一部分 —— 首页↔统计页同口径
   切换必须用缓存补渲染, 否则统计页图表不会建出来.
   渲染配置世代 (主题/语言/货币/动画/视口) 也参与比较: 变了就要重建图表, 否则旧颜色/
   旧文案/旧像素尺寸会一直留到下一次 force 渲染 (P3-13). */
function dashRenderedNow(key) {
  return dashRendered.page === state.page && dashRendered.key === key && dashRendered.gen === renderGen;
}
/* 返回 true=已渲染 / false=请求失败 / undefined=被更新的请求取代 */
async function loadDashboard(quiet = false, force = false) {
  const key = dashboardQuery();
  // 强制刷新 (同步完成 / 切换账号 / 手动刷新 / 导入备份): 数据必然已变, 整个客户端
  // 复用表作废 —— 只清当前口径会让别的口径继续返回同步前的旧值.
  if (force) dashCache.clear();
  let hit = force ? null : dashCache.get(key);
  if (hit && Date.now() - hit.at >= DASH_REUSE_MS) {
    dashCache.delete(key);  // 过期条目顺手回收
    hit = null;
  }
  // 同口径 5s 内直接复用, 不发请求 (20 万行档单次 dashboard 270~600ms).
  // 前提是**当前没有在途请求**: 在途请求可能正带着刚同步完的新数据 (force 路径),
  // 用缓存把它顶掉会退回旧值; 有在途时宁可走网络 (服务端同口径也命中它自己的缓存).
  if (hit && !dashInflight) {
    if (!dashRenderedNow(key)) {
      renderAll(hit.data);  // 口径/页面变了没发请求: 用缓存补渲染, 界面与口径保持一致
      dashRendered = { page: state.page, key, gen: renderGen };
    }
    showLoading(false);
    return true;
  }
  const seq = ++loadSeq;
  if (dashInflight) dashInflight.abort();  // 取消在途旧请求: 口径已变, 旧响应无用
  const ctrl = new AbortController();
  dashInflight = ctrl;
  if (!state.data) renderSkeletons();
  showLoading(true);
  try {
    const data = await api(`/api/dashboard?${key}`, { signal: ctrl.signal });
    if (seq !== loadSeq) return undefined;
    dashCache.set(key, { at: Date.now(), data });
    while (dashCache.size > DASH_CACHE_MAX) dashCache.delete(dashCache.keys().next().value);
    dashRendered = { page: state.page, key, gen: renderGen };
    renderAll(data);
    showLoading(false);
    return true;
  } catch (e) {
    if (e && e.cancelled) return undefined;  // 被新请求取消: 静默 (不弹 toast, 不关 loading)
    if (seq === loadSeq) showLoading(false);
    if (!quiet) toast(e.message || t("loadFailed"), "err");
    return false;
  } finally {
    if (dashInflight === ctrl) dashInflight = null;
  }
}
function showLoading(show) { $("top-loading").hidden = !show; }
/* ---------------- 认证失效 / 重新登录引导 ---------------- */
/* 两个 provider 的认证失败文案 (见 app/opencode_api.py 与 app/commandcode_api.py):
   服务端已尽量给 auth_error 结构化标记, 这里兜底旧服务端/文案透传场景. */
function isAuthErrorMessage(msg) {
  return /(登录已过期|重新登录|认证失败|HTTP 40[13]|Unauthorized)/i.test(String(msg || ""));
}
/* 当前活跃账号的数据源: 决定「重新登录」打开哪个登录页. */
function activeProvider() {
  const p = (state.data && state.data.account && state.data.account.provider) || "";
  return p === "commandcode" ? "commandcode" : "opencode";
}
/* 需要重新登录时的唯一引导入口: 先弹确认框, 用户点「重新登录」再开登录窗.
   每个会话只自动弹一次 (手动点刷新会重置), 否则自动同步每轮失败都会弹窗. */
function promptRelogin(reason) {
  if (state.reloginPrompted) return;
  if (!state.data || state.data.logged_in === false) return;
  if (!$("modal-overlay").hidden) return;  // 已有弹窗/登录对话框: 不打断
  state.reloginPrompted = true;
  const detail = reason
    ? `<br><span class="modal-detail">${escapeHtml(String(reason).slice(0, 160))}</span>` : "";
  showModal({
    title: t("loginExpired"),
    message: `${escapeHtml(t("loginExpiredDesc"))}${detail}`,
    okText: t("relogin"),
    cancelText: t("reloginLater"),
    onOk: () => { startLogin("relogin", activeProvider()); },
  });
}
/* ---------------- 首页: 用量块 ---------------- */
function renderUsageBlocks(quota) {
  const row = $("usage-blocks");
  if (!quota || !quota.success) {
    if (quota && !quota.success) {
      clearTimeout(state.quotaRetryTimer);
      // 认证失效: 刷新只会拿同一份失效凭证重试, 文案和执行入口都改为「重新登录」
      const auth = quota.auth_error === true || isAuthErrorMessage(quota.error);
      const reloginBtn = auth
        ? `<button class="btn btn-sm btn-primary" id="quota-relogin">${t("relogin")}</button>` : "";
      const retryHint = auth ? "" : `，${t("retryTip")}`;
      row.innerHTML = `<div class="ub ub-error">`
        + `<span class="ub-error-text">${t("quotaFail")}：${escapeHtml(quota.error || "?")}${retryHint}</span>`
        + reloginBtn
        + `</div>`;
      if (auth) {
        const relogin = $("quota-relogin");
        if (relogin) relogin.addEventListener("click", () => startLogin("relogin", activeProvider()));
        promptRelogin(quota.error);
      }
      return;
    }
    if (state.quotaRetryTimer) clearTimeout(state.quotaRetryTimer);
    if (state.data && state.data.logged_in === false) return;  // 未登录: 不轮询重试
    state.quotaRetryTimer = setTimeout(() => loadDashboard(true, true), 5000);
    row.innerHTML = `<div class="ub skeleton"><div class="sk-line w40"></div><div class="sk-line w20 lg"></div><div class="sk-bar"></div><div class="sk-line w60"></div></div>`.repeat(3);
    return;
  }
  if (state.quotaRetryTimer) { clearTimeout(state.quotaRetryTimer); state.quotaRetryTimer = null; }
  const blocks = [];
  for (const w of quota.windows || []) {
    const used = Number(w.used) || 0;
    blocks.push({
      cls: w.label === "5h Rolling" ? "c-rolling" : w.label === "Weekly" ? "c-week" : "c-month",
      label: quotaLabel(w.label),
      used: used,
      remaining: (Number(w.remaining) || 0).toFixed(0) + "%",
      reset: resetText(w),
      fc: forecastText(w.forecast),
    });
  }
  row.innerHTML = blocks.map((b) => `
    <div class="ub ${b.cls}">
      <div class="ub-head"><span class="ub-l">${b.label}</span><span class="ub-rem">${t("remaining")} ${b.remaining}</span></div>
      <div class="ub-bar"><div class="ub-bar-fill" style="width:${b.used}%"></div></div>
      <div class="ub-meta"><span>${t("used")} ${b.used.toFixed(0)}%${b.fc}</span><span>${b.reset}</span></div>
    </div>`).join("");
}
/* 配额条预测小字 (后端 app/forecast.py): 会打满 →「预计耗尽于 X」; 按当前速率
   重置前用不完 →「预计不会打满（X%）」, X = 按本周期前段平均速率外推到重置时的
   用量百分比; 样本不足/已打满 (forecast 为 null) → 不显示.
   格式与「重置于」同用 fmtDur, 数值与显示同源可直比 */
function forecastText(fc) {
  if (!fc) return "";
  if (fc.state === "fill") return ` · <span class="ub-fc">${t("fcExhaust").replace("%1", fmtDur(fc.sec))}</span>`;
  if (fc.state === "no_fill") return ` · <span class="ub-fc">${t("fcNeverFull").replace("%1", fc.pct)}</span>`;
  return "";
}
/* ---------------- 首页: 用量概览 6 格 ---------------- */
function renderOverview(totals) {
  const totalTokens = totals.total_input_tokens + totals.total_output_tokens + totals.total_reasoning_tokens;
  const cards = [
    { cls: "c-green", l: t("hitRate"), v: totals.hit_rate.toFixed(1) + "%", s: `${t("hit")} ${fmtTokens(totals.cache_hit_tokens)} · ${t("miss")} ${fmtTokens(totals.uncached_input_tokens)}` },
    { cls: "c-cyan", l: t("hitAmount"), v: fmtTokens(totals.cache_hit_tokens), s: `${t("pctOfInput")} ${totals.hit_rate.toFixed(1)}%` },
    { cls: "c-blue", l: t("totalTokens"), v: fmtTokens(totalTokens), s: t("inclCache") },
    { cls: "c-slate", l: t("totalRequests"), v: fmtInt(totals.request_count), s: t("currentRange") },
    { cls: "c-amber", l: t("totalCost"), v: fmtMoney(totals.total_cost_usd), s: `${t("avgPer")} ${fmtMoney(totals.request_count ? totals.total_cost_usd / totals.request_count : 0)}${t("perReq")}` },
    { cls: "c-violet", l: t("sessions"), v: fmtInt(totals.session_count), s: t("dedup") },
  ];
  $("overview-grid").innerHTML = cards.map((c) => `
    <div class="card kpi ${c.cls}"><div class="kpi-l">${c.l}</div><div class="kpi-v">${c.v}</div><div class="kpi-s">${c.s}</div></div>`).join("");
}
/* ---------------- 首页: 今日趋势 24h ---------------- */
/* 两种口径 (右上角 seg 切换, 本地重绘不重拉): plain=未缓存输入+输出 (旧行为);
   total=含缓存总 TOKEN 单列, 与「总 TOKEN 消耗」卡同口径 (+缓存读/缓存写/推理) */
let cToday = null;
function todayTotalTokens(d) {
  return (d.input || 0) + (d.cache_read || 0) + (d.cache_write || 0) + (d.output || 0) + (d.reasoning || 0);
}
function chartToday(trend) {
  const canvas = $("today-chart");
  if (cToday) cToday.destroy();
  const box = canvas ? canvas.parentElement : null;
  if (box) box.classList.remove("sk-box");  // 移除骨架遮罩
  if (!trend || !trend.length) { cToday = null; return; }
  const datasets = state.ttMode === "total"
    ? [{ label: t("totalTokens"), data: trend.map(todayTotalTokens), backgroundColor: cssVar("--primary"), borderRadius: 2, barPercentage: 0.8 }]
    : [
        { label: t("input"), data: trend.map((d) => d.input), backgroundColor: COLOR.input, borderRadius: 2, barPercentage: 0.8 },
        { label: t("output"), data: trend.map((d) => d.output), backgroundColor: COLOR.output, borderRadius: 2, barPercentage: 0.8 },
      ];
  cToday = new Chart(canvas, {
    type: "bar",
    data: {
      labels: trend.map((d) => d.hour),
      datasets,
    },
    options: {
      responsive: false, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 }, color: cssVar("--text2") } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: cssVar("--text3"), font: { size: 10 }, maxTicksLimit: 8 } },
        y: { grid: { color: cssVar("--grid") }, ticks: { color: cssVar("--text3"), font: { size: 10 }, callback: (v) => fmtTokens(v) } },
      },
    },
  });
  cToday.resize();
}
/* ---------------- 统计页: 4 总卡 + 6 明细 ---------------- */
function renderStatsTotal(totals) {
  const totalTokens = totals.total_input_tokens + totals.total_output_tokens + totals.total_reasoning_tokens;
  const cards = [
    { cls: "c-amber", l: t("totalCost"), v: fmtMoney(totals.total_cost_usd), s: `${t("avgPer")} ${fmtMoney(totals.request_count ? totals.total_cost_usd / totals.request_count : 0)}${t("perReq")}` },
    { cls: "c-blue", l: t("totalRequests"), v: fmtInt(totals.request_count), s: t("currentRange") },
    { cls: "c-violet", l: t("totalTokens"), v: fmtTokens(totalTokens), s: `${t("input")} ${fmtTokens(totals.total_input_tokens)} · ${t("output")} ${fmtTokens(totals.total_output_tokens)}` },
    { cls: "c-green", l: t("hitRate"), v: totals.hit_rate.toFixed(1) + "%", s: `${t("hit")} ${fmtTokens(totals.cache_hit_tokens)} / ${t("miss")} ${fmtTokens(totals.uncached_input_tokens)}` },
  ];
  $("stats-total-cards").innerHTML = cards.map((c) => `
    <div class="card kpi ${c.cls}"><div class="kpi-l">${c.l}</div><div class="kpi-v">${c.v}</div><div class="kpi-s">${c.s}</div></div>`).join("");
}
function renderDetail6(totals) {
  const total = totals.uncached_input_tokens + totals.total_output_tokens + totals.total_reasoning_tokens;
  const cards = [
    { l: t("input"), v: fmtTokens(totals.uncached_input_tokens), s: `${t("inclCache")} ${fmtTokens(totals.total_input_tokens)}` },
    { l: t("output"), v: fmtTokens(totals.total_output_tokens), s: t("output") },
    { l: t("colReasoning"), v: fmtTokens(totals.total_reasoning_tokens), s: total ? ((totals.total_reasoning_tokens / total) * 100).toFixed(1) + "%" : "0%" },
    { l: t("colCacheRead"), v: fmtTokens(totals.cache_hit_tokens), s: `${t("hitRate")} ${totals.hit_rate.toFixed(1)}%` },
    { l: t("colCacheWrite"), v: fmtTokens(totals.cache_write_tokens), s: t("cacheWriteDesc") },
    { l: t("sessions"), v: fmtInt(totals.session_count), s: t("dedup") },
  ];
  $("stats-detail6").innerHTML = cards.map((c) => `
    <div class="tc"><div class="tc-l">${c.l}</div><div class="tc-v">${c.v}</div><div class="tc-s">${c.s}</div></div>`).join("");
}
/* ---------------- 统计页: 日历热力图 (Android parity) ---------------- */
/* 热力图数据按账号缓存: 切指标不重拉, 切到统计页/换账号时重新加载 */
let heatmapDays = [];
let heatmapSeq = 0;
/* 分档锚点: 只在「有量日」上取分位 —— 全窗口含大量 0 值, 直接取分位会被压到 0 附近.
   p50 / p75 / p90 三个锚点切出 4 个非零档: 一个异常峰值再高也只占满色一档, 不会像
   旧的「按峰值线性归一」那样把其余日子全挤进最低档 (档 3 甚至整档空置). */
function heatmapBreaks(values) {
  const on = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (on.length < 8) {
    // 有量日太少分位不稳: 退回等比四档, 至少让深浅能分出层次
    const max = Math.max(...values, 1);
    return [max * 0.25, max * 0.5, max * 0.75];
  }
  const q = (p) => {
    const i = p * (on.length - 1);
    const lo = Math.floor(i);
    const hi = Math.min(on.length - 1, lo + 1);
    return on[lo] + (on[hi] - on[lo]) * (i - lo);
  };
  return [q(0.5), q(0.75), q(0.9)];
}
async function loadHeatmap() {
  const seq = ++heatmapSeq;
  try {
    const r = await api("/api/heatmap?days=126");
    if (seq !== heatmapSeq) return;
    heatmapDays = r.days || [];
    renderHeatmap();
  } catch (e) { /* 统计页非关键块: 静默 */ }
}
/* 热力图行的显隐会改变上方「模型用量 | 用量趋势」两栏的可用高度, 而统计页图表是
   responsive:false (创建时按当时容器定尺寸, 只在窗口 resize 时手动重算), 不会跟随
   容器自动缩放. 布局落定后不补一次 resize, 环形图就会按旧高度绘制, 溢出的扇区直接
   盖住下面的模型排行列表 (截图里"环压排行"就是这么来的). */
function resizeStatsCharts() {
  requestAnimationFrame(() => {
    safeResize(cModel);
    safeResize(cModelTrend);
    safeResize(cTrend);
  });
}
function renderHeatmap() {
  const row = $("heatmap-row");
  const body = $("heatmap-body");
  if (!body) return;
  if (!heatmapDays.length || !heatmapDays.some((d) => d.request_count > 0)) {
    // 无历史数据: 整行 (热力图 + 模型用量趋势) 保持隐藏, 只在有内容时才占位
    if (row) row.hidden = true;
    body.innerHTML = `<div class="hint" style="padding:12px 16px">${t("heatmapNoData")}</div>`;
    resizeStatsCharts();
    return;
  }
  // 整行初始为 hidden, 数据到位后才显示 —— 否则永远不可见 (整行连带
  // chartModelTrend/loadModelTrend/#hm-dim 全部成了不可达代码)
  if (row) row.hidden = false;
  const metric = state.heatmapDim;
  const val = (d) => metric === "cost" ? (d.total_cost_usd || 0)
    : metric === "requests" ? (d.request_count || 0)
    : (d.total_input_tokens || 0) + (d.total_output_tokens || 0) + (d.total_reasoning_tokens || 0);
  const values = heatmapDays.map(val);
  const breaks = heatmapBreaks(values);
  // 有请求但该指标为 0 (免费模型 / 空转请求) 不是「没数据」: 落到最低可见档,
  // 否则这些日子会和真正的空白格混在一起
  const levelOf = (d, v) => v > 0 ? Math.min(4, 1 + breaks.filter((b) => v > b).length)
    : ((d.request_count || 0) > 0 ? 1 : 0);
  let peakIdx = -1;
  values.forEach((v, i) => { if (v > 0 && (peakIdx < 0 || v > values[peakIdx])) peakIdx = i; });
  const first = new Date(heatmapDays[0].date + "T00:00:00");
  const leadingBlanks = (first.getDay() + 6) % 7;  // 周一为首行
  const cols = Math.ceil((leadingBlanks + heatmapDays.length) / 7);
  // 列式网格 (每列一周), 横向滚动 — GitHub contribution 布局
  // --hm-w = 网格实际像素宽 (12px 格 + 3px 间距, 与 .hm-grid 同步): 左侧最小宽,
  // 窗口不够时右侧摘要换行而不是把网格挤成横向滚动条
  let html = `<div class="hm-left" style="--hm-w:${cols * 12 + (cols - 1) * 3}px"><div class="hm-scroll"><div class="hm-grid" style="--hm-cols:${cols}">`;
  for (let i = 0; i < leadingBlanks; i++) html += `<div class="hcell empty"></div>`;
  heatmapDays.forEach((d, i) => {
    const level = levelOf(d, values[i]);
    const tip = `${d.date} · ${fmtMoney(d.total_cost_usd)} · ${fmtInt(d.request_count)} · ${fmtTokens(d.total_input_tokens + d.total_output_tokens + d.total_reasoning_tokens)}`;
    html += `<div class="hcell lv${level}${i === peakIdx ? " peak" : ""}" title="${escapeHtml(tip)}"></div>`;
  });
  html += `</div></div><div class="hm-legend" title="${t("hmNote")}"><span>${t("fewer")}</span>`;
  // 各档阈值挂在色块 title 上: 分位分档不标区间就只剩"深浅"、没有含义.
  // 不写成图例下方的一行文字 —— 那句话会把 .hm-left 的 max-content 撑宽,
  // 右侧摘要 (104px + 16px 间距) 挤不进同一行就换行, 结构直接散掉.
  const fmtBand = (v) => metric === "cost" ? fmtMoney(v) : metric === "requests" ? fmtInt(v) : fmtTokens(v);
  const band = [
    t("heatmapZero"),
    `≤ ${fmtBand(breaks[0])}`,
    `${fmtBand(breaks[0])} – ${fmtBand(breaks[1])}`,
    `${fmtBand(breaks[1])} – ${fmtBand(breaks[2])}`,
    `> ${fmtBand(breaks[2])}`,
  ];
  for (let i = 0; i < 5; i++) html += `<div class="hcell lv${i}" title="${escapeHtml(band[i])}"></div>`;
  html += `<span>${t("more")}</span></div></div>`;
  html += heatmapSummaryHtml(metric, val);
  body.innerHTML = html;
  resizeStatsCharts();
}
/* 热力图右侧摘要 (峰值 / 当前连续 / 最长连续) — 峰值随所选指标变,
   连续天数以"当天有请求"为准 (与指标无关: 免费模型也可能成本为 0) */
function heatmapSummaryHtml(metric, val) {
  let peakV = -1, peakDate = "";
  heatmapDays.forEach((d) => { const v = val(d); if (v > peakV) { peakV = v; peakDate = d.date; } });
  const on = heatmapDays.map((d) => (d.request_count || 0) > 0);
  let longest = 0, run = 0;
  for (const v of on) { run = v ? run + 1 : 0; if (run > longest) longest = run; }
  // 当前连续从最后一天回溯, 最后一天 (今天) 为 0 即中断 — 与热力图今天的格子一致;
  // 不做「跳过今天」的宽容: 那会让今天明明是 0 却显示中断前的连续天数
  let i = on.length - 1;
  let cur = 0;
  while (i >= 0 && on[i]) { cur += 1; i -= 1; }
  const fmt = (v) => metric === "cost" ? fmtMoney(v) : metric === "requests" ? fmtInt(v) : fmtTokens(v);
  const days = (n) => `${n}<small>${n === 1 ? t("hmDayOne") : t("hmDay")}</small>`;
  return `<div class="hm-stats">
      <div class="hm-stat"><div class="hm-stat-l">${t("hmPeak")} · ${peakDate.slice(5)}</div><div class="hm-stat-v">${fmt(peakV)}</div></div>
      <div class="hm-stat"><div class="hm-stat-l">${t("hmCurStreak")}</div><div class="hm-stat-v">${days(cur)}</div></div>
      <div class="hm-stat"><div class="hm-stat-l">${t("hmMaxStreak")}</div><div class="hm-stat-v">${days(longest)}</div></div>
    </div>`;
}
/* ---------------- 统计页: 模型用量 ---------------- */
let cModel = null;
/* 图例点击 = 全页排除/恢复该模型 (顶部总卡 / Token 构成 / 排行 / 趋势一起变).
   扇区即时隐藏/显示, 图例项随之画删除线, 再点即加回; 统计数值等 dashboard
   按排除集重载后统一渲染.
   连点合并成一次请求 (180ms 防抖): 语义上每次点击都要重算, 但连点不该发 N 次. */
const legendReload = debounce(() => {
  loadDashboard(true).then((ok) => {
    if (ok !== false) return;  // 成功后 renderAll 重建图表并按排除集恢复隐藏态; 被更新的请求取代时由最新渲染兜底
    // 请求失败: 以服务端回显的排除集为准整体回滚 (防抖期间可能连点了多个模型,
    // 只回滚最后一个会让界面与数据脱节)
    if (!state.data) return;
    state.excludedModels = new Set(state.data.excluded_models || []);
    renderAll(state.data);
  });
}, 180);
function onModelLegendClick(evt, item, legend) {
  const chart = legend.chart;
  const model = chart.data.labels[item.index];
  if (model === undefined) return;
  chart.toggleDataVisibility(item.index);
  chart.update();
  toggleModelExclusion(model);
  legendReload();
}
function toggleModelExclusion(model) {
  const key = modelBaseKey(model);
  if (state.excludedModels.has(key)) state.excludedModels.delete(key);
  else state.excludedModels.add(key);
}
/* 峰谷分档打开时统计页的模型名带「 峰 / 谷」后缀, 但排除是模型级动作:
   后端按真实模型名排除整条链路 (总量/趋势无法按档拆), 所以判定与记录一律
   归并到 base_model, 否则点「…峰」只会隐藏一半、总量却整模型扣减. */
function modelBaseKey(m) {
  if (m && typeof m === "object" && m.base_model) return m.base_model;
  const s = String((m && typeof m === "object" ? m.model : m) || "");
  return s.replace(/ (峰|谷)$/, "");
}
function isModelExcluded(m) {
  return state.excludedModels.has(modelBaseKey(m));
}
function chartModel(models) {
  const canvas = $("mr-chart");
  if (cModel) cModel.destroy();
  chartModelTrend(models);  // 联动: 同维度 / 同排除集 / 同色序 (空数据也走这里清图)
  if (!models || !models.length) {
    cModel = null;
    $("mr-list").innerHTML = `<div class="mr-empty">${t("noData")}</div>`;
    return;
  }
  const dim = state.modelDim;
  // 输入维度取「含缓存命中的总输入」(未命中 + 缓存命中): 缓存命中通常占绝大多数,
  // 只算未命中会让排行与环形图数值严重偏低 (对应 model_stats.total_input_tokens)
  const getVal = (m) => modelDimValue(m, dim);
  // 金额只在成本维度出现; 输入/输出显示 Token 数 (fmtTokens 自带 B/M/k 简写)
  const fmt = dim === "cost" ? (v) => fmtMoney(v) : fmtTokens;
  const sorted = [...models].sort((a, b) => getVal(b) - getVal(a));
  const top = sorted.slice(0, 6);
  // top 含被排除项: 颜色按全量排序分配, 勾掉某项不会让其余模型换色
  const colorOf = modelColorMap(top.map((m) => m.model));
  cModel = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels: top.map((m) => m.model),
      datasets: [{ data: top.map(getVal), backgroundColor: top.map((m) => colorOf.get(m.model)), borderWidth: 2, borderColor: cssVar("--card") }],
    },
    options: {
      responsive: false, maintainAspectRatio: false, cutout: "60%",
      plugins: {
        legend: {
          position: "right",
          labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 }, color: cssVar("--text2") },
          onClick: onModelLegendClick,
        },
        tooltip: {
          callbacks: {
            label: (it) => {
              // 分母取当前可见项之和: 图例隐藏某项后占比仍按剩余项归一
              const ds = it.chart.data.datasets[0].data;
              const visTotal = ds.reduce((s, v, i) => s + (it.chart.getDataVisibility(i) ? Number(v) || 0 : 0), 0);
              return ` ${it.label}: ${fmt(it.parsed)}${visTotal ? ` (${((it.parsed / visTotal) * 100).toFixed(1)}%)` : ""}`;
            },
          },
        },
      },
    },
  });
  // models 始终为全量: 重建后按排除集恢复隐藏态 (扇区隐藏 + 图例项删除线), 演示与数据同源
  top.forEach((m, i) => { if (isModelExcluded(m)) cModel.toggleDataVisibility(i); });
  cModel.update();
  cModel.resize();
  // 排行只列参与统计的模型 (与总卡/构成/趋势口径一致)
  const visible = sorted.filter((m) => !isModelExcluded(m));
  $("mr-list").innerHTML = visible.length ? visible.slice(0, 3).map((m, i) => `
    <div class="mr-item"><span class="mr-rank">#${i + 1}</span>
    <span class="mr-name">${modelIcon(m.model)}<span class="txt">${escapeHtml(m.model)}</span></span>
    <span class="mr-sub">${fmtInt(m.request_count)} · ${t("hitRate")} ${m.hit_rate}%</span>
    <span class="mr-val" title="${escapeHtml(fmtInt(getVal(m)))}">${fmt(getVal(m))}</span></div>`).join("")
    : `<div class="mr-empty">${t("noData")}</div>`;
}
/* ---------------- 统计页: 模型用量趋势 (按天归一的堆叠面积) ---------------- */
/* 环形图是「分布 Now」, 这里是「分布随时间」: 同维度 / 同排除集 / 同色序联动.
   数据独立端点 (/api/model_trend), 切到统计页时拉取, 不随 dashboard 每次刷新重拉 */
let cModelTrend = null;
let modelTrendData = null;  // {days: [...], series: [{model, input[], output[], cost[]}]}
let modelTrendSeq = 0;
/* ---------------- 统计页: 两张趋势图上下对齐日期 ---------------- */
/* 同为 30 天窗口, 两图却因各自的 y 轴刻度宽度不同而 plot area 不一样宽:
   「用量趋势」左侧是金额轴、右侧是请求轴, 「模型用量趋势」只有左侧百分比轴,
   Chart.js 各自量完刻度文字后把绘图区一缩, 同一个日期就上下错开.
   两图都 layout 完后, 取 chartArea 的公共部分 (left 取大, right 取小),
   给差的一边补 layout.padding —— 只补留白, 不动数据/比例/刻度.
   afterLayout 在窗口缩放、图例切换后也会触发, 所以每次都会自动回到对齐态. */
let trendAxisAlignQueued = false;
function queueTrendAxisAlign() {
  if (trendAxisAlignQueued) return;
  trendAxisAlignQueued = true;
  requestAnimationFrame(() => {
    trendAxisAlignQueued = false;
    alignTrendChartAreas();
  });
}
function alignTrendChartAreas() {
  if (!cTrend || !cModelTrend) return;
  const a = cTrend.chartArea, b = cModelTrend.chartArea;
  // 隐藏页 canvas 尺寸为 0: 等切回统计页重新 layout 后再对齐
  if (!a || !b || !(a.width > 0) || !(b.width > 0)) return;
  // 先把 padding 从 chartArea 上反推掉, 得到两图「自然」的绘图区边界:
  // 每次都从同一基线重算, 图例来回切换不会把留白越补越大.
  const pa = cTrend.options.layout.padding, pb = cModelTrend.options.layout.padding;
  const al = a.left - pa.left, ar = a.right + pa.right;
  const bl = b.left - pb.left, br = b.right + pb.right;
  const left = Math.max(al, bl), right = Math.min(ar, br);
  let changed = false;
  for (const [pad, nl0, nr0] of [[pa, al, ar], [pb, bl, br]]) {
    const nl = Math.max(0, left - nl0), nr = Math.max(0, nr0 - right);
    // 1/100 像素内算对齐 (Chart.js 布局会带 0.5px 取整残差)
    if (Math.abs(pad.left - nl) > 0.01 || Math.abs(pad.right - nr) > 0.01) {
      pad.left = nl; pad.right = nr; changed = true;
    }
  }
  if (changed) { cTrend.update("none"); cModelTrend.update("none"); }
}
const trendAxisAlignPlugin = {
  id: "trendAxisAlign",
  afterLayout: () => queueTrendAxisAlign(),
};
async function loadModelTrend() {
  const seq = ++modelTrendSeq;
  try {
    const r = await api("/api/model_trend?days=30");
    if (seq !== modelTrendSeq) return;
    modelTrendData = { days: r.days || [], series: r.series || [] };
    chartModelTrend(state.data ? state.data.models : []);
  } catch (e) { /* 统计页非关键块: 静默 */ }
}
function chartModelTrend(rangeModels) {
  const canvas = $("mt-chart");
  if (!canvas) return;
  if (cModelTrend) { cModelTrend.destroy(); cModelTrend = null; }
  if (!modelTrendData || !modelTrendData.days.length) return;
  const dim = state.modelDim;
  const fmtV = dim === "cost" ? (v) => fmtMoney(v) : (v) => fmtTokens(v);
  // 模型集取本图自身 30 天口径 —— 环形图跟随页签 range (近 7 天可能只有 2 个
  // 模型), 直接套用会漏掉 30 天里其他有量的模型; 排序以环形图当前顺序为
  // 配色基准 (两图同模型同色), 环形图没有的模型按自身用量续后。排除集即时过滤
  const order = new Map();
  [...(rangeModels || [])]
    .filter((m) => !isModelExcluded(m))
    .sort((a, b) => modelDimValue(b, dim) - modelDimValue(a, dim))
    .forEach((m, i) => order.set(m.model, i));
  const ranked = modelTrendData.series
    .filter((s) => !isModelExcluded(s))
    .map((s) => ({ s, total: (s[dim] || []).reduce((a, b) => a + b, 0) }))
    .filter((x) => x.total > 0)
    .sort((a, b) => {
      const oa = order.has(a.s.model) ? order.get(a.s.model) : Infinity;
      const ob = order.has(b.s.model) ? order.get(b.s.model) : Infinity;
      return oa !== ob ? oa - ob : b.total - a.total;
    })
    .slice(0, 6);
  // 前置空档不画 (与用量趋势同口径): 从可见模型里第一天有量的开始, 中间/末尾的 0 保留.
  // 判定用 input/output/cost 任一非零 —— 与当前维度无关, 换维度时起点不会跳;
  // 排除集是用户显式过滤, 所以只看可见模型 (top6 截取属展示细节, 不参与判定)
  const visSeries = modelTrendData.series.filter((s) => !isModelExcluded(s));
  const firstOn = modelTrendData.days.findIndex((_, i) => visSeries.some((s) =>
    (s.input?.[i] || 0) + (s.output?.[i] || 0) + (s.cost?.[i] || 0) > 0));
  const from = firstOn > 0 ? firstOn : 0;
  const labels = modelTrendData.days.slice(from).map((d) => d.slice(5));  // MM-DD
  const raw = ranked.map((x) => (x.s[dim] || []).slice(from));
  // 配色顺序以本图 ranked 为准 (环形图成员在前): 峰/谷固定色, 其余跳过已占槽位
  const colorOf = modelColorMap(ranked.map((x) => x.s.model));
  // 按天归一 (堆叠面积): 每天合计=100%, 看的是构成变化而非绝对量 —— 绝对量由
  // 旁边的「用量趋势」卡片负责。基数只取参与绘制的模型 (与环形图同口径: 环形图
  // 也只画 top6, 其百分比同样是 top6 内部占比); 全天无量的日子整片塌到 0
  const dayTotals = labels.map((_, k) => raw.reduce((a, v) => a + (v[k] || 0), 0));
  const datasets = ranked.map((x, i) => ({
    label: x.s.model,
    data: labels.map((_, k) => dayTotals[k] > 0 ? raw[i][k] / dayTotals[k] * 100 : 0),
    _raw: raw[i],  // 提示框里同时给出占比与原始值
    backgroundColor: colorOf.get(x.s.model),
    borderColor: colorOf.get(x.s.model),
    fill: true, stack: "s",
    borderWidth: 1, pointRadius: 0, pointHoverRadius: 3,
    // 稀疏尖峰数据: 默认的 Catmull-Rom 平滑会过冲 (画出负值/高于真实峰值的假峰),
    // monotone 保形插值不会
    cubicInterpolationMode: "monotone",
  }));
  $("mt-hint").textContent = trendHintText(from);
  cModelTrend = new Chart(canvas, {
    type: "line",
    data: { labels, datasets },
    plugins: [trendAxisAlignPlugin],
    options: {
      responsive: false, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { position: "bottom", labels: { usePointStyle: true, boxWidth: 7, boxHeight: 7, font: { size: 10 }, color: cssVar("--text3"), padding: 7 } },
        tooltip: {
          // 只列当日有用量的模型: 堆叠面积按天归一, 当天没量的模型在提示框里只是
          // 「0.0% · 0」噪声 (图例仍是整段窗口的模型集, 不随悬停日变化)
          filter: (item) => {
            const raw = item.dataset._raw;
            return !raw || Number(raw[item.dataIndex]) > 0;
          },
          callbacks: {
            label: (it) => {
              const v = it.dataset._raw ? it.dataset._raw[it.dataIndex] : 0;
              return ` ${it.dataset.label}: ${it.parsed.y.toFixed(1)}% · ${fmtV(v)}`;
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: cssVar("--text3"), font: { size: 10 }, maxTicksLimit: 8 } },
        y: { stacked: true, min: 0, max: 100, grid: { color: cssVar("--grid") }, ticks: { color: cssVar("--text3"), font: { size: 10 }, maxTicksLimit: 5, callback: (v) => v + "%" } },
      },
    },
  });
  cModelTrend.resize();
}
/* ---------------- 统计页: 用量趋势 ---------------- */
let cTrend = null;
/* 趋势图右上角提示: 窗口天数 (+ 被裁掉的前置无数据天数)。
   leadDays <= 0 (窗口开头就有量) 时只显示窗口本身 */
function trendHintText(leadDays) {
  return leadDays > 0 ? t("trendHintGap").replace("{n}", leadDays) : t("trendHint");
}
function chartTrend(trend) {
  const canvas = $("trend-chart");
  if (cTrend) cTrend.destroy();
  if (!trend || !trend.length) {
    cTrend = null;
    $("trend-hint").textContent = t("trendHint");
    return;
  }
  // 前置补 0 不画: 从第一个有量的那天起画 —— 否则开头的空窗期会拉出一条长平线,
  // 把真实波动压扁。中间与末尾的 0 仍保留 (折线不断档、缺口可见);
  // 整段都没有量时退回原样, 保持原有的平线表现
  const firstOn = trend.findIndex((d) => d.request_count > 0 || d.total_cost_usd > 0
    || d.total_input_tokens + d.total_output_tokens + d.total_reasoning_tokens > 0);
  const days = firstOn > 0 ? trend.slice(firstOn) : trend;
  $("trend-hint").textContent = trendHintText(firstOn);
  cTrend = new Chart(canvas, {
    data: {
      labels: days.map((d) => d.date.slice(5)),
      datasets: [
        { type: "line", label: t("totalCost"), data: days.map((d) => d.total_cost_usd), borderColor: COLOR.input, borderWidth: 2, pointRadius: 1.5, tension: 0.3, yAxisID: "y" },
        { type: "line", label: t("totalRequests"), data: days.map((d) => d.request_count), borderColor: COLOR.output, borderWidth: 2, pointRadius: 1.5, tension: 0.3, yAxisID: "y1", borderDash: [4, 3] },
        { type: "line", label: t("totalTokens"), data: days.map((d) => d.total_input_tokens + d.total_output_tokens + d.total_reasoning_tokens), borderColor: COLOR.reasoning, borderWidth: 2, pointRadius: 1.5, tension: 0.3, yAxisID: "y2" },
      ],
    },
    plugins: [trendAxisAlignPlugin],
    options: {
      responsive: false, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 }, color: cssVar("--text2") } },
        tooltip: {
          callbacks: {
            label: (item) => {
              if (item.dataset.label === t("totalTokens")) return ` ${item.dataset.label}: ${fmtTokens(item.parsed.y)}`;
              if (item.dataset.label === t("totalRequests")) return ` ${item.dataset.label}: ${fmtInt(item.parsed.y)}`;
              return ` ${item.dataset.label}: ${fmtMoney(item.parsed.y)}`;
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: cssVar("--text3"), font: { size: 10 }, maxTicksLimit: 8 } },
        y: { position: "left", grid: { color: cssVar("--grid") }, ticks: { color: cssVar("--text3"), font: { size: 10 }, callback: (v) => fmtMoney(v) } },
        y1: { position: "right", grid: { display: false }, ticks: { color: cssVar("--text3"), font: { size: 10 } } },
        y2: { position: "right", display: false },  // 总 Token 独立隐藏轴
      },
    },
  });
  cTrend.resize();
}
/* ---------------- 会话用量 ---------------- */
let sesSeq = 0;
async function loadSessions() {
  const seq = ++sesSeq;
  const body = $("sessions-body");
  try {
    const q = new URLSearchParams({ page: state.sessions.page, page_size: PAGE_SIZE });
    const data = await api(`/api/usage/sessions?${q}`);
    if (seq !== sesSeq) return; // 丢弃过期响应 (快速切页/翻页时旧请求)
    state.sessions.total = data.total;
    const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
    // 页码夹紧 (P2-12): 账号切换/数据变少后旧页码可能越过末页, 回退到末页重拉
    if (state.sessions.page > totalPages) { state.sessions.page = totalPages; return loadSessions(); }
    $("ses-count").textContent = `${t("totalN")} ${fmtInt(data.total)} ${t("sessions")}`;
    if (!data.records.length) {
      body.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text3);padding:20px">${t("noData")}</td></tr>`;
    } else {
      let html = data.records.map((s) => `
        <tr><td class="key-name">${escapeHtml(s.key_name || "—")}</td>
        ${s.session_id
          ? `<td title="${escapeHtml(s.session_id)}">${escapeHtml(shortId(s.session_id))}</td>`
          : `<td class="unassigned">${t("unassigned")}</td>`}
        <td>${fmtDateTime(s.last_at)}</td>
        <td class="num">${fmtTokens(s.uncached_input_tokens)}</td>
        <td class="num">${fmtTokens(s.total_output_tokens)}</td>
        <td class="num">${fmtTokens(s.total_reasoning_tokens)}</td>
        <td class="num">${fmtInt(s.request_count)} / ${fmtTokens(s.total_input_tokens + s.total_output_tokens + s.total_reasoning_tokens)}</td>
        <td class="num">${fmtMoney(s.total_cost_usd)}</td></tr>`).join("");
      // 固定 7 行, 不足补空行
      if (data.records.length < PAGE_SIZE) {
        html += ('<tr>' + '<td>&nbsp;</td>'.repeat(8) + '</tr>').repeat(PAGE_SIZE - data.records.length);
      }
      body.innerHTML = html;
    }
    $("ses-pager").textContent = `${t("pageOf")} ${state.sessions.page} ${t("ofPages")} ${totalPages}`;
    $("ses-prev").disabled = state.sessions.page <= 1;
    $("ses-next").disabled = state.sessions.page >= totalPages;
  } catch (e) {
    if (seq === sesSeq) body.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--red);padding:20px">${t("loadFailed")}: ${escapeHtml(e.message)}</td></tr>`;
  }
}
function shortId(id) {
  const s = String(id || "");
  // 会话 ID 较长时省略中间, 保留头尾便于区分
  if (s.length <= 24) return s;
  const head = s.slice(0, 10);
  const tail = s.slice(-6);
  return `${head}…${tail}`;
}
/* ---------------- 使用记录 ---------------- */
let recSeq = 0;
async function loadRecords() {
  const seq = ++recSeq;
  const body = $("records-body");
  try {
    const q = new URLSearchParams({ page: state.records.page, page_size: PAGE_SIZE });
    if (state.records.model) q.set("model", state.records.model);
    const data = await api(`/api/usage/records?${q}`);
    if (seq !== recSeq) return; // 丢弃过期响应 (快速切页/翻页时旧请求)
    state.records.total = data.total;
    const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
    // 页码夹紧 (P2-12): 账号切换/数据变少后旧页码可能越过末页, 回退到末页重拉
    if (state.records.page > totalPages) { state.records.page = totalPages; return loadRecords(); }
    const sel = $("rec-model-filter");
    sel.innerHTML = '<option value="">' + t("allModels") + '</option>' + data.models.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join("");
    sel.value = state.records.model;
    if (state.records.model && sel.value !== state.records.model) {
      // 旧筛选模型已不在新选项里 (切账号/数据变化): 清筛选重拉, 否则下拉空白但列表仍被过滤 (P2-12)
      state.records.model = "";
      state.records.page = 1;
      sel.value = "";
      return loadRecords();
    }
    $("rec-count").textContent = `${t("totalN")} ${fmtInt(data.total)} ${t("items")}`;
    if (!data.records.length) {
      body.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--text3);padding:24px">${t("noData")}</td></tr>`;
    } else {
      let html = data.records.map((r) => `
        <tr><td class="key-name">${escapeHtml(r.key_name || "—")}</td>
        <td>${fmtDateTime(r.created_at)}</td>
        <td><span class="model-cell">${modelIcon(r.model)}${escapeHtml(r.model)}</span></td>
        <td class="num">${fmtTokens(r.input_tokens)}</td>
        <td class="num">${fmtTokens(r.output_tokens)}</td>
        <td class="num">${fmtTokens(r.reasoning_tokens)}</td>
        <td class="num">${fmtTokens(r.cache_read_tokens)}</td>
        <td class="num">${fmtTokens(r.cache_write_tokens)}</td>
        <td class="num">${fmtMoney(r.cost_usd)}</td></tr>`).join("");
      // 固定 7 行, 不足补空行
      if (data.records.length < PAGE_SIZE) {
        html += ('<tr>' + '<td>&nbsp;</td>'.repeat(9) + '</tr>').repeat(PAGE_SIZE - data.records.length);
      }
      body.innerHTML = html;
    }
    $("rec-pager").textContent = `${t("pageOf")} ${state.records.page} ${t("ofPages")} ${totalPages}`;
    $("pg-prev").disabled = state.records.page <= 1;
    $("pg-next").disabled = state.records.page >= totalPages;
  } catch (e) {
    if (seq === recSeq) body.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--red);padding:24px">${t("loadFailed")}: ${escapeHtml(e.message)}</td></tr>`;
  }
}
/* ---------------- 模型图标 ---------------- */
function modelIcon(m) {
  const s = String(m || "").toLowerCase();
  const base = s.split("-")[0];
  const map = { deepseek: "deepseek", glm: "glm", gpt: "gpt", grok: "grok", kimi: "kimi", meta: "meta", mimo: "mimo", minimax: "minimax", muse: "meta", qwen: "qwen", hy: "hy" };
  // hy2/hy3 等混元系列模型统一使用 hy 图标 (首段非精确 hy 时按前缀匹配)
  let name = map[base];
  if (!name) name = base.startsWith("hy") ? "hy" : "deepseek";
  const dark = document.documentElement.dataset.theme === "dark";
  const themed = dark && ["gpt", "grok", "mimo"].includes(name) ? `${name}-color` : name;
  return `<img src="icons/${themed}.svg" alt="${escapeHtml(m)}" title="${escapeHtml(m)}" style="width:16px;height:16px">`;
}
/* ---------------- 组装 ---------------- */
function renderAll(data) {
  state.data = data;
  if (data.exchange_rate?.usd_cny) state.exchangeRate = data.exchange_rate.usd_cny;
  renderUsageBlocks(data.quota);
  renderSyncErrorBanner(data);
  renderOverview(data.totals);
  const homeVisible = !document.getElementById("page-home").hidden;
  const statsVisible = !document.getElementById("page-stats").hidden;
  // 只重建当前可见页面的图表 (hidden 页面的 canvas 尺寸为 0, 创建会失败)
  if (homeVisible) chartToday(data.today_trend);
  if (statsVisible) {
    renderStatsTotal(data.totals);
    renderDetail6(data.totals);
    chartModel(data.models);
    chartTrend(data.trend);
  }
  const sync = data.sync || {};
  // GOAT (commandcode): 明细仅最近 24h/100 条, 同步状态展示全周期聚合请求数
  const syncCountText = sync.provider === "commandcode" && sync.chart_requests
    ? t("ccSyncCounts").replace("{m}", fmtInt(sync.chart_requests)).replace("{n}", fmtInt(sync.total_records || 0))
    : `${fmtInt(sync.total_records || 0)} ${t("records")}`;
  // 上次同步时间在失败时也是「刚刚」: 必须带上成功/失败状态, 否则看起来像同步成功
  const syncStatus = String(sync.last_sync_status || "");
  const syncAbnormal = data.logged_in && (syncStatus === "error" || syncStatus === "partial");
  let tbSyncText = data.logged_in
    ? `${t("lastSync")} ${fmtRelative(sync.last_sync_at)} · ${syncCountText}`
    : t("notLoggedIn");
  if (syncAbnormal) {
    tbSyncText += ` · ${syncStatus === "partial" ? t("syncPartial") : t("syncError")}`;
  }
  $("tb-sync").textContent = tbSyncText;
  $("tb-sync").classList.toggle("err", syncAbnormal && syncStatus === "error");
  $("tb-sync").classList.toggle("warn", syncAbnormal && syncStatus === "partial");
  $("tb-sync").title = syncAbnormal && sync.last_sync_error ? String(sync.last_sync_error) : "";
  const accLabel = data.account_name || maskWs(data);
  $("tb-login").innerHTML = data.logged_in ? `<b>${t("loggedIn")}</b> · ${escapeHtml(accLabel)}` : t("notLoggedIn");
  $("tb-login").style.color = data.logged_in ? "" : "var(--red)";
  $("tb-login").title = t("userSwitchTip");
  const uc = $("tb-user-count");
  if (uc) {
    uc.hidden = !(Number(data.accounts_logged_in) > 0);
    uc.textContent = String(data.accounts_logged_in ?? 0);  // 仅已登录数 (与列表口径一致)
    uc.title = t("userCountTip");
  }
  const st = data.server_time || "";
  if (st) $("tb-updated").textContent = `${t("updatedAt")} ${st.slice(0, 16).replace("T", " ")}`;
  renderSyncBanner(data.progress);
  renderSettingsSyncProgress(data.progress);
}
function maskWs(data) {
  const ws = data?.quota?.workspace_id || "";
  return ws.length > 12 ? ws.slice(0, 8) + "…" : ws;
}
/* ---------------- 同步 ---------------- */
/* 首页「同步失败」持久错误条: dashboard.sync 每次请求都会返回, 因此在页面上常驻,
   而不只在同步结束那一刻的 toast 里 (用户切页/重开窗口也能看到).
   认证失效且配额块已经单独提示时不再重复, 避免上下两条一模一样的「登录已过期」. */
function renderSyncErrorBanner(data) {
  const el = $("sync-error-banner");
  if (!el) return;
  const sync = data.sync || {};
  const status = String(sync.last_sync_status || "");
  const msg = String(sync.last_sync_error || "");
  const authErr = sync.auth_error === true || isAuthErrorMessage(msg);
  const quotaAuthErr = !!(data.quota && data.quota.success === false
    && (data.quota.auth_error === true || isAuthErrorMessage(data.quota.error)));
  const dismissed = !!state.syncErrorDismissedFor
    && state.syncErrorDismissedFor === String(sync.last_sync_at || "");
  const show = !!data.logged_in && (status === "error" || status === "partial")
    && !dismissed && !(authErr && quotaAuthErr);
  const sig = [sync.last_sync_at, status, msg, authErr, show].join("|");
  if (el.dataset.sig !== sig) {
    el.dataset.sig = sig;
    const label = status === "partial" ? t("syncPartial") : t("syncError");
    const detail = msg ? `：${escapeHtml(msg.slice(0, 200))}` : "";
    el.className = "sync-error-banner " + (status === "partial" ? "warn" : "err");
    el.innerHTML = `<span class="sb-text"><b>${label}</b>${detail}</span>`
      + (authErr ? `<button class="btn btn-sm btn-primary" id="sb-relogin">${t("relogin")}</button>` : "")
      + `<button class="btn btn-sm" id="sb-retry">${t("retry")}</button>`
      + `<button class="btn btn-sm btn-ghost sb-dismiss" id="sb-dismiss" title="${t("dismiss")}">✕</button>`;
    if (authErr) {
      $("sb-relogin").addEventListener("click", () => startLogin("relogin", activeProvider()));
    }
    $("sb-retry").addEventListener("click", () => startSync("incremental", { manual: true }));
    $("sb-dismiss").addEventListener("click", () => {
      state.syncErrorDismissedFor = String(sync.last_sync_at || "");
      el.hidden = true;
    });
  }
  el.hidden = !show;
}
async function startSync(mode, opts = {}) {
  if (opts.manual) state.reloginPrompted = false;  // 用户主动重试: 允许再次弹出登录失效引导
  $("tb-refresh").disabled = true;
  $("btn-full-sync").disabled = true;
  try {
    await api("/api/sync?mode=" + mode, { method: "POST" });
  } catch (e) {
    // 409 = 已有同步在跑 (服务端单飞). 自动全量校准可能持续数分钟, 自动同步定时器
    // 每轮都会撞上这扇门 —— 此时不该弹"同步失败", 静默继续轮询即可.
    if (e && e.status !== 409) toast(e.message || t("syncFailed"), "err");
  }
  pollUntilIdle();
}
function pollUntilIdle() {
  if (state.syncTimer) clearInterval(state.syncTimer);
  let failures = 0;
  state.syncTimer = setInterval(async () => {
    try {
      const st = await api("/api/state");
      failures = 0;
      // 同步中也要把 progress 写回 state.data: 自动同步定时器据此判断"已有同步在跑",
      // 否则长轮次 (全量校准可达数分钟) 每 5 分钟就会被它再打一次 POST (409).
      if (state.data) state.data.progress = st.progress;
      renderSyncBanner(st.progress);
      renderSettingsSyncProgress(st.progress);
      if (!st.progress.running) {
        clearInterval(state.syncTimer); state.syncTimer = null;
        $("tb-refresh").disabled = false;
        $("btn-full-sync").disabled = false;
        // 同步失败必须给用户可见反馈: 旧实现只在结束时静默重拉数据, 首页看起来
        // 像「点了刷新没反应」(失败原因只写进库, 仅设置页可见). 认证失效额外引导重新登录.
        const prog = st.progress || {};
        const detail = String(prog.message || "").slice(0, 200);
        if (prog.phase === "error") {
          toast(`${t("syncFailed")}${detail ? "：" + detail : ""}`, "err");
          if (isAuthErrorMessage(detail)) promptRelogin(detail);
        } else if (prog.phase === "partial") {
          toast(`${t("syncPartial")}${detail ? "：" + detail : ""}`, "warn");
        }
        // 同步刚结束: 数据必然已变, 刷新**当前页**所有数据源 (含 records/热力图/模型趋势),
        // 否则在记录页点"刷新"会看起来毫无反应 (P2-12)
        await refreshCurrentPage({ force: true });
      }
    } catch (e) {
      // 连续失败 3 次 (本地服务异常): 解除按钮禁用并停止轮询, 避免永久卡死
      if (++failures >= 3) {
        clearInterval(state.syncTimer); state.syncTimer = null;
        $("tb-refresh").disabled = false;
        $("btn-full-sync").disabled = false;
      }
    }
  }, 2500);
}
function renderSyncBanner(progress) {
  $("sync-indicator").hidden = !(progress && progress.running);
}
function renderSettingsSyncProgress(progress) {
  if (!progress || !progress.running) {
    $("set-sync-progress-desc").textContent = t("fullSyncDesc");
    $("set-sync-progress-val").textContent = "";
    return;
  }
  const phase = progress.phase === "quota" ? t("syncingQuota") : t("syncing");
  $("set-sync-progress-desc").textContent = `${phase} · ${t("pageOf")} ${progress.page + 1}`;
  $("set-sync-progress-val").textContent = `${t("totalN")} ${fmtInt(progress.inserted)}`;
}
/* ---------------- 账户总览面板 (多账户聚合) ---------------- */
let ovSeq = 0;
let cOvTrendChart = null;
const OV_COLORS = ["#7c5cf6", "#4f8ef7", "#22c55e", "#d97706", "#06b6d4", "#ec4899"];
/* 开关控制侧边栏入口显隐; 关闭时若停留在总览页则退回首页 */
function applyOverviewPanel(show) {
  const btn = document.getElementById("side-overview");
  if (btn) btn.hidden = !show;
  if (!show && state.page === "overview") switchPage("home");
}
async function loadOverview(quiet = false) {
  const seq = ++ovSeq;
  if (!quiet) {
    const sKpi = `<div class="card kpi skeleton"><div class="sk-line w30"></div><div class="sk-line w40 lg"></div><div class="sk-line w50"></div></div>`;
    $("ov-summary-cards").innerHTML = sKpi.repeat(4);
    $("ov-accounts").innerHTML = `<div class="card ov-acc skeleton" style="height:140px"></div>`.repeat(2);
  }
  try {
    const data = await api("/api/accounts/overview");
    if (seq !== ovSeq) return; // 丢弃过期响应 (快速切换页面时旧请求)
    if (data.exchange_rate?.usd_cny) state.exchangeRate = data.exchange_rate.usd_cny;
    renderAccountOverview(data);
    // 已登录账号配额缓存缺失 (后台刷新中), 5s 后静默重拉一次
    const missing = (data.accounts || []).some((a) => a.logged_in && !a.quota);
    clearTimeout(state.ovRetryTimer);
    if (missing) state.ovRetryTimer = setTimeout(() => { if (state.page === "overview") loadOverview(true); }, 5000);
  } catch (e) {
    if (!quiet) toast(e.message || t("loadFailed"), "err");
  }
}
function renderAccountOverview(data) {
  const accounts = (data.accounts || []).map((a, i) => ({ ...a, color: OV_COLORS[i % OV_COLORS.length] }));
  // ---- 顶部汇总: 今日合计 ----
  const sum = accounts.reduce((acc, a) => {
    const tt = a.today || {};
    acc.req += tt.request_count || 0;
    acc.in += tt.total_input_tokens || 0;
    acc.out += tt.total_output_tokens || 0;
    acc.rsn += tt.total_reasoning_tokens || 0;
    acc.cost += tt.total_cost_usd || 0;
    return acc;
  }, { req: 0, in: 0, out: 0, rsn: 0, cost: 0 });
  const cards = [
    { cls: "c-violet", l: t("todayTotalReq"), v: fmtInt(sum.req) },
    { cls: "c-blue", l: t("todayTotalTokens"), v: fmtTokens(sum.in + sum.out + sum.rsn) },
    { cls: "c-cyan", l: t("todayTotalInput"), v: fmtTokens(sum.in) },
    { cls: "c-amber", l: t("todayTotalCost"), v: fmtMoney(sum.cost) },
  ];
  $("ov-summary-cards").innerHTML = cards.map((c) => `
    <div class="card kpi ${c.cls}"><div class="kpi-l">${c.l}</div><div class="kpi-v">${c.v}</div></div>`).join("");
  // ---- 7 日费用趋势对比 ----
  chartOvTrend(accounts);
  // ---- 账号卡片 ----
  $("ov-accounts").innerHTML = accounts.length
    ? accounts.map((a) => renderAccountCard(a)).join("")
    : `<div class="card ov-acc"><div class="ov-quota-empty">${t("noUsers")}</div></div>`;
}
function renderAccountCard(a) {
  // 配额三窗口: 有缓存时展示, 缓存未就绪 (后台刷新中) 显示占位
  let quotaHtml;
  if (a.quota && a.quota.success && a.quota.windows) {
    quotaHtml = `<div class="ov-quota-grid">${a.quota.windows.map((w) => {
      const used = Number(w.used) || 0;
      const cls = w.label === "5h Rolling" ? "c-rolling" : w.label === "Weekly" ? "c-week" : "c-month";
      return `<div class="ub ${cls} ov-ub">
        <div class="ub-head"><span class="ub-l">${quotaLabel(w.label)}</span><span class="ub-rem">${t("remaining")} ${(Number(w.remaining) || 0).toFixed(0)}%</span></div>
        <div class="ub-bar"><div class="ub-bar-fill" style="width:${used}%"></div></div>
        <div class="ub-meta"><span>${t("used")} ${used.toFixed(0)}%</span><span>${resetText(w)}</span></div>
      </div>`;
    }).join("")}</div>`;
  } else {
    quotaHtml = `<div class="ov-quota-empty">${t("quotaNotReady")}</div>`;
  }
  const tt = a.today || {};
  const spark = sparklineSvg((a.today_trend || []).map((d) => d.input + d.output + d.reasoning), a.color);
  return `<div class="card ov-acc">
    <div class="ov-acc-head">
      <span class="ov-acc-name">${escapeHtml(a.name)}<span class="prov-badge ${a.provider === "commandcode" ? "goat" : ""}">${provTag(a)}</span></span>
      <span class="ov-acc-badges">${a.active ? `<span class="plan-badge">${t("activeAccount")}</span>` : ""}</span>
      <span class="ov-acc-sync">${t("lastSync")} ${fmtRelative(a.last_sync_at)}</span>
    </div>
    ${quotaHtml}
    <div class="tc-grid ov-today">
      <div class="tc"><div class="tc-l">${t("totalRequests")}</div><div class="tc-v">${fmtInt(tt.request_count)}</div></div>
      <div class="tc"><div class="tc-l">${t("input")}</div><div class="tc-v">${fmtTokens(tt.total_input_tokens)}</div></div>
      <div class="tc"><div class="tc-l">${t("output")}</div><div class="tc-v">${fmtTokens(tt.total_output_tokens)}</div></div>
      <div class="tc"><div class="tc-l">${t("colReasoning")}</div><div class="tc-v">${fmtTokens(tt.total_reasoning_tokens)}</div></div>
      <div class="tc"><div class="tc-l">${t("colCost")}</div><div class="tc-v">${fmtMoney(tt.total_cost_usd)}</div></div>
      <div class="tc"><div class="tc-l">${t("todayTrend")}</div><div class="tc-v ov-spark">${spark}</div></div>
    </div>
  </div>`;
}
/* 24h 迷你趋势: 纯 SVG 折线 (无 Chart 实例, 轻量随卡片渲染) */
function sparklineSvg(values, color) {
  const w = 120, h = 30, n = values.length;
  if (!n) return `<svg viewBox="0 0 ${w} ${h}" class="spark"></svg>`;
  const max = Math.max(...values, 1);
  const step = n > 1 ? w / (n - 1) : w;
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`);
  return `<svg viewBox="0 0 ${w} ${h}" class="spark" preserveAspectRatio="none">
    <polyline points="${pts.join(" ")}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>
    <polyline points="0,${h} ${pts.join(" ")} ${w},${h}" fill="${color}" opacity="0.12" stroke="none"/>
  </svg>`;
}
/* 7 日费用对比: 全部账号合计为 总费用/请求/Token 三条线, 与用量趋势样式一致 */
function chartOvTrend(accounts) {
  const canvas = $("ov-trend-chart");
  if (!canvas) return;
  if (cOvTrendChart) { cOvTrendChart.destroy(); cOvTrendChart = null; }
  const dated = accounts.filter((a) => (a.daily7 || []).length);
  if (!dated.length) return;
  const dateSet = new Set();
  dated.forEach((a) => a.daily7.forEach((d) => dateSet.add(d.date)));
  const labels = [...dateSet].sort();
  // 全部账号合计: 每日 总费用 / 请求数 / Token 总数 (输入+输出+推理)
  const costSum = {}, reqSum = {}, tokSum = {};
  dated.forEach((a) => a.daily7.forEach((d) => {
    costSum[d.date] = (costSum[d.date] || 0) + (d.total_cost_usd || 0);
    reqSum[d.date] = (reqSum[d.date] || 0) + (d.request_count || 0);
    tokSum[d.date] = (tokSum[d.date] || 0) + (d.total_input_tokens || 0) + (d.total_output_tokens || 0) + (d.total_reasoning_tokens || 0);
  }));
  const costData = labels.map((dt) => costSum[dt] || 0);
  const reqData = labels.map((dt) => reqSum[dt] || 0);
  const tokData = labels.map((dt) => tokSum[dt] || 0);
  cOvTrendChart = new Chart(canvas, {
    type: "line",
    data: {
      labels,
      datasets: [
        { label: t("totalCost"), data: costData, borderColor: COLOR.input, borderWidth: 2, pointRadius: 1.5, tension: 0.3, yAxisID: "y" },
        { label: t("totalRequests"), data: reqData, borderColor: COLOR.output, borderWidth: 2, pointRadius: 1.5, tension: 0.3, borderDash: [4, 3], yAxisID: "y1" },
        { label: t("totalTokens"), data: tokData, borderColor: COLOR.reasoning, borderWidth: 2, pointRadius: 1.5, tension: 0.3, borderDash: [4, 3], yAxisID: "y2" },
      ],
    },
    options: {
      responsive: false, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 }, color: cssVar("--text2") } },
        tooltip: { callbacks: { label: (it) => it.dataset.label === t("totalRequests") ? ` ${it.dataset.label}: ${fmtInt(it.parsed.y)}` : it.dataset.label === t("totalTokens") ? ` ${it.dataset.label}: ${fmtTokens(it.parsed.y)}` : ` ${it.dataset.label}: ${fmtMoney(it.parsed.y)}` } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: cssVar("--text3"), font: { size: 10 }, maxTicksLimit: 7 } },
        y: { position: "left", grid: { color: cssVar("--grid") }, ticks: { color: cssVar("--text3"), font: { size: 10 }, callback: (v) => fmtMoney(v) } },
        y1: { position: "right", grid: { display: false }, ticks: { color: cssVar("--text3"), font: { size: 10 } } },
        y2: { position: "right", display: false },  // 总 Token 独立隐藏轴 (与用量趋势一致)
      },
    },
  });
  cOvTrendChart.resize();
}
/* ---------------- 设置页 ---------------- */
async function renderSettings() {
  try {
    const st = await api("/api/state");
    const stSync = st.sync || {};
    const stSyncCounts = stSync.provider === "commandcode" && stSync.chart_requests
      ? t("ccSyncCounts").replace("{m}", fmtInt(stSync.chart_requests)).replace("{n}", fmtInt(stSync.total_records || 0))
      : `${t("totalN")} ${fmtInt(stSync.total_records || 0)} ${t("items")}`;
    // 同步状态此前直接显示服务端枚举 ok/error/partial (英文原文), 现映射为 i18n;
    // 失败时把 last_sync_error 一并展示, 否则用户只看到「(error)」不知道原因 (P3-14)
    const syncStatus = syncStatusText(stSync.last_sync_status);
    const syncErr = stSync.last_sync_error ? ` · ${String(stSync.last_sync_error).slice(0, 160)}` : "";
    $("set-sync-info").textContent = stSync.last_sync_at
      ? `${t("lastSync")} ${fmtDateTime(stSync.last_sync_at)}${syncStatus ? ` (${syncStatus})` : ""} · ${stSyncCounts}${syncErr}`
      : t("never");
    $("set-datadir").textContent = st.datadir || "—";
    const settings = await api("/api/settings");
    state.settings = settings;
    syncSettingsPills();
    setIconStyleLocal(settings.icon_style || "blue");
  $("set-auto-sync").checked = settings.auto_sync !== false;
  // 开机自启仅 mac 打包版展示 (LaunchAgent 实现)
  const macApp = isMac() && window.pywebview !== undefined;
  $("row-autostart").hidden = !macApp;
  if (macApp) $("set-autostart").checked = settings.autostart === true;
  $("set-overview-panel").checked = settings.show_accounts_panel === true;
  $("set-chart-anim").checked = settings.chart_animation === true;
  $("set-peak-split").checked = settings.ds_peak_split === true;
    await fetchAccounts();  // 账户列表 (失败不阻塞其他设置渲染)
  } catch (e) { toast(e.message || t("loadFailed"), "err"); }
}
function syncSettingsPills() {
  const s = state.settings;
  document.querySelectorAll("#set-interval-pills .pill").forEach((b) => b.classList.toggle("active", Number(b.dataset.v) === Number(s.sync_interval_sec)));
  document.querySelectorAll("#set-window-pills .pill").forEach((b) => b.classList.toggle("active", (s.window_days == null ? "all" : String(s.window_days)) === b.dataset.v));
}
/* ---------------- 多用户: 顶栏切换器 ---------------- */
/* 登录流程期间的账户变化监视: 登录窗是独立窗口, 成功后的跨窗口通知
   (load_url 同URL跳过 / evaluate_js 时序) 均不可靠, 用短轮询兜底保证
   账户列表/顶栏计数即时刷新. 5 分钟无变化自动停止. */
let loginWatchTimer = null;
/* 统一登录入口: mode = add (新增账号) / relogin (重登当前); provider = opencode / commandcode */
async function startLogin(mode, provider) {
  startLoginWatch();
  const prov = provider === "commandcode" ? "commandcode" : "opencode";
  const a = await pywebviewApi();
  if (a && a.open_login) { a.open_login(mode, prov); return; }
  try {  // 浏览器环境兜底
    const body = JSON.stringify({ provider: prov });
    const url = mode === "add" ? "/api/accounts/add" : "/api/relogin?provider=" + prov;
    await api(url, { method: "POST", body: mode === "add" ? body : "{}" });
    toast(prov === "commandcode" ? t("goatLoginNote") : t("loginNote"));
  } catch (e) { toast(e.message || t("loadFailed"), "err"); }
}
/* 登录对话框 (opencode / commandcode 通用): 内置登录窗 / 系统浏览器打开 /
   手动粘贴会话 Cookie (内置 WebView 白屏或被 Cloudflare 质询时的兜底) */
function showLoginDialog(mode, provider) {
  const prov = provider === "commandcode" ? "commandcode" : "opencode";
  const overlay = $("modal-overlay");
  const prevFocus = document.activeElement;
  $("modal-title").textContent =
    prov === "commandcode" ? t("addGoatUser") : t("loginDialogTitleOpencode");
  $("modal-message").innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;margin:6px 0 4px">
      <button class="btn" id="goat-win" style="width:100%">${t("goatLoginWin")}</button>
      <button class="btn" id="goat-ext" style="width:100%">${t("loginExternalBtn")}</button>
      <div style="font-size:12px;color:var(--text3);text-align:center">${t("goatLoginOr")}</div>
      <div style="font-size:12px;color:var(--text3)">${t("loginExternalTip")}</div>
      <textarea id="goat-cookie" rows="3" placeholder="${t("goatCookiePh")}" style="width:100%;box-sizing:border-box;font-size:12px;font-family:ui-monospace,monospace"></textarea>
      <button class="btn btn-primary" id="goat-paste" style="width:100%">${t("goatLoginPaste")}</button>
    </div>`;
  const icon = $("modal-icon");
  icon.className = "modal-icon";
  icon.textContent = prov === "commandcode" ? "🐐" : "📊";
  $("modal-ok").hidden = true;
  $("modal-cancel").hidden = false;
  $("modal-cancel").textContent = t("cancel");
  overlay.hidden = false;
  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    overlay.hidden = true;
    $("modal-cancel").onclick = null;
    $("modal-ok").hidden = false;
    document.removeEventListener("keydown", onKey);
    restoreFocus(prevFocus);
  };
  // 与 showModal 一致: Esc 关闭 + Tab 焦点循环 (此前登录弹窗只能点取消, 键盘用户被困)
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); cleanup(); return; }
    if (e.key === "Tab") trapModalTab(e, overlay);
  };
  document.addEventListener("keydown", onKey);
  $("modal-cancel").onclick = cleanup;
  ($("goat-win") || overlay).focus();
  $("goat-win").onclick = async () => {
    cleanup();
    await startLogin(mode, prov);
  };
  $("goat-ext").onclick = async () => {
    // 系统浏览器兜底: 不关对话框, 方便登录后回来粘贴 Cookie
    const a = await pywebviewApi();
    if (a && a.open_login_external) {
      const ok = await a.open_login_external(prov);
      if (!ok) toast(t("loadFailed"), "err");
    } else {
      // 浏览器环境兜底: 直接新窗口打开登录页 (旧 auth.opencode.ai/authorize
      // 已随 2026-09 控制台改版下线, 统一走 /console/login)
      window.open(prov === "commandcode" ? "https://commandcode.ai/signin"
        : "https://opencode.ai/console/login", "_blank");
    }
  };
  $("goat-paste").onclick = async () => {
    const token = $("goat-cookie").value.trim();
    if (!token) { toast(t("goatCookieEmpty"), "err"); return; }
    $("goat-paste").disabled = true;
    try {
      startLoginWatch();
      const r = await api("/api/accounts/add-token", {
        method: "POST", body: JSON.stringify({ token, provider: prov }),
      });
      cleanup();
      toast(t("switchedAccount"));
      onAccountChanged();  // 新增账号并切换: 复用账号变化统一失效点 (P2-12)
    } catch (e) {
      toast(e.message || t("loadFailed"), "err");
      $("goat-paste").disabled = false;
    }
  };
}
/* 兼容旧入口: GOAT 添加账号对话框 */
function showGoatLoginDialog() {
  showLoginDialog("add", "commandcode");
}
function startLoginWatch() {
  stopLoginWatch();
  let baseline = "";
  let baselineReady = false;
  let polls = 0;
  const startedAt = Date.now();
  const poll = async () => {
    if (Date.now() - startedAt > 5 * 60 * 1000) { stopLoginWatch(); return; }
    polls++;
    try {
      const r = await api("/api/accounts");
      const sig = JSON.stringify((r.accounts || []).map((a) => [a.id, a.has_token, a.name])) + "|" + r.active_id;
      if (!baselineReady) {
        // 首个成功响应才采基线; 若请求一直失败, 基线可能在登录完成后才采到,
        // 之后 sig===baseline 永远成立 → 漏检. 5 次未就绪就强制刷一次兜底.
        baseline = sig; baselineReady = true; return;
      }
      if (sig !== baseline) {
        stopLoginWatch();
        onAccountChanged();  // 登录窗口已改变账号: 统一失效点清缓存 + 刷新当前页 (P2-12)
      }
    } catch (e) {
      if (!baselineReady && polls >= 5) {
        polls = 0;
        refreshCurrentPage({ force: true });
      }
    }
  };
  poll();
  loginWatchTimer = setInterval(poll, 2000);
}
function stopLoginWatch() {
  if (loginWatchTimer) { clearInterval(loginWatchTimer); loginWatchTimer = null; }
}
/* 分页上限: 按后端返回的 total 与 PAGE_SIZE 推算, 防连点越过末页出空表 */
function recPageMax() { return Math.max(1, Math.ceil((state.records.total || 0) / PAGE_SIZE)); }
function sesPageMax() { return Math.max(1, Math.ceil((state.sessions.total || 0) / PAGE_SIZE)); }
/* 切号/删除/退出后复位记录页筛选与页码: 新账号可能没有旧筛选的模型, 且旧页码可能越界 */
function resetRecordFilters() {
  state.records.page = 1;
  state.records.model = "";
  state.sessions.page = 1;
  state.excludedModels.clear();  // 新账号模型集不同: 旧的排除项一并清掉
}
/* 数据变化 (同步完成/导入备份/按范围清理) 后刷新当前页的**所有**数据源.
   此前这些入口只强刷 dashboard, 导致记录页点「刷新」表格不动、统计页热力图/模型趋势
   不更新 (P2-12). 与 switchPage 的映射保持一致, 避免两处漂移. */
function refreshCurrentPage({ force = false } = {}) {
  // 顶栏 (上次同步/条数/账号名/登录态) 由 dashboard 渲染, 任何页面都需要刷新它 ——
  // 否则在记录页点「刷新」顶栏时间也是旧的 (旧实现只在 home/stats 页刷 dashboard)
  loadDashboard(false, force);
  if (state.page === "stats") {  // 两个独立端点: 不随 dashboard 刷新
    loadHeatmap().catch(() => {});
    loadModelTrend().catch(() => {});
  }
  if (state.page === "records") { loadSessions().catch(() => {}); loadRecords().catch(() => {}); }
  if (state.page === "overview") loadOverview(true).catch(() => {});
  if (state.page === "settings") renderSettings();
}
/* 账号变化 (切号/登录成功/登录监视/粘贴 token/退出/删号/导入备份) 的**单一失效点** (P2-12).
   客户端有大量 per-account 状态: records/sessions 筛选与页码、excludedModels、
   热力图/模型趋势缓存、dashboard 5s 复用表、已渲染标记. 以前每个入口各自手写
   "刷新哪些块", 交集不完整 (统计页顶栏切号后热力图/模型趋势仍是旧账号). 统一收口于此.
   注: 不在这里销毁 dashboard 图表实例 —— refreshCurrentPage 的 force 重拉会用新数据
   重建图表, 保留旧图到响应返回可避免闪空; 热力图是独立端点, 先清成占位防残留旧格子. */
function onAccountChanged() {
  resetRecordFilters();
  heatmapDays = [];
  modelTrendData = null;
  dashCache.clear();
  dashRendered = { page: "", key: "", gen: -1 };
  renderGen += 1;
  // 账号变化/登录成功: 重新允许登录失效引导, 旧的「忽略同步错误」也一并复位
  state.reloginPrompted = false;
  state.syncErrorDismissedFor = "";
  renderHeatmap();  // heatmapDays 已清空 → 占位"暂无历史数据", 不残留旧账号格子
  refreshCurrentPage({ force: true });
}
let menuSeq = 0;  // 用户菜单开关序号: 丢弃迟到的过期 /api/accounts 响应
async function toggleUserMenu(force) {
  const menu = $("user-menu");
  if (!menu) return;
  const show = force !== undefined ? force : menu.hidden;
  const seq = ++menuSeq;  // 关闭也递增: 使在途的打开请求响应后自知过期
  if (!show) { menu.hidden = true; return; }
  try {
    const r = await api("/api/accounts");
    if (seq !== menuSeq) return;  // 期间被关闭/重开: 丢弃过期响应 (防菜单幽灵弹出)
    renderUserMenu((r.accounts || []).filter((a) => a.has_token), r.active_id);
    menu.hidden = false;
  } catch (e) { toast(t("loadFailed"), "err"); }
}
function provTag(a) {
  return (a.provider === "commandcode") ? t("provTagGoat") : t("provTagOpencode");
}
function provLabel(a) {
  return (a.provider === "commandcode") ? t("provGoat") : t("provOpencode");
}
function renderUserMenu(accounts, activeId) {
  const menu = $("user-menu");
  // 菜单项用 <button> 而非 <div>: 键盘可 Tab 聚焦 + Enter/Space 触发 (P3-15)
  menu.innerHTML = (accounts.length ? accounts.map((a) => `
    <button type="button" class="um-item" data-id="${a.id}">
      <span class="um-check">${a.id === activeId ? "✓" : ""}</span>
      <span class="um-meta">
        <span class="um-name">${escapeHtml(a.name)} <span class="prov-badge ${a.provider === "commandcode" ? "goat" : ""}">${provTag(a)}</span>${a.auth_error ? `<span class="prov-badge expired">${t("loginExpiredBadge")}</span>` : ""}</span>
        <span class="um-ws">${a.provider === "commandcode" ? escapeHtml(provLabel(a)) : escapeHtml(a.workspace_id || "—")}${a.has_token ? "" : " · " + t("notLoggedIn")}</span>
      </span>
    </button>`).join("") : `<div class="um-item um-empty">${t("noUsers")}</div>`) +
    `<button type="button" class="um-item um-manage" id="um-manage"><span class="um-check">⚙</span><span class="um-meta"><span class="um-name">${t("setUsers")}</span></span></button>`;
  menu.querySelectorAll(".um-item[data-id]").forEach((el) => {
    el.addEventListener("click", async () => {
      const id = Number(el.dataset.id);
      toggleUserMenu(false);
      if (id === activeId) return;
      try {
        await api("/api/accounts/switch", { method: "POST", body: JSON.stringify({ id }) });
        toast(t("switchedAccount"));
        onAccountChanged();  // 切号统一失效点: 清筛选/排除集/独立缓存 + 按当前页刷新 (P2-12)
      } catch (e) { toast(e.message || t("loadFailed"), "err"); }
    });
  });
  const mg = $("um-manage");
  if (mg) mg.addEventListener("click", () => { toggleUserMenu(false); switchPage("settings"); });
}
/* ---------------- 多用户: 设置页列表 ---------------- */
async function fetchAccounts() {
  const r = await api("/api/accounts");
  renderUsersList(r.accounts || [], r.active_id);
}
function renderUsersList(accounts, activeId) {
  const box = $("users-list");
  if (!box) return;
  const users = (accounts || []).filter((a) => a.has_token);  // 未登录行不展示 (退出即移除语义)
  if (!users.length) {
    box.innerHTML = `<div class="hint" style="padding:12px 16px">${t("noUsers")}</div>`;
    return;
  }
  box.innerHTML = users.map((a) => {
    const isActive = a.id === activeId;
    // 非活跃且凭证过期: 也给「重新登录」入口 (点击后先切换再打开登录窗, 见
    // onUserRowAction —— open_login 的重登目标固定是活跃账号)
    const actions = isActive
      ? `<button class="btn" data-act="relogin">${t("relogin")}</button>
         <button class="btn" data-act="rename">${t("renameBtn")}</button>
         <button class="btn btn-danger" data-act="logout">${t("logout")}</button>`
      : `<button class="btn" data-act="switch">${t("switchTo")}</button>
         ${a.auth_error ? `<button class="btn" data-act="relogin">${t("relogin")}</button>` : ""}
         <button class="btn" data-act="rename">${t("renameBtn")}</button>
         <button class="btn btn-danger" data-act="delete">${t("deleteUser")}</button>`;
    return `
    <div class="user-row${isActive ? " active" : ""}" data-id="${a.id}">
      <div class="ur-meta">
        <div class="ur-name">${escapeHtml(a.name)}<span class="prov-badge ${a.provider === "commandcode" ? "goat" : ""}">${provTag(a)}</span>${isActive ? `<span class="badge ok ur-badge">${t("currentUserBadge")}</span>` : ""}${a.auth_error ? `<span class="prov-badge expired">${t("loginExpiredBadge")}</span>` : ""}</div>
        <div class="ur-ws${a.auth_error ? " err" : ""}">${a.provider === "commandcode" ? escapeHtml(provLabel(a)) : escapeHtml(a.workspace_id || "—")} · ${a.auth_error ? t("loginExpired") : t("loggedIn")}</div>
      </div>
      <div class="ur-actions">${actions}</div>
    </div>`;
  }).join("");
}
async function onUserRowAction(id, act) {
  if (act === "switch") {
    try {
      await api("/api/accounts/switch", { method: "POST", body: JSON.stringify({ id }) });
      toast(t("switchedAccount"));
      onAccountChanged();  // 切号统一失效点 (P2-12)
    } catch (e) { toast(e.message || t("loadFailed"), "err"); }
    return;
  }
  if (act === "relogin") {
    startLoginWatch();
    const r = await api("/api/accounts").catch(() => ({ accounts: [], active_id: null }));
    const acc = (r.accounts || []).find((x) => x.id === id);
    const prov = (acc && acc.provider === "commandcode") ? "commandcode" : "opencode";
    // open_login("relogin") 写回的是**活跃账号**: 重登非活跃账号时必须先切过去,
    // 否则会弹登录窗但目标仍是另一个账号 (凭证会落到错误的账号上).
    if (r.active_id != null && r.active_id !== id) {
      try {
        await api("/api/accounts/switch", { method: "POST", body: JSON.stringify({ id }) });
        onAccountChanged();  // 切号统一失效点 (P2-12)
      } catch (e) {
        toast(e.message || t("loadFailed"), "err");
        return;
      }
    }
    const a = await pywebviewApi();
    if (a && a.open_login) { a.open_login("relogin", prov); return; }
    try {  // 浏览器兜底
      await api("/api/relogin?provider=" + prov, { method: "POST", body: "{}" });
      toast(t("loginNote"));
    } catch (e) { toast(e.message || t("loadFailed"), "err"); }
    return;
  }
  if (act === "logout") {
    const accounts = (await api("/api/accounts").catch(() => ({ accounts: [] }))).accounts || [];
    const acc = accounts.find((x) => x.id === id);
    showModal({
      title: t("logout"), danger: true,
      message: escapeHtml(t("logoutUserConfirm").replace("{name}", acc ? acc.name : "")),
      okText: t("confirm"),
      onOk: async () => {
        try {
          await api("/api/logout", { method: "POST", body: "{}" });
          toast(t("loggedOut"));
          const r = await api("/api/accounts").catch(() => ({ accounts: [] }));
          onAccountChanged();  // 退出登录: 清 per-account 状态 + 刷新当前页 (P2-12)
          if (!(r.accounts || []).some((x) => x.has_token)) showLoginOverlay(true);  // 全部退出 -> 欢迎页
        } catch (e) { toast(e.message || t("loadFailed"), "err"); }
      },
    });
    return;
  }
  const accounts = (await api("/api/accounts").catch(() => ({ accounts: [] }))).accounts || [];
  const acc = accounts.find((x) => x.id === id);
  if (act === "rename") {
    let renamed = acc ? acc.name : "";
    showModal({
      title: t("renameTitle"),
      message: `<input id="rename-input" class="select" maxlength="50" value="${escapeHtml(renamed)}">`,
      okText: t("save"),
      onOk: async () => {
        try {
          await api("/api/accounts/rename", { method: "POST", body: JSON.stringify({ id, name: renamed }) });
          toast(t("userRenamed"));
          renderSettings().catch(() => {});
          loadDashboard(true, true);  // 账号名变化也要落到顶栏, 绕过复用窗口
          if (state.page === "overview") loadOverview(true).catch(() => {});  // 卡片名称即时更新
        } catch (e) { toast(e.message || t("loadFailed"), "err"); }
      },
    });
    const input = $("rename-input");
    if (input) {
      input.addEventListener("input", () => { renamed = input.value; });
      input.focus();
    }
    return;
  }
  if (act === "delete") {
    showModal({
      title: t("deleteUserTitle"), danger: true,
      message: escapeHtml(t("deleteUserConfirm").replace("{name}", acc ? acc.name : `#${id}`)),
      okText: t("confirm"),
      onOk: async () => {
        try {
          const r = await api("/api/accounts/delete", { method: "POST", body: JSON.stringify({ id }) });
          toast(t("userDeleted"));
          onAccountChanged();  // 删号: 清 per-account 状态 + 刷新当前页 (P2-12)
          if ((r.remaining ?? 1) === 0) showLoginOverlay(true);
        } catch (e) { toast(e.message || t("loadFailed"), "err"); }
      },
    });
  }
}
/* ---------------- 登录状态 ---------------- */
let loginPollTimer = null;
function showLoginOverlay(show) {
  // 遮罩背景不透明, 直接显示即可覆盖页面; 不要隐藏 .app (会连同遮罩一起隐藏)
  $("login-overlay").hidden = !show;
  if (show) {
    // 欢迎页显示时轮询登录状态: 独立登录窗登录成功后自动进入面板
    if (loginPollTimer) clearInterval(loginPollTimer);
    loginPollTimer = setInterval(async () => {
      try {
        const st = await api("/api/state");
        if (st.logged_in) {
          clearInterval(loginPollTimer);
          loginPollTimer = null;
          showLoginOverlay(false);
          onAccountChanged();  // 登录成功: 新账号上线, 统一失效点刷新当前页 (P2-12)
        }
      } catch (e) { /* ignore */ }
    }, 2000);
  } else if (loginPollTimer) {
    clearInterval(loginPollTimer);
    loginPollTimer = null;
  }
}
async function checkState() {
  try {
    const st = await api("/api/state");
    if (!st.logged_in) { showLoginOverlay(true); return; }
    showLoginOverlay(false);
    if (st.progress && st.progress.running) pollUntilIdle();
    await loadDashboard(false, true);  // 启动/状态复核: 强制取服务端真值
  } catch (e) { console.error("state check failed", e); }
}
/* 登录成功通知 (后端 evaluate_js 触发, 见 main.on_login_success):
   就地刷新数据/顶栏/账户列表, 不依赖整页重载 (同 URL load_url 可能被跳过) */
window.gousageOnLoginSuccess = async function () {
  try {
    const st = await api("/api/state");
    if (st.logged_in) showLoginOverlay(false);  // 欢迎页场景: 直接进入面板
  } catch (e) { /* ignore */ }
  onAccountChanged();  // 登录成功回调: 新账号, 统一失效点 (P2-12)
};
/* ---------------- 更新检查 (I5 异步化) ---------------- */
/* 后端 check_update 两来源 × 3 次重试 × 8s 超时最坏 51.2s, 同步 GET 会被 api() 的 15s
   超时提前掐断. 改为「POST 触发 + 1s 轮询」, 上限 90s; 旧服务端 (无 async 端点) 回退
   同步 GET, 并给该请求单独放宽超时到 60s. */
let pendingReleaseUrl = "";  // 最近一次检查返回的 release 页 URL: 下载失败兜底打开它 (I8)
async function checkUpdateAsync() {
  try {
    await api("/api/update/check/async", { method: "POST" });
  } catch (e) {
    // 旧服务端没有 async 端点 (404/405): 回退同步 GET 并放宽超时
    if (e && (e.status === 404 || e.status === 405 || /HTTP (404|405)/.test(String(e.message || "")))) {
      return api("/api/update/check", { timeout: 60000 });
    }
    throw e;
  }
  for (let i = 0; i < 90; i++) {  // 1s × 90 = 90s 上限
    await new Promise((res) => setTimeout(res, 1000));
    const st = await api("/api/update/check/status");
    if (st.state === "done") return st.result || {};
    if (st.state === "error") throw new Error(st.error || t("updateFailed"));
  }
  throw new Error(t("timeout"));
}
/* ---------------- 事件绑定 ---------------- */
function bindEvents() {
  document.querySelectorAll(".side-item").forEach((btn) => btn.addEventListener("click", () => switchPage(btn.dataset.page)));
  // range pill: 连点只发最后一次 (180ms 防抖) —— 每个 range 是不同口径, 5 次连点
  // 以前会打 5 次聚合, 现在只打最后选中的那次
  const reloadRangeDebounced = debounce(() => loadDashboard());
  document.querySelectorAll("#home-pills .pill").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("#home-pills .pill").forEach((x) => x.classList.remove("active"));
    b.classList.add("active"); state.range = b.dataset.r; reloadRangeDebounced();
  }));
  document.querySelectorAll("#stats-pills .pill").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("#stats-pills .pill").forEach((x) => x.classList.remove("active"));
    b.classList.add("active"); state.statsRange = b.dataset.r; reloadRangeDebounced();
  }));
  $("mr-dim").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    document.querySelectorAll("#mr-dim button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active"); state.modelDim = b.dataset.dim;
    if (state.data) chartModel(state.data.models);
  });
  // 今日趋势口径切换 (含/不含缓存): 用缓存数据重渲染, 不重拉
  $("tt-mode").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    document.querySelectorAll("#tt-mode button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active"); state.ttMode = b.dataset.v;
    if (state.data) chartToday(state.data.today_trend);
  });
  // 热力图指标切换: 用缓存数据重渲染, 不重拉
  $("hm-dim").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    document.querySelectorAll("#hm-dim button").forEach((x) => x.classList.remove("active"));
    b.classList.add("active"); state.heatmapDim = b.dataset.dim;
    renderHeatmap();
  });
  // ---- 导出/导入 (v2.2.0b): pywebview 系统对话框选路径, 后端写文件 ----
  async function pickSave(defaultName) {
    const a = await pywebviewApi();
    if (a && a.pick_save_path) return a.pick_save_path(defaultName);
    toast(t("needDesktopApp"), "err");
    return null;
  }
  async function runExport(endpoint, defaultName, doneMsg) {
    const path = await pickSave(defaultName);
    if (!path) return;
    try {
      const r = await api(endpoint, { method: "POST", body: JSON.stringify({ path }) });
      if (r.ok === false) throw new Error(r.error || t("exportFailed"));
      toast(doneMsg.includes("%1")
        ? doneMsg.replace("%1", fmtInt(r.rows ?? r.records ?? 0))
        : doneMsg);
    } catch (e) { toast(e.message || t("exportFailed"), "err"); }
  }
  $("btn-export-csv").addEventListener("click", () => runExport("/api/export/csv", "gogauge-export.csv", t("exportDone")));
  $("btn-export-backup").addEventListener("click", () => runExport("/api/backup/export", "gogauge-backup.json.gz", t("exportDone")));
  $("btn-import-backup").addEventListener("click", async () => {
    const a = await pywebviewApi();
    let path = null;
    if (a && a.pick_open_path) path = await a.pick_open_path();
    else { toast(t("needDesktopApp"), "err"); return; }
    if (!path) return;
    try {
      const r = await api("/api/backup/import", { method: "POST", body: JSON.stringify({ path }) });
      if (r.ok === false) throw new Error(r.error || t("exportFailed"));
      toast(t("importDone").replace("%1", fmtInt(r.records_added || 0)));
      onAccountChanged();  // 导入可能新建账号/写明细: 走账号变化统一失效点 (P2-12)
    } catch (e) { toast(e.message || t("exportFailed"), "err"); }
  });
  $("tb-refresh").addEventListener("click", () => startSync("incremental", { manual: true }));
  $("btn-full-sync").addEventListener("click", () => {
    showModal({ title: t("fullSync"), message: t("fullSyncConfirm"), okText: t("startSync"), onOk: () => startSync("full", { manual: true }) });
  });
  // 「按同步范围清理」: 唯一会删除本地存量的入口 (先预演, 再二次确认)
  $("btn-prune").addEventListener("click", async () => {
    let preview;
    try {
      preview = await api("/api/usage/prune");
    } catch (e) {
      toast(t("pruneFailed"), "err");
      return;
    }
    if (preview.window_days == null) { toast(t("pruneNone"), "warn"); return; }
    // I3: 预演同时给出明细/聚合图表两处条数 (旧服务端没有 charts_count 时按 0 兜底)
    const previewCharts = preview.charts_count || 0;
    if (!preview.count && !previewCharts) { toast(t("pruneEmpty")); return; }
    showModal({
      title: t("pruneNow"),
      danger: true,
      message: t("pruneConfirm")
        .replace("%1", preview.window_days)
        .replace("%2", escapeHtml(preview.cutoff || ""))
        .replace("%3", fmtInt(preview.count || 0))
        .replace("%4", fmtInt(previewCharts)),
      okText: t("pruneNow"),
      onOk: async () => {
        try {
          const r = await api("/api/usage/prune", { method: "POST" });
          toast(t("pruneDone")
            .replace("%1", fmtInt(r.deleted || 0))
            .replace("%2", fmtInt(r.deleted_charts || 0)));
          refreshCurrentPage({ force: true });  // 存量变了: 刷新当前页全部数据源 (P2-12)
        } catch (e) {
          toast(t("pruneFailed"), "err");
        }
      },
    });
  });
  $("pg-prev").addEventListener("click", () => { if (state.records.page > 1) { state.records.page--; loadRecords(); } });
  $("pg-next").addEventListener("click", () => { if (recPageMax() >= state.records.page + 1) { state.records.page++; loadRecords(); } });
  $("ses-prev").addEventListener("click", () => { if (state.sessions.page > 1) { state.sessions.page--; loadSessions(); } });
  $("ses-next").addEventListener("click", () => { if (sesPageMax() >= state.sessions.page + 1) { state.sessions.page++; loadSessions(); } });
  $("rec-model-filter").addEventListener("change", (e) => { state.records.model = e.target.value; state.records.page = 1; loadRecords(); });
  // 半自动更新: 后台下载新版本 zip 到 ~/Downloads, 完成后 Finder 定位;
  // 失败兜底打开 Releases 页手动下载.
  async function downloadUpdateFlow(desc) {
    try {
      const start = await api("/api/update/download", { method: "POST" });
      if (start && start.ok === false) throw new Error(start.error || "");
      if (desc) desc.textContent = t("downloading");
      for (let i = 0; i < 120; i++) {  // 1.5s x 120 ≈ 3 分钟上限
        await new Promise((res) => setTimeout(res, 1500));
        const st = await api("/api/update/download/status");
        if (st.state === "done") {
          toast(t("updateReady"));
          if (desc) desc.textContent = `${t("updateReady")}${st.latest ? ` (${st.latest})` : ""}`;
          return;
        }
        if (st.state === "no_update") { toast(t("updateNone")); return; }
        if (st.state === "error" || st.state === "no_asset") throw new Error(st.error || st.state);
      }
      throw new Error(t("timeout"));
    } catch (e) {
      // I8: 下载失败兜底优先打开本次 check 返回的 release_url (服务端只放行本仓库
      // releases URL); 没有该字段时传空 body, 由服务端打开默认 releases 列表页
      const openBody = pendingReleaseUrl ? JSON.stringify({ url: pendingReleaseUrl }) : "{}";
      showModal({
        title: t("downloadFailed"), message: escapeHtml(e.message || ""), okText: t("openReleasePage"),
        onOk: () => { api("/api/update/open", { method: "POST", body: openBody }).catch(() => {}); },
      });
    }
  }
  // 检查更新: 有新版 -> 弹窗 -> 应用内下载 zip 并在 Finder 定位
  $("btn-check-update").addEventListener("click", async () => {
    const btn = $("btn-check-update");
    const desc = $("set-update-desc");
    const prevText = btn.textContent;
    btn.disabled = true;
    btn.textContent = t("checkingUpdate");
    try {
      const r = await checkUpdateAsync();  // I5: 异步触发 + 轮询, 不再被 15s 超时掐断
      if (r.error) throw new Error(r.error);
      pendingReleaseUrl = r.release_url || "";
      if (r.has_update) {
        desc.textContent = `${t("updateFound")} ${r.latest}`;
        showModal({
          title: t("updateFound"),
          // r.latest 来自远端 release tag, 必须转义 (updater 版本尾缀不限制字符)
          message: `<b>${escapeHtml(r.latest)}</b> (${t("currentVersion")} v${r.current})<br><br>${escapeHtml((r.notes || "").slice(0, 300)) || ""}`,
          okText: t("goDownload"),
          onOk: () => { downloadUpdateFlow(desc); },
        });
      } else {
        desc.textContent = `${t("updateNone")} (v${r.current})`;
        toast(t("updateNone"));
      }
    } catch (e) {
      desc.textContent = `${t("updateFailed")}: ${t("checkUpdateDesc")}`;
      showModal({ title: t("updateFailed"), message: escapeHtml(e.message || ""), okText: t("ok") });
    } finally {
      btn.disabled = false;
      btn.textContent = prevText;
    }
  });
  document.querySelectorAll("#set-interval-pills .pill").forEach((b) => b.addEventListener("click", async () => {
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ sync_interval_sec: Number(b.dataset.v) }) });
      state.settings = await api("/api/settings");
      syncSettingsPills(); restartAutoSync(); toast(`${t("syncIntervalSet")} ${b.textContent}`);
    } catch (e) { toast(e.message || t("saveFailed"), "err"); }  // 保存失败不再静默 (P3-16)
  }));
  document.querySelectorAll("#set-window-pills .pill").forEach((b) => b.addEventListener("click", async () => {
    const v = b.dataset.v === "all" ? null : Number(b.dataset.v);
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ window_days: v }) });
      state.settings = await api("/api/settings");
      syncSettingsPills();
      toast(t("syncRangeUpdated"));
    } catch (e) { toast(e.message || t("saveFailed"), "err"); }
  }));
  document.querySelectorAll("#set-theme-pills .pill").forEach((b) => b.addEventListener("click", () => applyDarkMode(b.dataset.v === "dark")));
  $("set-icon-pills").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b || b.dataset.v === state.iconStyle) return;
    if (await applyIconStyle(b.dataset.v, { persist: true })) toast(t("iconStyleSet"));
  });
  document.querySelectorAll("#set-currency-pills .pill").forEach((b) => b.addEventListener("click", () => applyCurrency(b.dataset.v)));
  document.querySelectorAll("#set-lang-pills .pill").forEach((b) => b.addEventListener("click", () => applyLang(b.dataset.v)));
  $("set-auto-sync").addEventListener("change", async (e) => {
    const on = e.target.checked;
    state.settings.auto_sync = on;
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ auto_sync: on }) });
      restartAutoSync();
    } catch (err) {
      // 保存失败: 回滚开关与本地状态, 避免界面与后端不一致 (P3-16)
      e.target.checked = !on;
      state.settings.auto_sync = !on;
      restartAutoSync();
      toast(err.message || t("saveFailed"), "err");
    }
  });
  $("set-autostart").addEventListener("change", async (e) => {
    const on = e.target.checked;
    state.settings.autostart = on;
    try {
      const r = await api("/api/settings", { method: "PUT", body: JSON.stringify({ autostart: on }) });
      if (r && r.autostart_applied === false) toast(t("autostartFail"), "err");
    } catch (err) {
      e.target.checked = !on;
      state.settings.autostart = !on;
      toast(err.message || t("saveFailed"), "err");
    }
  });
  // 账户总览面板开关: 控制侧边栏入口显隐 (关闭时停留在总览页则退回首页)
  $("set-overview-panel").addEventListener("change", async (e) => {
    const on = e.target.checked;
    state.settings.show_accounts_panel = on;
    applyOverviewPanel(on);
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ show_accounts_panel: on }) });
    } catch (err) {
      e.target.checked = !on;
      state.settings.show_accounts_panel = !on;
      applyOverviewPanel(!on);
      toast(err.message || t("saveFailed"), "err");
    }
  });
  // 图表动画开关: 即时生效 — 改 Chart 全局默认后重建可见页图表
  $("set-chart-anim").addEventListener("change", async (e) => {
    const on = e.target.checked;
    state.settings.chart_animation = on;
    applyChartAnimation(on);
    rerenderCharts();
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ chart_animation: on }) });
    } catch (err) {
      e.target.checked = !on;
      state.settings.chart_animation = !on;
      applyChartAnimation(!on);
      rerenderCharts();
      toast(err.message || t("saveFailed"), "err");
    }
  });
  // DeepSeek 峰谷分档: 纯展示口径开关 —— 只重算聚合, 不触碰任何落库数据
  $("set-peak-split").addEventListener("change", async (e) => {
    const on = e.target.checked;
    state.settings.ds_peak_split = on;
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ ds_peak_split: on }) });
    } catch (err) {
      e.target.checked = !on;
      state.settings.ds_peak_split = !on;
      toast(String(err.message || err), "err");
      return;
    }
    toast(t(on ? "peakSplitOn" : "peakSplitOff"));
    // 客户端复用表按「口径」缓存, 模型名集合变了必须整体作废; 统计页的两条独立
    // 端点也随分档口径变化, 由 refreshCurrentPage 一起重拉 (P2-12/P3-13)
    dashCache.clear();
    refreshCurrentPage({ force: true });
  });
  // 账户操作已合并进「OpenCode 账户」卡片内的账号行 (relogin/logout 为行级动作)
  // 多用户: 顶栏切换器 + 设置页账户列表
  $("tb-login").addEventListener("click", () => toggleUserMenu());
  document.addEventListener("click", (e) => {
    const menu = $("user-menu");
    if (menu && !menu.hidden && !e.target.closest(".user-switch")) toggleUserMenu(false);
  });
  // 用户菜单 Esc 关闭 (菜单项现在是 button, 键盘可达; Esc 行为与弹窗一致)
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const menu = $("user-menu");
    if (menu && !menu.hidden) { e.preventDefault(); toggleUserMenu(false); }
  });
  $("btn-add-user").addEventListener("click", () => { showLoginDialog("add", "opencode"); });
  $("btn-add-goat").addEventListener("click", () => { showGoatLoginDialog(); });
  $("btn-login-goat").addEventListener("click", () => { showGoatLoginDialog(); });
  $("users-list").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const row = e.target.closest(".user-row");
    if (!row) return;
    onUserRowAction(Number(row.dataset.id), btn.dataset.act).catch((err) => toast(String(err.message || err), "err"));
  });
  $("btn-login").addEventListener("click", async () => { startLogin("relogin", "opencode"); });
  $("btn-quit-app").addEventListener("click", async () => {
    const a = await pywebviewApi();
    if (a) a.quit();
  });
  bindTitlebar();
}
/* ---------------- 自动同步 ---------------- */
let autoSyncTimer = null;
function restartAutoSync() {
  if (autoSyncTimer) clearInterval(autoSyncTimer);
  if (state.settings.auto_sync === false) return;
  const sec = Math.max(30, Number(state.settings?.sync_interval_sec) || 300) * 1000;
  autoSyncTimer = setInterval(() => {
    // state.data 为 null 时同样视为未登录 (启动停在欢迎页时不打 401 同步, P3-16)
    if (!state.data || state.data.logged_in === false) return;
    const prog = state.data.progress;
    if (!prog || !prog.running) startSync("incremental");
  }, sec);
}
/* ---------------- 图表辅助 ---------------- */
function cssVar(name) {
  return getComputedStyle(document.body).getPropertyValue(name).trim() || "#8a94a8";
}
function rerenderCharts() {
  if (!state.data) return;
  if (!document.getElementById("page-home").hidden) chartToday(state.data.today_trend);
  if (!document.getElementById("page-stats").hidden) {
    chartModel(state.data.models);
    chartTrend(state.data.trend);
  }
}
/* 窗口尺寸变化: 长防抖(250ms)后执行一次轻量 chart.resize()
   (只处理可见页图表 — hidden 页面容器尺寸为 0, resize() 会死循环卡死) */
function safeResize(chart) {
  if (!chart || !chart.canvas) return;
  const box = chart.canvas.parentElement;
  if (box && box.clientWidth > 0 && box.clientHeight > 0) chart.resize();
}
let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!document.getElementById("page-home").hidden) safeResize(cToday);
    if (!document.getElementById("page-stats").hidden) {
      safeResize(cModel);
      safeResize(cModelTrend);
      safeResize(cTrend);
    }
    if (!document.getElementById("page-overview").hidden) safeResize(cOvTrendChart);
    // 视口变了: 隐藏页的图表仍是旧像素尺寸 (responsive:false), 让下一次缓存命中也重建 (P3-13)
    renderGen += 1;
  }, 250);
});
/* ---------------- 启动 ---------------- */
let APP_VERSION = "";  // 后端版本号 (app/__init__.py), 唯一版本源
/* I4: 本地 HTTP token 的获取顺序 (双保险):
   1) URL fragment —— 主路径. main.py 里 dashboard_url = "http://host:port/#<token>",
      fragment 不进 HTTP 请求行/Referer/服务端日志, 取到后立刻 replaceState 清掉;
   2) pywebview js_api get_auth_token() —— 某些 WebView 可能丢弃 fragment 时的兜底.
      该接口只读且只挂主窗口 (登录窗口不挂 js_api), 不会把 token 暴露给外部站点;
   3) 都没有 (dev/浏览器/旧服务端) → 不带 header, 由服务端决定是否要求鉴权.
   注意: get_auth_token() 是异步的 (window.pywebview.api.* 返回 Promise), 且 pywebview
   API 可能在页面脚本之后才注入 — 所以这里等 pywebviewready / 有限超时, 拿不到就继续
   初始化 (下游 401 已有 unauthorized 提示), 绝不因此卡住启动. */
const AUTH_TOKEN_WAIT_MS = 1500;
function waitPywebviewApi(timeoutMs = AUTH_TOKEN_WAIT_MS) {
  return new Promise((resolve) => {
    const current = () => (window.pywebview && window.pywebview.api ? window.pywebview.api : null);
    const api = current();
    if (api) { resolve(api); return; }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener("pywebviewready", onReady);
      clearTimeout(timer);
      resolve(current());
    };
    const onReady = () => finish();
    const timer = setTimeout(finish, timeoutMs);
    window.addEventListener("pywebviewready", onReady);
  });
}
async function resolveAuthToken() {
  let token = "";
  // 1) fragment 主路径
  try {
    const raw = location.hash ? location.hash.slice(1) : "";
    if (raw) token = decodeURIComponent(raw);
  } catch (e) { token = ""; }
  // 2) js_api 兜底 (等待 pywebview 注入 API, 最多 AUTH_TOKEN_WAIT_MS; 非 WebView 下超时后继续)
  if (!token) {
    try {
      const api = (await pywebviewApi()) || (await waitPywebviewApi());
      if (api && typeof api.get_auth_token === "function") {
        const v = await api.get_auth_token();
        if (typeof v === "string") token = v.trim();
      }
    } catch (e) { token = ""; }  // 兜底失败: 继续初始化, 请求会由服务端 401 提示
  }
  if (!token) return;
  state.authToken = token;  // 仅驻内存
  // fragment 用完即清 (不留在地址栏/截图里)
  try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ }
}
async function init() {
  await resolveAuthToken();  // 必须在第一个 api() 之前: 所有 /api 请求都要带 token
  let dark = false, cur = "CNY", l = "zh";
  try {
    dark = localStorage.getItem("gousage-dark") === "1";
    cur = localStorage.getItem("gousage-currency") || "CNY";
    l = localStorage.getItem("gousage-lang") || "zh";
  } catch (e) { /* ignore */ }
  try { const v = await api("/api/version"); APP_VERSION = v.version || ""; } catch (e) { /* ignore */ }
  applyLang(l);
  applyDarkMode(dark);
  applyCurrency(cur);
  bindEvents();
  try { state.settings = await api("/api/settings"); } catch (e) { /* ignore */ }
  syncSettingsPills();
  applyIconStyle(state.settings.icon_style || "blue").catch(() => {});
  $("set-auto-sync").checked = state.settings.auto_sync !== false;
  $("set-overview-panel").checked = state.settings.show_accounts_panel === true;
  $("set-chart-anim").checked = state.settings.chart_animation === true;
  $("set-peak-split").checked = state.settings.ds_peak_split === true;
  applyOverviewPanel(state.settings.show_accounts_panel === true);
  applyChartAnimation(state.settings.chart_animation === true);
  await checkState();
  restartAutoSync();
}
/* 脚本在 </body> 前, 正常 DOM 已就绪; 若将来改为 head/defer 加载也能正确启动.
   init 内部对局部失败都有兜底, 这里再兜住未预期异常, 避免页面停在半初始化状态. */
function startApp() {
  init().catch((e) => console.error("init failed", e));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startApp, { once: true });
else startApp();
