package io.github.yphyphyph.gogauge.data.repository

import androidx.room.withTransaction
import io.github.yphyphyph.gogauge.data.model.AccountInfo
import io.github.yphyphyph.gogauge.data.model.PROVIDER_COMMANDCODE
import io.github.yphyphyph.gogauge.data.model.PROVIDER_OPENCODE
import io.github.yphyphyph.gogauge.data.model.AccountOverview
import io.github.yphyphyph.gogauge.data.model.AccountsOverviewData
import io.github.yphyphyph.gogauge.data.model.DashboardData
import io.github.yphyphyph.gogauge.data.model.ModelTrendData
import io.github.yphyphyph.gogauge.data.model.ModelTrendSeries
import io.github.yphyphyph.gogauge.data.model.PageResult
import io.github.yphyphyph.gogauge.data.model.QuotaResult
import io.github.yphyphyph.gogauge.data.model.QuotaWindow
import io.github.yphyphyph.gogauge.data.model.SessionStat
import io.github.yphyphyph.gogauge.data.model.SyncProgress
import io.github.yphyphyph.gogauge.data.model.SyncState
import io.github.yphyphyph.gogauge.data.model.UsageRecordRow
import io.github.yphyphyph.gogauge.data.remote.AuthException
import io.github.yphyphyph.gogauge.data.remote.CommandCodeApi
import io.github.yphyphyph.gogauge.data.remote.ExchangeApi
import io.github.yphyphyph.gogauge.data.remote.OpenCodeApi
import io.github.yphyphyph.gogauge.data.remote.OpenCodeApiException
import io.github.yphyphyph.gogauge.data.remote.UpdateApi
import io.github.yphyphyph.gogauge.data.remote.UpdateInfo
import io.github.yphyphyph.gogauge.data.db.AppDatabase
import io.github.yphyphyph.gogauge.data.db.ChartDao
import io.github.yphyphyph.gogauge.data.db.MonthlyCycle
import io.github.yphyphyph.gogauge.data.db.QuotaSnapshotEntity
import io.github.yphyphyph.gogauge.data.db.SyncDao
import io.github.yphyphyph.gogauge.data.db.UsageChartEntity
import io.github.yphyphyph.gogauge.data.db.UsageDao
import io.github.yphyphyph.gogauge.data.model.AppSettings
import io.github.yphyphyph.gogauge.util.parseIsoInstant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.time.format.DateTimeFormatter

/**
 * 「按同步范围清理」预演结果 (desktop db.prune_preview 返回体 parity)。
 *
 * @param count 明细记录 (usage_records) 待删条数
 * @param chartsCount GOAT 聚合桶 (usage_charts) 待删条数 — desktop P2-7: charts 是
 *   统计主口径, 只删明细会出现「清理完成但 totals 仍含历史」
 */
data class PrunePreview(
    val windowDays: Int,
    val cutoff: String,
    val count: Int,
    val chartsCount: Int = 0,
) {
    /** 合计待删条数 (UI 文案用)。 */
    val total: Int get() = count + chartsCount
}

/** Sync outcome — mirrors server.py sync_usage return dict. */
data class SyncResult(
    val ok: Boolean,
    val error: String? = null,
    val inserted: Int = 0,
    val pages: Int = 0,
    val partial: Boolean = false,
    val failedPages: Int = 0,
    /**
     * 失败是否值得重试 (仅供 WorkManager 后台任务判断).
     *
     * false 表示永久性失败 —— 未登录、鉴权失效、已有同步在跑等, 重试无意义;
     * true 才是网络抖动一类可恢复错误. 默认 true 以保持"未知错误倾向于重试",
     * 但已知的永久失败路径都会显式置 false.
     */
    val retryable: Boolean = true,
)

/**
 * Dashboard repository — ports of server.py v2.0.0 (多账号同步引擎, 配额按账号分槽缓存)
 * plus db.py aggregations, exposed as a single service to ViewModels.
 *
 * 未显式传 accountId 的接口一律作用于活跃账号 (desktop db 兼容约定).
 */
class DashboardRepository(
    private val db: AppDatabase,
    private val api: OpenCodeApi,
    private val ccApi: CommandCodeApi,
    private val exchangeApi: ExchangeApi,
    private val updateApi: UpdateApi,
) {
    private val usageDao: UsageDao get() = db.usageDao()
    private val syncDao: SyncDao get() = db.syncDao()
    private val chartDao: ChartDao get() = db.chartDao()

    /**
     * quota_snapshots 写入后的回调 — GoGaugeApp 注入, 触发小组件/磁贴/常驻通知刷新。
     * 回调在 IO 协程上下文中执行, 不阻塞配额刷新本身。
     */
    var onSnapshotsChanged: (() -> Unit)? = null

    // ------------------------------------------------------------------
    // Caches (server.py parity — quota 按账号分槽)
    // ------------------------------------------------------------------

    private class QuotaCache {
        @Volatile var at = 0.0
        @Volatile var data: QuotaResult? = null
    }

    /** {account_id: slot} — desktop _quota_cache: dict[int, dict]. */
    private val quotaCache = HashMap<Int, QuotaCache>()
    private val quotaMutex = Mutex()
    private val syncMutex = Mutex()  // 同步单飞守卫: check-then-set 原子化

    /** 防重入: 同一账号同一时刻只允许一个刷新协程 — desktop _quota_refreshing: set[int]. */
    private val quotaRefreshing = mutableSetOf<Int>()
    private val _quota = MutableStateFlow<QuotaResult?>(null)
    val quota: StateFlow<QuotaResult?> = _quota.asStateFlow()

    /**
     * key 显示名称上次成功拉取时刻 (秒) — {account_id: at}.
     * 名称变化极少, 无需每轮增量同步都拉 (desktop KEY_NAMES_REFRESH_SEC parity).
     */
    private val keyNamesFetchedAt = java.util.concurrent.ConcurrentHashMap<Int, Double>()

    companion object {
        /** key 名称缓存刷新周期 — desktop KEY_NAMES_REFRESH_SEC. */
        private const val KEY_NAMES_REFRESH_SEC = 24 * 3600.0

        // ---- 同步引擎参数 (desktop server.py 常量 parity) ----
        /** /request-logs 单页条数上限. */
        private const val OPENCODE_PAGE_LIMIT = 100
        /**
         * 增量同步最多翻页数 — 增量的**自然停止点**是 since 边界/游标耗尽, 页数上限
         * 只防病态服务端。旧值 10 页 (1000 条) 会在"休眠几天后追平缺口"时静默截断:
         * 剩下的旧端缺口因游标已前移而永远不会被增量补上, 只能手动全量同步
         * (用户实测"趋势图两天为 0"的根因)。与全量上限同值 (desktop INCREMENTAL_PAGES)。
         */
        private const val SYNC_INCREMENTAL_PAGES = 1000
        /** 全量同步翻页上限, 防失控 (服务端仅保留 30 天明细). */
        private const val SYNC_MAX_FULL_PAGES = 1000
        /** 单页失败重试次数 (深页偶尔慢/连接被重置). */
        private const val OPENCODE_PAGE_RETRIES = 2
        /** 增量同步回溯 1 小时, 防边界漏记. */
        private const val INCREMENTAL_OVERLAP_MS = 3600_000L
        /**
         * 每账号自动全量校准周期 (天) — 旧版本遗留的缺口 / 服务端迟到记录 / 失败页
         * 残留, 靠定期 full 重扫自愈 (desktop AUTO_FULL_SYNC_DAYS parity)。
         */
        private const val AUTO_FULL_SYNC_DAYS = 7

        /** 一次性维护标记: 旧版 local_date=NULL 回填已完成 (见 backfillLegacyLocalDatesIfNeeded)。 */
        private const val FLAG_LOCAL_DATE_BACKFILL = "maintenance_local_date_backfill_v1"

        /** 热力图窗口 (18 周)。 */
        private const val HEATMAP_DAYS = 126
    }

    private class ExchangeCache {
        @Volatile var at = 0.0
        @Volatile var usdCny = 7.2
    }
    private val exchangeCache = ExchangeCache()
    private val exchangeMutex = Mutex()
    private val EXCHANGE_TTL = 6 * 3600.0
    private val QUOTA_CACHE_TTL = 30.0

    // ------------------------------------------------------------------
    // Sync state (server.py _sync_state parity)
    // ------------------------------------------------------------------

    private val _progress = MutableStateFlow(SyncProgress())
    val progress: StateFlow<SyncProgress> = _progress.asStateFlow()

    private fun setProgress(transform: (SyncProgress) -> SyncProgress) {
        _progress.value = transform(_progress.value)
    }

    // ------------------------------------------------------------------
    // Active account helpers
    // ------------------------------------------------------------------

    suspend fun activeAccountId(): Int = syncDao.getActiveAccountId()

    suspend fun accounts(): List<AccountInfo> = syncDao.listAccounts()

    suspend fun countLoggedInAccounts(): Int = syncDao.countLoggedInAccounts()

    suspend fun account(): AccountInfo? = syncDao.getAccount()

    suspend fun switchAccount(accountId: Int): Boolean {
        val ok = syncDao.setActiveAccount(accountId)
        if (ok) _quota.value = null
        return ok
    }

    private fun clearQuotaSlot(accountId: Int) {
        synchronized(quotaCache) { quotaCache.remove(accountId) }
    }

    suspend fun renameAccount(accountId: Int, name: String): Boolean = syncDao.renameAccount(accountId, name)

    /** 返回剩余账号数 (desktop /api/accounts/delete remaining 口径). */
    suspend fun deleteAccount(accountId: Int): Int {
        val remaining = syncDao.deleteAccount(accountId)
        clearQuotaSlot(accountId)  // 账号已删除, 配额缓存一并清除
        db.quotaSnapshotDao().delete(accountId)  // 快照与账号同删, 防小组件显示幽灵余量
        _quota.value = null
        return remaining
    }

    /**
     * 校验凭证可用性 (拉一次配额) — desktop /api/accounts/add-token 的"先校验再落库" parity.
     * 网络异常视为不可用 (不把未验证的凭证写进库; 与桌面 catch 后回 400 同语义).
     */
    suspend fun validateToken(token: String, provider: String): Boolean {
        return try {
            val result = if (provider == PROVIDER_COMMANDCODE) ccApi.fetchQuota(token)
            else api.fetchQuota(token, "Default")
            result.success
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            false
        }
    }

    /** 登录成功按模式落库: add=新建账号(同 provider+token 去重)并切换; relogin=更新活跃账号凭证。 */
    suspend fun loginSuccess(token: String, workspaceHint: String, mode: String, provider: String = PROVIDER_OPENCODE) {        val aid = if (mode == "add") {
            syncDao.addAccount(token, workspaceHint, switch = true, provider = provider)
        } else {
            val current = activeAccountId()
            syncDao.saveToken(token, workspaceHint.trim().ifEmpty { "Default" }, provider)
            current
        }
        // 凭证变更 → 丢弃该账号的配额缓存 (desktop invalidate_quota_cache parity):
        // 否则 TTL (30s) 内仍会读到旧凭证的结果 (通常是 401 失败值), 界面表现为
        // "重新登录成功但配额依旧是空的". 在途刷新写的是被移除的旧缓存对象,
        // 不会污染重建后的新槽.
        if (aid != 0) clearQuotaSlot(aid)
        _quota.value = null
    }

    // ------------------------------------------------------------------
    // Quota refresh (server.py _ensure_quota_async parity, per-account slots)
    // ------------------------------------------------------------------

    /** Refresh active account's quota in the background if cache is stale; non-blocking. */
    fun ensureQuotaAsync(scope: CoroutineScope) {
        scope.launch { ensureQuota() }
    }

    suspend fun ensureQuota() {
        ensureQuotaFor(activeAccountId())
    }

    /**
     * 刷新任意账号 (含非活跃账号) 的配额缓存 — desktop v2.1.0 _ensure_quota_async(aid) parity:
     * 凭证直接从 accounts 表读取, 供账户总览面板使用; 30s 缓存 + 防重入.
     */
    suspend fun ensureQuotaFor(accountId: Int) {
        if (accountId == 0) return
        val now = System.currentTimeMillis() / 1000.0
        val slot = synchronized(quotaCache) { quotaCache[accountId] }
        // 失败也要吃 TTL: 失败路径写入 data = null, 若以 data != null 作为命中条件,
        // 失败的账号会永远绕过缓存 —— 总览页每 5s 重试一次, 每个账号都重新发起
        // 2 次尝试 + 退避的配额请求. 首个 slot 尚不存在时仍照常发起 (slot != null 判定).
        if (slot != null && now - slot.at < QUOTA_CACHE_TTL) {
            // 缓存命中也要把旧值回填给活跃账号: switchAccount 会清空 _quota,
            // 命中 TTL 内刚刷过的槽时不回填会让首页配额空白到 TTL 过期 (A→B→A 来回切)
            if (slot.data != null && accountId == activeAccountId()) _quota.value = slot.data
            return
        }
        quotaMutex.withLock {
            if (accountId in quotaRefreshing) {
                // 已有刷新在飞: 先把缓存中的旧值回填, 避免首页骨架屏等到刷新结束
                val cached = synchronized(quotaCache) { quotaCache[accountId] }?.data
                if (cached != null && accountId == activeAccountId()) _quota.value = cached
                return
            }
            val token = syncDao.getTokenFor(accountId)
            if (token.isEmpty()) return
            quotaRefreshing.add(accountId)
        }
        try {
            // 成功与失败都写 slot 时间戳: 失败时 data 保持 null, 但 at 已更新,
            // 因此 TTL 内不会重复重试 (见 ensureQuotaFor 开头的 slot != null 判定)
            val target = synchronized(quotaCache) { quotaCache.getOrPut(accountId) { QuotaCache() } }
            val token = syncDao.getTokenFor(accountId)
            val hint = syncDao.getWorkspaceHintFor(accountId)
            val provider = syncDao.getAccountProvider(accountId)
            target.data = try {
                if (provider == PROVIDER_COMMANDCODE) ccApi.fetchQuota(token)
                else api.fetchQuota(token, hint)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                android.util.Log.e("GoGauge", "quota refresh failed", e)
                null
            }
            // TTL 从**请求后**计时 (desktop server._fetch_quota_with_cache parity):
            // 取请求前的时刻会让实际有效期变成 TTL + 本次网络耗时, 慢网下配额比
            // 声明的 30s 更久不刷新; 防重入由 quotaRefreshing 在请求期间挡住并发
            target.at = System.currentTimeMillis() / 1000.0
            if (accountId == activeAccountId()) _quota.value = target.data
            // 配额拉取成功后持久化月度窗口的重置时间 (供「本周期」筛选推算周期起点,
            // desktop server._record_cycle_bounds parity); 失败不影响配额返回.
            target.data?.takeIf { it.success }?.windows?.firstOrNull { it.label == "Monthly" }?.let { w ->
                try {
                    db.settingsDao().saveMonthlyReset(accountId, formatResetUtc(w.resetAt))
                } catch (e: Exception) {
                    android.util.Log.w("GoGauge", "saveMonthlyReset failed", e)
                }
            }
            // 真实计费周期起止一律落库 (GOAT subscriptions / Go access.startsAt·endsAt;
            // desktop record_period_bounds parity): 只有「下次重置」时靠 "-30 天" 回推,
            // 而 Go 月度周期按自然月 (实测 31 天) —— 回推得到未来起点, 筛选恒为空.
            target.data?.takeIf { it.success }?.let { q ->
                try {
                    db.settingsDao().savePeriodBounds(accountId, q.periodStart, q.periodEnd)
                } catch (e: Exception) {
                    android.util.Log.w("GoGauge", "savePeriodBounds failed", e)
                }
            }
            // 配额拉取成功 → 持久化快照 (小组件/磁贴/常驻通知的数据源) 并通知外部刷新
            target.data?.takeIf { it.success }?.let { q ->
                persistQuotaSnapshot(accountId, provider, q)
            }
            android.util.Log.i(
                "GoGauge",
                "quota refreshed acc=$accountId success=" + (target.data?.success) + " err=" + (target.data?.error),
            )
        } finally {
            // 与 add/in 同锁: quotaRefreshing 是普通 HashSet, remove 在锁外
            // 与锁内的读写构成不安全的并发访问
            quotaMutex.withLock { quotaRefreshing.remove(accountId) }
        }
    }

    /**
     * Quota resetAt (Instant ISO) -> UTC "yyyy-MM-dd HH:mm:ss" —
     * desktop record_monthly_reset 存储格式 parity; 解析失败返回 null (不落库).
     */
    private fun formatResetUtc(resetAt: String): String? {
        val instant = parseIsoInstant(resetAt) ?: return null
        return try {
            java.time.LocalDateTime.ofInstant(instant, java.time.ZoneOffset.UTC)
                .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"))
        } catch (e: Exception) {
            null
        }
    }

    /**
     * 把一次成功的配额结果落成 quota_snapshots 行 (v2.2.0b — 小组件/磁贴数据源)。
     *
     * - 三窗口百分比取 QuotaWindow.used (已用口径, 剩余 = 100 - used);
     * - GOAT 月窗口 unit="$" 且 total 为月池: 月剩余金额 = 月池 × 剩余%;
     * - periodEnd: GOAT 用真实订阅周期终点, opencode 无周期接口, 兜底存月重置时间
     *   (预测"周期剩余天数"与小组件重置倒计时共用)。
     */
    private suspend fun persistQuotaSnapshot(accountId: Int, provider: String, q: QuotaResult) {
        try {
            fun usedPct(label: String) = q.windows.firstOrNull { it.label == label }?.used
            val monthly = q.windows.firstOrNull { it.label == "Monthly" }
            val monthRemaining = monthly?.takeIf { it.unit == "$" && it.total > 0 }
                ?.let { Math.round(it.total * it.remaining / 100.0 * 100) / 100.0 }
            db.quotaSnapshotDao().upsertAll(
                listOf(
                    QuotaSnapshotEntity(
                        accountId = accountId,
                        provider = provider,
                        percent5h = usedPct("5h Rolling"),
                        percentWeek = usedPct("Weekly"),
                        percentMonth = usedPct("Monthly"),
                        reset5h = q.windows.firstOrNull { it.label == "5h Rolling" }?.resetAt?.ifBlank { null },
                        resetWeek = q.windows.firstOrNull { it.label == "Weekly" }?.resetAt?.ifBlank { null },
                        resetMonth = monthly?.resetAt?.ifBlank { null },
                        monthRemainingAmount = monthRemaining,
                        periodStart = q.periodStart,
                        periodEnd = q.periodEnd ?: monthly?.resetAt?.ifBlank { null },
                        updatedAt = Instant.now().toString(),
                    )
                )
            )
            onSnapshotsChanged?.invoke()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            android.util.Log.w("GoGauge", "persistQuotaSnapshot failed", e)
        }
    }

    /**
     * 刷新所有已登录账号的配额并写快照 — 后台同步 (SyncWorker) 成功后调用:
     * 同步引擎只拉明细不拉配额, 不补这一步的话小组件/磁贴在 app 长期退到
     * 后台时会一直显示旧余量。单账号失败不中断其余账号。
     */
    suspend fun refreshAllQuotas() {
        try {
            accounts().filter { it.hasToken }.forEach { ensureQuotaFor(it.id) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            android.util.Log.w("GoGauge", "refreshAllQuotas failed", e)
        }
    }

    private suspend fun usdCny(): Double {
        val now = System.currentTimeMillis() / 1000.0
        if (now - exchangeCache.at < EXCHANGE_TTL) return exchangeCache.usdCny
        return exchangeMutex.withLock {
            if (now - exchangeCache.at < EXCHANGE_TTL) return exchangeCache.usdCny
            try {
                val rate = exchangeApi.fetchUsdCny()
                if (rate > 0) {
                    exchangeCache.usdCny = rate
                    exchangeCache.at = System.currentTimeMillis() / 1000.0
                } else {
                    shortExchangeBackoff()
                }
            } catch (e: Exception) {
                // 失败短退避 (desktop server.py parity): 5 分钟后才允许重试,
                // 而非整个 TTL (6h) —— 一次网络抖动不该让汇率陈旧一下午
                shortExchangeBackoff()
            }
            exchangeCache.usdCny
        }
    }

    /** 汇率拉取失败后的短 TTL: 把时间戳拨到「5 分钟后过期」的位置。 */
    private fun shortExchangeBackoff() {
        exchangeCache.at = System.currentTimeMillis() / 1000.0 - EXCHANGE_TTL + 300.0
    }

    // ------------------------------------------------------------------
    // Dashboard bundle (server.py /api/dashboard parity — 活跃账号视角)
    // ------------------------------------------------------------------

    /**
     * @param excludeModels 排除的模型 (统计页图例交互): totals/daily/trend 按排除后重聚合,
     *   models 恒为全量 (环形图需保留被排除模型以便图例点击加回 — desktop v2.2.0 parity).
     * @param peakSplit 峰谷分档 (desktop v2.2.2): 只有**统计页**传 true —— 首页模型构成
     *   保持整条 (desktop server.py: 首页请求不带 peak_split, 统计页带 peak_split=1).
     */
    suspend fun loadDashboard(
        range: String,
        excludeModels: Set<String> = emptySet(),
        peakSplit: Boolean = false,
    ): DashboardData {
        val aid = activeAccountId()
        val token = syncDao.getTokenFor(aid)
        val quota = if (token.isNotEmpty()) _quota.value else null
        val now = java.time.LocalDateTime.now()
            .format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"))
        // 统计口径: commandcode 且已有聚合数据时走 usage_charts 全周期口径
        // (明细接口仅 24h/100 条, desktop _use_charts_stats parity)
        val chartsFirst = syncDao.getAccountProvider(aid) == PROVIDER_COMMANDCODE && chartDao.chartsReady(aid) != null
        // 「本月」= 当前月度重置周期: commandcode 用真实计费周期, opencode 用
        // 下次重置时间回推 30 天 (desktop monthly_cycle_start parity);
        // 都没有时为 null, DAO 层回退滚动 30 天.
        val cycleStart = if (range == "month") {
            val bounds = db.settingsDao().getPeriodBounds(aid)
            MonthlyCycle.startWithPeriod(
                bounds.first, bounds.second,
                db.settingsDao().getMonthlyReset(aid), System.currentTimeMillis(),
            )
        } else null
        val excluded = excludeModels.filter { it.isNotBlank() }.toSet()
        // Run the independent DB/exchange queries concurrently to cut first-paint latency.
        return coroutineScope {
            val totalsDeferred = async { if (chartsFirst) chartDao.totals(range, aid, cycleStart, excluded) else usageDao.totals(range, aid, cycleStart, excluded) }
            // 首页默认 range 即 today: totals(period) 与 totals("today") 是同一条聚合,
            // 复用结果省一半查询 (desktop 95d177c parity)
            val todayDeferred = if (range == "today") {
                totalsDeferred
            } else {
                async { if (chartsFirst) chartDao.totals("today", aid, excludeModels = excluded) else usageDao.totals("today", aid, excludeModels = excluded) }
            }
            val dailyDeferred = async { if (chartsFirst) chartDao.dailyStats(7, aid, excluded) else usageDao.dailyStats(7, aid, excluded) }
            val trendDeferred = async { if (chartsFirst) chartDao.dailyStats(30, aid, excluded) else usageDao.dailyStats(30, aid, excluded) }
            val todayTrendDeferred = async { if (chartsFirst) chartDao.todayTrend(aid) else usageDao.todayTrend(aid) }
            val modelsDeferred = async {
                if (chartsFirst) chartDao.modelStats(range, aid, cycleStart, peakSplit)
                else usageDao.modelStats(range, aid, cycleStart, peakSplit)
            }
            val syncDeferred = async {
                // GOAT 账号附全周期聚合请求数 (明细接口仅 24h/100 条, desktop parity)
                val st = syncDao.getSyncStateFor(aid)
                if (chartsFirst) st.copy(chartRequests = chartDao.chartsRequests(aid)) else st
            }
            val usdCnyDeferred = async { usdCny() }
            DashboardData(
                loggedIn = token.isNotEmpty(),
                quota = quota,
                totals = totalsDeferred.await(),
                today = todayDeferred.await(),
                daily = dailyDeferred.await(),
                trend = trendDeferred.await(),
                todayTrend = todayTrendDeferred.await(),
                models = modelsDeferred.await(),
                sync = syncDeferred.await(),
                progress = _progress.value,
                range = range,
                usdCny = usdCnyDeferred.await(),
                serverTime = now,
                excluded = excluded,
                peakSplit = peakSplit,
            )
        }
    }

    // ------------------------------------------------------------------
    // Accounts overview (server.py GET /api/accounts/overview parity — v2.1.0)
    // ------------------------------------------------------------------

    /**
     * 账户总览面板数据: 仅返回已登录账号, 聚合各自配额缓存 / 今日合计 / 24h 趋势 / 7 日统计.
     * 配额缺失的账号由调用方先触发后台刷新 (ensureQuotaFor), 本次先返回缓存值.
     */
    suspend fun accountsOverview(): AccountsOverviewData {
        val activeId = activeAccountId()
        val loggedIn = accounts().filter { it.hasToken }
        // 账号之间并发: 原先 map + 内层 coroutineScope 只让单个账号内的 4 条查询并行,
        // 账号本身仍串行, N 个账号就是 N 组查询依次排队
        val list = coroutineScope {
            loggedIn.map { acc ->
                val aid = acc.id
                async {
                    val slot = synchronized(quotaCache) { quotaCache[aid] }
                    // chartsReady 查询必须在 async 内: 放在外面会让 N 个 commandcode
                    // 账号各串行执行一次 SELECT 后才启动各自的并发查询
                    // 与首页同口径: commandcode 且已有聚合数据时走 usage_charts
                    // (明细接口仅 24h/100 条, 直接查明细会让总览显示 0 或偏小;
                    //  desktop db.totals/daily_stats 内部自动路由, 此处手工对齐)
                    val chartsFirst = acc.provider == PROVIDER_COMMANDCODE && chartDao.chartsReady(aid) != null
                    val todayDeferred = async { if (chartsFirst) chartDao.totals("today", aid) else usageDao.totals("today", aid) }
                    val trendDeferred = async { if (chartsFirst) chartDao.todayTrend(aid) else usageDao.todayTrend(aid) }
                    val dailyDeferred = async { if (chartsFirst) chartDao.dailyStats(7, aid) else usageDao.dailyStats(7, aid) }
                    val syncDeferred = async { syncDao.getSyncStateFor(aid) }
                    val syncState = syncDeferred.await()
                    AccountOverview(
                        id = aid,
                        name = acc.name,
                        active = aid == activeId,
                        quota = slot?.data,
                        today = todayDeferred.await(),
                        todayTrend = trendDeferred.await(),
                        daily7 = dailyDeferred.await(),
                        lastSyncAt = syncState.lastSyncAt,
                        lastSyncStatus = syncState.lastSyncStatus,
                    )
                }
            }.awaitAll()
        }
        return AccountsOverviewData(accounts = list, usdCny = usdCny())
    }

    /** 日历热力图数据 (v2.2.0b) — 近 18 周逐日聚合, chartsFirst 口径与统计页一致。 */
    suspend fun heatmapDaily(): List<io.github.yphyphyph.gogauge.data.model.DailyStat> {
        val aid = activeAccountId()
        if (aid == 0) return emptyList()
        return if (syncDao.getAccountProvider(aid) == PROVIDER_COMMANDCODE && chartDao.chartsReady(aid) != null) {
            chartDao.dailyStats(HEATMAP_DAYS, aid)
        } else {
            usageDao.dailyStats(HEATMAP_DAYS, aid)
        }
    }

    /**
     * 模型用量趋势 (v2.2.1a) — 近 N 天「日 × 模型」聚合 (desktop /api/model_trend parity).
     *
     * chartsFirst 口径与统计页一致; 返回全量模型, top 截取与排除过滤由 UI 侧按当前
     * 维度即时完成 (排除是图例点击的交互, 不因此重查). 连续日期补 0: 无记录的天也
     * 占位, 避免堆叠柱 x 轴错位 (与 daily_stats 同一口径).
     */
    suspend fun modelDailyStats(days: Int = 30): ModelTrendData {
        val aid = activeAccountId()
        if (aid == 0) return ModelTrendData(emptyList(), emptyList())
        val clamped = days.coerceIn(1, 365)
        // 峰谷分档恒按设置 (desktop /api/model_trend: peak_split = db.peak_split_enabled());
        // 该图只在统计页出现, 首页模型构成走 loadDashboard 的 models (不受开关影响)
        val peakSplit = db.settingsDao().getSettings().dsPeakSplit
        val rows = if (syncDao.getAccountProvider(aid) == PROVIDER_COMMANDCODE && chartDao.chartsReady(aid) != null) {
            chartDao.modelDailyStatsRows(clamped, aid, peakSplit)
        } else {
            usageDao.modelDailyStatsRows(clamped, aid, peakSplit)
        }
        val today = java.time.LocalDate.now()
        // 恰好 clamped 个连续日期 (今天-clamped+1 … 今天), 与「N 日」文案同源 (I10)
        val dayList = ((clamped - 1) downTo 0).map { today.minusDays(it.toLong()).toString() }
        val idx = dayList.withIndex().associate { (i, d) -> d to i }
        val series = LinkedHashMap<String, Triple<LongArray, LongArray, DoubleArray>>()
        rows.forEach { r ->
            val i = idx[r.date] ?: return@forEach  // 边界外的行 (时区/手工改库): 不参与
            val s = series.getOrPut(r.model) {
                Triple(LongArray(dayList.size), LongArray(dayList.size), DoubleArray(dayList.size))
            }
            s.first[i] += r.input
            s.second[i] += r.output
            s.third[i] += r.costUsd
        }
        return ModelTrendData(
            days = dayList,
            series = series.map { (model, v) ->
                ModelTrendSeries(model, v.first.toList(), v.second.toList(), v.third.toList())
            },
        )
    }

    // ------------------------------------------------------------------
    // Sync engine (server.py v2.0.0 sync_usage parity — 多账号轮询)
    // ------------------------------------------------------------------

    /**
     * 一次性数据修复: 回填旧版 Android (API ≤33) 日期解析失败导致的 local_date=NULL 行。
     *
     * 修代码只让**新数据**正确; 存量行必须回填后才能出现在日期范围统计里 ——
     * 否则旧设备用户升级后统计仍是空的。幂等 (维护标记只在成功后写入, 失败下次再试)。
     */
    suspend fun backfillLegacyLocalDatesIfNeeded() {
        try {
            if (db.settingsDao().getMaintenanceFlag(FLAG_LOCAL_DATE_BACKFILL)) return
            val n = usageDao.backfillNullLocalDates()
            db.settingsDao().setMaintenanceFlag(FLAG_LOCAL_DATE_BACKFILL)
            if (n > 0) android.util.Log.i("GoGauge", "local_date backfill: $n rows fixed")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // 回填失败不阻塞同步; 标记未写, 下次同步重试
            android.util.Log.w("GoGauge", "local_date backfill failed", e)
        }
    }

    suspend fun syncUsage(mode: String): SyncResult {
        // incremental 轮询所有已登录账号; full 仅作用于活跃账号 (desktop parity)
        val targets: List<Pair<Int, String>> = if (mode == "full") {
            val aid = activeAccountId()
            if (aid != 0 && syncDao.getTokenFor(aid).isNotEmpty()) {
                listOf(aid to (account()?.name ?: "#$aid"))
            } else emptyList()
        } else {
            accounts().filter { it.hasToken }.map { it.id to it.name }
        }
        if (targets.isEmpty()) {
            return SyncResult(ok = false, error = "未登录", retryable = false)
        }
        // 旧版存量数据的一次性回填 (幂等, 成功后只读一个标记就返回)
        backfillLegacyLocalDatesIfNeeded()
        // check-then-set 原子化: WorkManager / 前台定时器 / 下拉刷新 / 登录后 fullSync
        // 可能并发进入, 无锁会双同步并互踩进度状态 (desktop 对应有 _sync_lock)
        syncMutex.withLock {
            if (_progress.value.running) {
                // 不是错误: 已有同步在跑, 重试只会继续撞锁
                return SyncResult(ok = false, error = "已有同步任务进行中", retryable = false)
            }
            _progress.value = SyncProgress(running = true, mode = mode, phase = "usage")
        }

        try {
            // 注意: 这段读取必须在 try 内 —— 它位于置位 running 之后, 一旦此处抛异常
            // 或协程在此挂起点被取消 (Activity 销毁 / WorkManager 停止), finally 之外
            // 的异常会让 running 永久为 true, 之后所有同步都返回"已有同步任务进行中",
            // 全局下拉刷新永久转圈, 只能杀进程恢复
            val windowDays = db.settingsDao().getSettings().windowDays

            var totalInserted = 0
            var pages = 0
            val errors = mutableListOf<String>()
            var partial = false

            // 单账号失败不中断整轮 (与桌面端 sync_usage 一致): 否则首个 token 失效
            // 的账号会永久阻塞其后所有账号的后台自动同步
            var anyRetryable = false
            for ((aid, name) in targets) {
                setProgress { it.copy(account = name) }
                // 自动全量校准 (sync-fix 设计规范 §1 E): 增量轮询里距上次成功全量
                // 超过 AUTO_FULL_SYNC_DAYS (或从未全量成功) 的账号, 本轮改跑 full 重扫,
                // 用历史缺口自愈兜底 (旧版本静默截断/失败页残留只有 full 能补回)。
                // 只升级"本轮该账号的执行模式", 对外 mode 取值/进度/结果结构均不变;
                // 用户显式点「全量同步」时 mode 已是 full, 语义不受影响。
                val fullSyncDue = mode != "full" &&
                    db.settingsDao().fullSyncDue(aid, AUTO_FULL_SYNC_DAYS)
                val runMode = SyncPaging.effectiveMode(mode, fullSyncDue)
                val result = syncOneAccount(aid, name, runMode, windowDays)
                // 只有全量完整成功 (ok 且非 partial) 才算一次校准完成, 记下时间供
                // AUTO_FULL_SYNC_DAYS 节流; partial/error 不记, 下一轮继续全量补拉。
                if (runMode == "full" && result.ok && !result.partial) {
                    markFullSyncDoneQuietly(aid)
                }
                totalInserted += result.inserted
                pages += result.pages
                if (!result.ok) {
                    errors.add("[$name] ${result.error ?: "同步失败"}")
                    // 任一账号的失败可恢复 -> 整轮值得重试; 全部为永久性失败才停止
                    if (result.retryable) anyRetryable = true
                }
                if (result.partial) partial = true
            }

            val anyError = errors.joinToString("; ")
            // 全部账号都失败 -> 整体失败. retryable 必须逐账号聚合: 若全为鉴权/未登录
            // 这类永久失败, 置 false 让 WorkManager 停止指数退避重试
            if (errors.size == targets.size) {
                failSync(anyError, anyError)
                return SyncResult(
                    ok = false, error = anyError,
                    inserted = totalInserted, retryable = anyRetryable,
                )
            }
            return if (partial || errors.isNotEmpty()) {
                val msg = if (errors.isNotEmpty()) "部分账号同步异常" else "完成, 但部分页面拉取失败"
                setProgress { it.copy(phase = "done", message = msg) }
                SyncResult(ok = true, partial = true, inserted = totalInserted, pages = pages)
            } else {
                val msg = "同步完成, 新增 $totalInserted 条"
                setProgress { it.copy(phase = "done", message = msg) }
                SyncResult(ok = true, inserted = totalInserted, pages = pages)
            }
        } catch (e: CancellationException) {
            throw e // 结构化并发取消必须穿透, 不能当作同步失败吞掉
        } catch (e: Exception) {
            failSync(e.message ?: "同步失败", e.message)
            // 鉴权失效重试不会自愈 (需重新登录), 其余异常按可恢复处理
            return SyncResult(ok = false, error = e.message, retryable = e !is AuthException)
        } finally {
            setProgress { it.copy(running = false, account = "") }
        }
    }

    /**
     * 同步单个账号的用量记录 (原单账号逻辑, 显式传入账号上下文) —
     * desktop server._sync_one_account parity; commandcode 走独立游标翻页路径。
     */
    private suspend fun syncOneAccount(
        accountId: Int,
        name: String,
        mode: String,
        windowDays: Int?,
    ): SyncResult {
        val token = syncDao.getTokenFor(accountId)
        if (token.isEmpty()) {
            return SyncResult(ok = false, error = "未登录", retryable = false)
        }
        if (syncDao.getAccountProvider(accountId) == PROVIDER_COMMANDCODE) {
            return ccSyncOneAccount(accountId, name, mode, windowDays, token)
        }
        var workspaceId = syncDao.getWorkspaceHintFor(accountId)

        try {
            // ensure workspace id is resolved
            try {
                val resolved = api.resolveWorkspaceId(workspaceId, token)
                if (!workspaceId.startsWith("wrk_")) {
                    workspaceId = resolved
                    syncDao.saveResolvedWorkspace(accountId, resolved, Instant.now().toString())
                }
            } catch (e: AuthException) {
                val msg = "工作区解析失败: ${e.message}"
                syncDao.updateSyncStateAndTotals(accountId, "error", msg, 0, advanceNewest = false)
                setProgress { it.copy(phase = "error", message = msg) }
                // 鉴权失效: 重试不会自愈, 需用户重新登录
                return SyncResult(ok = false, error = e.message, retryable = false)
            } catch (e: OpenCodeApiException) {
                val msg = "工作区解析失败: ${e.message}"
                syncDao.updateSyncStateAndTotals(accountId, "error", msg, 0, advanceNewest = false)
                setProgress { it.copy(phase = "error", message = msg) }
                return SyncResult(ok = false, error = e.message)
            }

            // 新接口 /console/api/request-logs 为游标分页 (按时间倒序), 无法并发跳页,
            // 改为顺序翻页: 每页 100 条, 直到游标耗尽 / 触达同步范围边界 /
            // 触达增量 since 边界 (since 未知时才回退"连续空批"兜底)
            var totalInserted = 0
            val maxPages = if (mode == "full") SYNC_MAX_FULL_PAGES else SYNC_INCREMENTAL_PAGES
            var page = 0
            var cursor: String? = null
            var emptyPages = 0
            // 连续「原始 items 为空」计数: 防御「游标还在但服务端持续返回空页」把
            // 1000 页预算跑满后被误判成 truncated (desktop raw_item_count / Harmony 对齐)
            var emptyRecordPages = 0
            var failedPages = 0
            var pageRetries = 0
            var windowBoundaryReached = false
            var exhausted = false // 游标耗尽 (真正到底), 用于区分"页数上限截断"
            var reachedSince = false // 增量窗口已从最新连续翻到 since 边界 (正确停止点)

            // 增量同步: 只取最新记录之后的一段时间 (重叠 1 小时防边界漏记),
            // 命中不到旧数据就不会去翻历史页, 既快又少请求
            var sinceMs: Long? = null
            if (mode != "full") {
                val stamp = isoToMillis(syncDao.getSyncStateFor(accountId).newestRecordAt)
                if (stamp > 0) {
                    val overlapStart = stamp - INCREMENTAL_OVERLAP_MS
                    if (overlapStart > 0) sinceMs = overlapStart
                }
            }

            while (page < maxPages) {
                setProgress { it.copy(page = page) }
                val usagePage = try {
                    api.fetchUsagePage(
                        token, workspaceId, cursor = cursor,
                        limit = OPENCODE_PAGE_LIMIT, sinceMs = sinceMs,
                    )
                } catch (e: CancellationException) {
                    throw e
                } catch (e: AuthException) {
                    val msg = "[$name] ${e.message}"
                    syncDao.updateSyncStateAndTotals(accountId, "error", msg, totalInserted, advanceNewest = false)
                    setProgress { it.copy(phase = "error", message = msg) }
                    return SyncResult(ok = false, error = e.message, retryable = false)
                } catch (e: Exception) {
                    // 首页即失败 -> 整体报错; 翻页中途失败 -> 同一游标重试, 仍失败保留已入库数据
                    if (page == 0) {
                        val msg = "[$name] ${e.message}"
                        syncDao.updateSyncStateAndTotals(accountId, "error", msg, 0, advanceNewest = false)
                        setProgress { it.copy(phase = "error", message = msg) }
                        return SyncResult(ok = false, error = e.message)
                    }
                    if (pageRetries < OPENCODE_PAGE_RETRIES) {
                        pageRetries++
                        delay(1500L * pageRetries)
                        continue
                    }
                    failedPages++
                    break
                }

                page++
                pageRetries = 0
                val records = usagePage.records
                var inserted = 0

                if (records.isNotEmpty()) {
                    emptyRecordPages = 0
                    // 同步范围: 全量拉取时, 若本页最早记录早于窗口边界 -> 该页保留后停止
                    if (mode == "full" && windowDays != null) {
                        val earliest = records.minOfOrNull { it.createdAt } ?: ""
                        if (earliest.isNotEmpty()) {
                            val et = parseIsoInstant(earliest)
                            if (et != null) {
                                val boundary = Instant.now().minus(windowDays.toLong(), ChronoUnit.DAYS)
                                if (et.isBefore(boundary)) windowBoundaryReached = true
                            }
                        }
                    }
                    // 增量正确停止点: 已从最新连续翻到 since 边界 (本页最早记录 <= since)。
                    // 在此之前即使整页都是已入库记录 (inserted==0) 也必须继续翻 ——
                    // 本地中间的缺口正是靠这段连续翻页补上的。
                    if (SyncPaging.reachedSince(mode, sinceMs, SyncPaging.oldestMillis(records.map { it.createdAt }))) {
                        reachedSince = true
                    }
                    val nowIso = Instant.now().toString()
                    inserted = usageDao.insertUsageRecords(
                        records.map { it.toEntity(nowIso).copy(accountId = accountId) },
                        accountId,
                    )
                    totalInserted += inserted
                    setProgress { it.copy(inserted = totalInserted) }
                } else {
                    // 过滤后 records 为空 ≠ 服务端到底: 一页可能全是 category=api 的
                    // 控制台调用 (parseRequestLogs 已滤掉), 游标与数据都还在。
                    // 只有服务端原始 items 为空才算真正的空页 (desktop raw_item_count
                    // 同构) —— 旧代码按过滤后的空判到底, 连续两页 api 就会在缺口
                    // 中间提前收尾并前移游标, 缺口永久化。
                    if (SyncPaging.isEmptyRawPage(usagePage.rawItemCount)) {
                        emptyRecordPages++
                        if (emptyRecordPages >= 2) {
                            exhausted = true
                            break
                        }
                    } else {
                        emptyRecordPages = 0
                    }
                }

                // 「连续两批 0 新增即停」兜底只在 since 未知 (账号还没有游标) 时使用;
                // since 已知时它会在"已知数据段"被提前触发, 越过缺口后游标前移 ——
                // 这正是自动增量同步漏数据的放大器, 必须让位给 since 边界判定。
                if (mode == "incremental" && sinceMs == null) {
                    if (SyncPaging.isFilteredOnlyPage(records.size, usagePage.rawItemCount)) {
                        // 过滤后的空页 (整页 api-only) 不是「已追平」的证据: 落库 0 条
                        // 只因 category=api 被过滤, 游标后面仍有数据. 必须清零空批计数,
                        // 否则无游标的首轮同步遇到连续两页 api-only 仍会提前收尾.
                        emptyPages = 0
                    } else {
                        emptyPages = SyncPaging.updateEmptyBatches(inserted, emptyPages)
                    }
                }
                val stopOnEmpty = SyncPaging.stopOnEmptyBatches(mode, sinceMs, emptyPages)

                cursor = usagePage.nextCursor
                if (cursor == null) {
                    exhausted = true
                    break // 已到最早一条
                }
                if (windowBoundaryReached) break
                if (reachedSince) break
                if (stopOnEmpty) {
                    exhausted = true // 无游标回退路径已追平, 正常终止
                    break
                }
            }

            // 页数上限截断: 循环因 maxPages 退出, 且游标未耗尽 / 未到窗口 / 未到 since
            // 边界 —— 更早的记录没拉到。必须显式标记 partial 且**不推进**增量游标:
            // 静默写 "ok" 会让下一轮 since 直接越过缺口, 缺口只能手动全量同步才补得回。
            val truncated = SyncPaging.truncated(
                page, maxPages, exhausted, windowBoundaryReached, reachedSince,
            )

            // 同步只按范围取数, 不裁剪本地存量: window_days 是取数范围, 不是保留期
            // (desktop 6995669 同语义: 过期数据由设置页「按同步范围清理」显式删除).
            // 此前每轮同步静默 prune, 用户缩小同步范围后历史记录会被自动删光.

            // 顺带刷新该账号的 key 显示名称缓存 — 多账号合并写入 (key_id 全局唯一),
            // 单账号失败不影响已有缓存. 24h 节流 (desktop KEY_NAMES_REFRESH_SEC parity):
            // 名称变化极少, 原先每轮增量同步都重拉页面 + 整包读改写 settings
            val nowSec = System.currentTimeMillis() / 1000.0
            if (nowSec - (keyNamesFetchedAt[accountId] ?: 0.0) > KEY_NAMES_REFRESH_SEC) {
                try {
                    val names = api.fetchKeyNames(token, workspaceId)
                    if (names.isNotEmpty()) {
                        val merged = HashMap(db.settingsDao().getKeyNames())
                        merged.putAll(names)
                        db.settingsDao().saveKeyNames(merged)
                    }
                    keyNamesFetchedAt[accountId] = nowSec
                } catch (e: Exception) {
                    // 失败也记时间戳: 否则每轮增量同步都重试一次完整网络请求
                    // (24h 节流针对"变化极少"的缓存, 失败重试同样不需要分钟级频率)
                    keyNamesFetchedAt[accountId] = nowSec
                    android.util.Log.w("GoGauge", "fetchKeyNames failed", e)
                }
            }

            if (failedPages > 0) {
                // 翻页中断: 明细不完整 -> partial, 且不推进 newest 游标
                // (下一轮从同一 since 窗口继续补拉, 而不是越过没拉到的那段)
                val msg = SyncPaging.FAILED_PAGES_MESSAGE
                syncDao.updateSyncStateAndTotals(accountId, "partial", msg, totalInserted, advanceNewest = false)
                return SyncResult(ok = true, partial = true, failedPages = failedPages, inserted = totalInserted, pages = page)
            }
            if (truncated) {
                // 页数预算耗尽: 数据不完整 -> partial + 统一文案, 游标不推进
                // (旧实现写 ok 并前移游标, 缺口从此只能手动全量同步补回)
                syncDao.updateSyncStateAndTotals(
                    accountId, "partial", SyncPaging.TRUNCATED_MESSAGE, totalInserted, advanceNewest = false,
                )
                return SyncResult(ok = true, partial = true, inserted = totalInserted, pages = page)
            }
            // ok: 数据完整 (自然停止点到底), 游标可以安全前移
            syncDao.updateSyncStateAndTotals(accountId, "ok", null, totalInserted)
            return SyncResult(ok = true, inserted = totalInserted, pages = page)
        } catch (e: CancellationException) {
            throw e // 协程取消穿透 (WorkManager 停止 / 页面销毁), 不写成 error 同步状态
        } catch (e: Exception) {
            syncDao.updateSyncStateAndTotals(accountId, "error", e.message, 0, advanceNewest = false)
            return SyncResult(ok = false, error = e.message)
        }
    }

    /** ISO / "yyyy-MM-dd HH:mm:ss" 时间串 -> 毫秒 (解析失败返回 0; 增量 since 用). */
    private fun isoToMillis(text: String?): Long {
        if (text.isNullOrBlank()) return 0
        parseIsoInstant(text)?.let { return it.toEpochMilli() }
        return try {
            java.time.LocalDateTime
                .parse(text, java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"))
                .atZone(java.time.ZoneOffset.UTC).toInstant().toEpochMilli()
        } catch (e2: Exception) {
            0L
        }
    }

    private suspend fun failSync(phaseMsg: String, errMsg: String?) {
        setProgress { it.copy(phase = "error", message = phaseMsg) }
    }

    /**
     * 全量同步**完整成功**后记录自动校准时刻 (sync-fix 设计规范 §1 E):
     * settings payload 键 `last_full_sync_at:<aid>`, 供 [AUTO_FULL_SYNC_DAYS] 节流。
     *
     * 写入失败不能反过来把已成功的同步报成失败 (数据已经落库), 只记日志;
     * 标记没写上最多导致下一轮再跑一次全量, 无害。
     */
    private suspend fun markFullSyncDoneQuietly(accountId: Int) {
        try {
            db.settingsDao().markFullSyncDone(accountId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            android.util.Log.w("GoGauge", "markFullSyncDone failed", e)
        }
    }

    /**
     * 同步单个 commandcode 账号 — desktop server._sync_one_cc_account parity:
     * 明细游标翻页 + charts 全周期聚合落库 (无 workspace/key 概念)。
     */
    private suspend fun ccSyncOneAccount(
        accountId: Int,
        name: String,
        mode: String,
        windowDays: Int?,
        token: String,
    ): SyncResult {
        var totalInserted = 0
        var pages = 0
        var cursor: String? = null
        var emptyBatches = 0
        var failed = false
        var windowBoundaryReached = false
        var exhausted = false // 游标耗尽/空批, 用于区分"页数上限截断"

        try {
            // 与 opencode 共用上限 (desktop _max_pages_for: 两 provider 一个口径,
            // 此前 CC 写死 2000/5 与桌面 1000/10 漂移)
            val maxPages = if (mode == "full") SYNC_MAX_FULL_PAGES else SYNC_INCREMENTAL_PAGES
            while (pages < maxPages) {
                setProgress { it.copy(page = pages) }
                val (records, nextCursor) = try {
                    ccApi.fetchUsagePage(token, cursor)
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    if (mode == "incremental") {
                        val msg = "[$name] 第 ${pages + 1} 页拉取失败: ${e.message}"
                        syncDao.updateSyncStateAndTotals(accountId, "error", msg, totalInserted, advanceNewest = false)
                        setProgress { it.copy(phase = "error", message = msg) }
                        // 鉴权类失败重试无意义 (需重新登录); 其余按可恢复处理
                        return SyncResult(
                            ok = false, error = e.message,
                            inserted = totalInserted, retryable = e !is AuthException,
                        )
                    }
                    failed = true
                    break
                }
                if (records.isEmpty()) {
                    exhausted = true
                    break // 没有更多数据
                }

                if (mode == "full" && windowDays != null) {
                    val earliest = records.minOfOrNull { it.createdAt } ?: ""
                    if (earliest.isNotEmpty()) {
                        val et = parseIsoInstant(earliest)
                        if (et != null) {
                            val boundary = Instant.now().minus(windowDays.toLong(), ChronoUnit.DAYS)
                            if (et.isBefore(boundary)) windowBoundaryReached = true
                        }
                    }
                }

                val inserted = usageDao.insertUsageRecords(
                    records.map { r ->
                        r.toEntity(Instant.now().toString()).copy(accountId = accountId)
                    },
                    accountId,
                )
                totalInserted += inserted
                pages++
                setProgress { it.copy(inserted = totalInserted) }

                if (windowBoundaryReached) break
                if (nextCursor == null) {
                    exhausted = true
                    break // 游标翻页: 无 next_cursor 即到底
                }
                // 增量模式: 连续两批 0 新增 (全是旧数据) → 停止。CC 明细接口没有
                // since/游标窗口参数 (本身只有最近 24h/100 条), 等价于 opencode 的
                // 「since 未知」回退路径 —— 两批空即追平, 计入 exhausted。
                if (mode == "incremental") {
                    emptyBatches = SyncPaging.updateEmptyBatches(inserted, emptyBatches)
                    if (SyncPaging.stopOnEmptyBatches(mode, null, emptyBatches)) {
                        exhausted = true // 增量抓到重叠区: 正常终止
                        break
                    }
                }
                cursor = nextCursor
            }

            // 页数上限截断: 游标未耗尽就停在上限 —— 更早记录未拉全, 静默写 "ok" 会
            // 前移增量游标使缺口永不再补 (与 opencode 分支同一判定, full/增量都做)
            val truncated = SyncPaging.truncated(
                pages, maxPages, exhausted, windowBoundaryReached, reachedSince = false,
            )

            // 同步只按范围取数, 不裁剪本地存量 (同 opencode 分支, desktop parity)

            // charts 全周期聚合 (模型×5min 桶): 补全明细接口 24h/100 条之外的历史统计。
            // 独立容错: 失败仅标记 partial, 不影响已落库明细, 下次同步自动重试。
            var chartsOk = true
            try {
                val rows = ccApi.fetchUsageCharts(token)
                db.chartDao().upsertAll(
                    rows.map { b ->
                        UsageChartEntity(
                            accountId = accountId,
                            model = b.model,
                            provider = b.provider,
                            timeBucket = b.timeBucket,
                            requests = b.requests,
                            inputCost = b.inputCost,
                            outputCost = b.outputCost,
                            cacheCost = b.cacheCost,
                            totalCost = b.totalCost,
                            creditsTotal = b.creditsTotal,
                            tokensIn = b.tokensIn,
                            tokensOut = b.tokensOut,
                            tokensTotal = b.tokensTotal,
                            cacheReadTokens = b.cacheReadTokens,
                            cacheCreationTokens = b.cacheCreationTokens,
                            syncedAt = Instant.now().toString(),
                            localDate = localDateOfBucket(b.timeBucket),
                        )
                    }
                )
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                android.util.Log.w("GoGauge", "fetchUsageCharts failed", e)
                chartsOk = false
            }

            if (failed || !chartsOk || truncated) {
                val msg = when {
                    // 桌面 _finish_sync 两种 provider 共用同一措辞, 这里与之一致
                    failed -> SyncPaging.FAILED_PAGES_MESSAGE
                    truncated -> SyncPaging.TRUNCATED_MESSAGE
                    else -> "完成, 但聚合数据拉取失败 (统计暂缺全周期数据, 下次同步自动重试)"
                }
                // 游标安全 (sync-fix 设计规范 §1 C/D): charts 失败时明细是完整的,
                // 游标照常推进; failed/truncated 明细不完整 -> 保留旧 newest, 下一轮
                // 从同一窗口继续补拉 (旧实现一律前移, 缺口从此只能手动全量补回)。
                syncDao.updateSyncStateAndTotals(
                    accountId, "partial", msg, totalInserted,
                    advanceNewest = !failed && !truncated,
                )
                return SyncResult(ok = true, partial = true, inserted = totalInserted, pages = pages)
            }
            syncDao.updateSyncStateAndTotals(accountId, "ok", null, totalInserted)
            return SyncResult(ok = true, inserted = totalInserted, pages = pages)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            syncDao.updateSyncStateAndTotals(accountId, "error", e.message, 0, advanceNewest = false)
            return SyncResult(ok = false, error = e.message)
        }
    }

    // ------------------------------------------------------------------
    // Pages / settings / account (server.py API parity — 活跃账号)
    // ------------------------------------------------------------------

    suspend fun recordsPage(page: Int, pageSize: Int, model: String?, days: Int?): PageResult<UsageRecordRow> {
        val aid = activeAccountId()
        val (records, total) = usageDao.usageRecordsPage(page, pageSize, model, days, aid)
        // 注入缓存的 key 显示名称 (desktop server.py /api/usage/records parity)
        val names = db.settingsDao().getKeyNames()
        val enriched = if (names.isEmpty()) records
        else records.map { r ->
            val n = r.keyId?.let(names::get)
            if (n != null) r.copy(keyName = n) else r
        }
        return PageResult(enriched, total)
    }

    suspend fun sessionsPage(page: Int, pageSize: Int, days: Int?): PageResult<SessionStat> {
        val aid = activeAccountId()
        val (records, total) = usageDao.sessionStatsPage(page, pageSize, days, aid)
        // 注入 key 名称 + 无 session 的拆分行按 key 分组, 前端据此显示"未归属"
        // (desktop server.py /api/usage/sessions parity)
        val names = db.settingsDao().getKeyNames()
        val enriched = records.map { st ->
            // 无 session 的行分组键为 key_id (key_/sk_ 前缀 — sk_ 为新控制台的 key 形态),
            // 前端据此显示"未归属"
            val keyGroup = !st.keyId.isNullOrEmpty() &&
                (st.sessionId.startsWith("key_") || st.sessionId.startsWith("sk_"))
            val n = st.keyId?.let(names::get)
            st.copy(
                sessionId = if (keyGroup) "" else st.sessionId,
                keyName = n?.takeIf { it.isNotEmpty() },
            )
        }
        return PageResult(enriched, total)
    }

    suspend fun listModels(): List<String> {
        val aid = activeAccountId()
        // commandcode: charts 聚合的全周期模型并入筛选列表 (desktop db.list_models parity)
        return if (syncDao.getAccountProvider(aid) == PROVIDER_COMMANDCODE && chartDao.chartsReady(aid) != null) {
            chartDao.listModelsUnionRecords(aid)
        } else {
            usageDao.listModels(aid)
        }
    }

    /** Persisted sync progress/state (desktop get_sync_state parity). */
    suspend fun syncState(): SyncState {
        val st = syncDao.getSyncState()
        val aid = activeAccountId()
        // GOAT 账号附全周期聚合请求数 (desktop sync.chart_requests parity)
        return if (syncDao.getAccountProvider(aid) == PROVIDER_COMMANDCODE && chartDao.chartsReady(aid) != null) {
            st.copy(chartRequests = chartDao.chartsRequests(aid))
        } else st
    }

    suspend fun settings(): AppSettings = db.settingsDao().getSettings()

    suspend fun saveSettings(patch: AppSettings): AppSettings = db.settingsDao().saveSettings(patch)

    /**
     * 「按同步范围清理」预演 (desktop db.prune_preview parity): 边界 + 待删条数,
     * 跨账号不写库; 同步范围为「所有」(windowDays=null) 时返回 null (无需清理).
     */
    suspend fun prunePreview(): PrunePreview? {
        val wd = db.settingsDao().getSettings().windowDays ?: return null
        val cutoff = usageDao.pruneCutoff("-${wd} days")
        return PrunePreview(
            windowDays = wd,
            cutoff = cutoff,
            count = usageDao.prunePreviewCount(cutoff),
            // charts 与明细同一 local_date 边界 (desktop prune_preview 双表统计 parity)
            chartsCount = chartDao.prunePreviewCount(cutoff),
        )
    }

    /**
     * 按同步范围清理**所有账号**的过期记录 (desktop db.prune_expired parity)。
     * 删除不可恢复, 调用方负责二次确认; 删除后回填同步状态的总数/最老最新。
     *
     * 明细与聚合表**同一事务**删除 (P2-7): GOAT 账号的统计主口径在 usage_charts,
     * 只删明细会让「已清理 N 条」之后 totals("all") 仍含历史, 且 charts 跨周期累积。
     *
     * @return 实际删除条数 (明细 + 聚合桶)
     */
    suspend fun pruneExpired(): Int {
        val wd = db.settingsDao().getSettings().windowDays ?: return 0
        val cutoff = usageDao.pruneCutoff("-${wd} days")
        val deleted = db.withTransaction {
            usageDao.pruneExpiredAll(cutoff) + chartDao.pruneExpiredAll(cutoff)
        }
        if (deleted > 0) {
            for (acc in syncDao.listAccounts()) {
                syncDao.refreshSyncTotals(acc.id)
            }
        }
        return deleted
    }

    /**
     * 退出登录当前活跃账号 (清其数据, 保留账号行).
     * 退出前记录账号 id, 退出后清理其配额缓存槽 — 防止残留旧配额 (desktop v2.1.0 fix parity).
     */
    suspend fun logout() {
        val aid = activeAccountId()
        syncDao.clearAccount()
        if (aid != 0) clearQuotaSlot(aid)
        _quota.value = null
    }

    suspend fun checkUpdate(currentVersion: String): UpdateInfo = updateApi.checkUpdate(currentVersion)
}
