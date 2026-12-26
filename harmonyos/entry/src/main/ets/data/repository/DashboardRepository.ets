/**
 * Dashboard repository —— DashboardRepository.kt / server.py v2.0.0 移植
 * (多账号同步引擎, 配额按账号分槽缓存) + db.py 聚合, 作为 UI 层的唯一服务。
 *
 * 未显式传 accountId 的接口一律作用于活跃账号 (desktop db 兼容约定)。
 */
import { AppDb } from '../db/AppDb'
import { UsageDao, UsageRecordEntity } from '../db/UsageDao'
import { SyncDao } from '../db/SyncDao'
import { OpenCodeApi } from '../remote/OpenCodeApi'
import { UsagePage } from '../remote/UsageParser'
import { ExchangeApi } from '../remote/ExchangeApi'
import { MonthlyCycle } from '../../common/util/MonthlyCycle'
import { Fmt } from '../../common/util/Fmt'
import { SyncPaging } from '../../common/util/SyncPaging'
import { AppPrefs } from '../../common/store/AppPrefs'
import {
  AccountInfo, AppSettings, DashboardData, DailyStat, HourStat, ModelDailyRow, ModelStat, ModelTrendData,
  ModelTrendSeries, PageResult, QuotaResult, QuotaWindow, SessionStat, SyncProgress, SyncResult, SyncState,
  Totals, UsageRecord, UsageRecordRow, emptySyncProgress,
} from '../../common/model/Models'

interface QuotaCacheSlot {
  at: number
  data: QuotaResult | null
}

interface ExchangeCache {
  at: number
  usdCny: number
}

export class DashboardRepository {
  private static readonly QUOTA_CACHE_TTL = 30.0
  private static readonly EXCHANGE_TTL = 6 * 3600.0
  private static readonly DEFAULT_USD_CNY = 7.2

  private quotaCache: Map<number, QuotaCacheSlot> = new Map()
  private quotaRefreshing: Set<number> = new Set()
  private exchangeCache: ExchangeCache = { at: 0, usdCny: DashboardRepository.DEFAULT_USD_CNY }
  private exchangeFetching: boolean = false
  /** 演示模式（截图 seed）写入的配额：非空时 currentQuota/ensureQuota 直接返回它，不发网络请求。 */
  private demoQuota: QuotaResult | null = null

  private usageDao: UsageDao = AppDb.usageDao()
  private syncDao: SyncDao = AppDb.syncDao()

  private _progress: SyncProgress = emptySyncProgress()

  get progress(): SyncProgress {
    return this._progress
  }

  private updateProgress(fn: (p: SyncProgress) => void): void {
    const cur = this._progress
    const next: SyncProgress = {
      running: cur.running,
      mode: cur.mode,
      page: cur.page,
      inserted: cur.inserted,
      phase: cur.phase,
      message: cur.message,
      account: cur.account,
    }
    fn(next)
    this._progress = next
  }

  // ------------------------------------------------------------------
  // 活跃账号
  // ------------------------------------------------------------------

  async activeAccountId(): Promise<number> {
    return this.syncDao.getActiveAccountId()
  }

  async accounts(): Promise<AccountInfo[]> {
    return this.syncDao.listAccounts()
  }

  async account(): Promise<AccountInfo | null> {
    return this.syncDao.getAccount()
  }

  async switchAccount(accountId: number): Promise<boolean> {
    const ok = await this.syncDao.setActiveAccount(accountId)
    if (ok) {
      this._progress = emptySyncProgress()
    }
    return ok
  }

  async renameAccount(accountId: number, name: string): Promise<boolean> {
    return this.syncDao.renameAccount(accountId, name)
  }

  /** 返回剩余账号数。 */
  async deleteAccount(accountId: number): Promise<number> {
    const remaining = await this.syncDao.deleteAccount(accountId)
    this._progress = emptySyncProgress()
    return remaining
  }

  /** 登录成功按模式落库: add=新建账号 (同 token 去重) 并切换; relogin=更新活跃账号凭证。 */
  async loginSuccess(token: string, workspaceHint: string, mode: string): Promise<void> {
    if (mode === 'add') {
      await this.syncDao.addAccount(token, workspaceHint, true)
    } else {
      await this.syncDao.saveToken(token, workspaceHint.trim().length > 0 ? workspaceHint.trim() : 'Default')
    }
    this._progress = emptySyncProgress()
  }

  // ------------------------------------------------------------------
  // Quota 刷新 (按账号分槽缓存 + 防重入)
  // ------------------------------------------------------------------

  async ensureQuota(): Promise<void> {
    if (this.demoQuota !== null) {
      // 演示模式：配额为 seed 注入，不发起网络请求（离线/无效 token 也不覆盖）
      return
    }
    const accountId = await this.syncDao.getActiveAccountId()
    if (accountId === 0) {
      return
    }
    const now = Date.now() / 1000
    const slot = this.quotaCache.get(accountId)
    if (slot !== undefined && slot.data !== null && now - slot.at < DashboardRepository.QUOTA_CACHE_TTL) {
      return
    }
    if (this.quotaRefreshing.has(accountId)) {
      return
    }
    // 同步占位后再 await: 检查与置位之间不留异步点, 否则并发双进会绕过防重入
    // (desktop _quota_gate / android quotaMutex parity)
    this.quotaRefreshing.add(accountId)
    try {
      const token = await this.syncDao.getTokenFor(accountId)
      if (token.length === 0) {
        return
      }
      const target: QuotaCacheSlot = this.quotaCache.get(accountId) ?? { at: 0, data: null }
      const hint = await this.syncDao.getWorkspaceHintFor(accountId)
      target.at = Date.now() / 1000
      try {
        target.data = await OpenCodeApi.fetchQuota(token, hint)
      } catch (e) {
        target.data = null
      }
      this.quotaCache.set(accountId, target)
      // 配额拉取成功后持久化月度窗口的重置时间 (供「本月」筛选推算周期起点,
      // desktop server._record_monthly_reset parity); 失败不影响配额返回
      const quota = target.data
      if (quota !== null && quota.success) {
        const monthly = quota.windows.find((w: QuotaWindow): boolean => w.label === 'Monthly')
        if (monthly !== undefined && monthly.resetAt.length > 0) {
          const resetUtc = DashboardRepository.formatResetUtc(monthly.resetAt)
          if (resetUtc !== null) {
            try {
              await AppDb.settingsDao().saveMonthlyReset(accountId, resetUtc)
            } catch (e) {
              // 持久化失败不影响配额返回
            }
          }
        }
      }
    } finally {
      this.quotaRefreshing.delete(accountId)
    }
  }

  /**
   * Quota resetAt (Instant ISO) -> UTC "yyyy-MM-dd HH:mm:ss" —
   * desktop record_monthly_reset 存储格式 parity; 解析失败返回 null (不落库)。
   */
  private static formatResetUtc(resetAt: string): string | null {
    const ms = Date.parse(resetAt)
    return Number.isNaN(ms) ? null : MonthlyCycle.fmtUtc(ms)
  }

  async currentQuota(): Promise<QuotaResult | null> {
    if (this.demoQuota !== null) {
      return this.demoQuota
    }
    const accountId = await this.syncDao.getActiveAccountId()
    const slot = this.quotaCache.get(accountId)
    return slot !== undefined ? slot.data : null
  }

  private async usdCny(): Promise<number> {
    // 只有用户选择人民币显示时才请求汇率（与隐私政策「仅在展示人民币金额时」一致）；
    // USD 用户不访问 open.er-api.com。切到 CNY 后下一轮加载会重新请求。
    if (AppPrefs.getCurrency() !== 'CNY') {
      return DashboardRepository.DEFAULT_USD_CNY
    }
    const now = Date.now() / 1000
    if (now - this.exchangeCache.at < DashboardRepository.EXCHANGE_TTL) {
      return this.exchangeCache.usdCny
    }
    if (this.exchangeFetching) {
      return this.exchangeCache.usdCny
    }
    // 同步占位后再 await, 防并发重复请求 (desktop _exchange_refreshing parity)
    this.exchangeFetching = true
    try {
      const rate = await ExchangeApi.fetchUsdCny()
      if (rate > 0) {
        this.exchangeCache.usdCny = rate
      }
    } catch (e) {
      // 失败保留旧值 (server.py parity)
    } finally {
      // 无论成败都推进时间戳: 失败时避免后续每次请求都立刻重打汇率接口
      this.exchangeCache.at = Date.now() / 1000
      this.exchangeFetching = false
    }
    return this.exchangeCache.usdCny
  }

  /**
   * 汇率访问器 (供只关心金额换算的页面使用).
   *
   * RecordsPage 此前为拿一个汇率值调用 loadDashboard('all'), 连带跑完
   * totals ×2 / dailyStats ×2 / todayTrend / modelStats / getSyncState 共 9 条查询
   * 与一次汇率请求 —— 每次刷新、每次切 tab 都重跑一遍.
   */
  async usdCnyRate(): Promise<number> {
    return this.usdCny()
  }

  // ------------------------------------------------------------------
  // Dashboard 数据包 (活跃账号视角)
  // ------------------------------------------------------------------

  static fmtServerTime(): string {
    const d = new Date()
    return `${d.getFullYear()}-${Fmt.pad2(d.getMonth() + 1)}-${Fmt.pad2(d.getDate())} ${Fmt.pad2(d.getHours())}:${Fmt.pad2(d.getMinutes())}:${Fmt.pad2(d.getSeconds())}`
  }

  async loadDashboard(range: string): Promise<DashboardData> {
    const aid = await this.syncDao.getActiveAccountId()
    const token = await this.syncDao.getTokenFor(aid)
    // 「本月」= 当前月度重置周期起点 (desktop parity); 无配额记录时为 null,
    // UsageDao 回退滚动 30 天
    let cycleStart: string | null = null
    if (range === 'month') {
      try {
        cycleStart = MonthlyCycle.start(await AppDb.settingsDao().getMonthlyReset(aid), Date.now())
      } catch (e) {
        cycleStart = null
      }
    }
    // 并发跑相互独立的 DB/汇率查询
    const parts = await Promise.all([
      this.usageDao.totals(range, aid, cycleStart),
      this.usageDao.totals('today', aid),
      this.usageDao.dailyStats(7, aid),
      this.usageDao.dailyStats(30, aid),
      this.usageDao.todayTrend(aid),
      this.usageDao.modelStats(range, aid, cycleStart),
      this.syncDao.getSyncStateFor(aid),
      this.usdCny(),
      this.currentQuota(),
    ])
    return {
      loggedIn: token.length > 0,
      quota: token.length > 0 ? (parts[8] as QuotaResult | null) : null,
      totals: parts[0] as Totals,
      today: parts[1] as Totals,
      daily: parts[2] as DailyStat[],
      trend: parts[3] as DailyStat[],
      todayTrend: parts[4] as HourStat[],
      models: parts[5] as ModelStat[],
      sync: parts[6] as SyncState,
      progress: this._progress,
      range: range,
      usdCny: parts[7] as number,
      serverTime: DashboardRepository.fmtServerTime(),
    }
  }

  /** 轻量同步摘要（壳层顶栏用）：只查同步状态，不跑 dashboard 聚合。 */
  async syncState(): Promise<SyncState> {
    const aid = await this.syncDao.getActiveAccountId()
    if (aid === 0) {
      return {
        lastSyncAt: null, lastSyncStatus: null, lastSyncError: null, lastInsertedCount: 0,
        deepestPageFetched: 0, totalRecords: 0, oldestRecordAt: null, newestRecordAt: null,
      }
    }
    return this.syncDao.getSyncStateFor(aid)
  }

  /** 日历热力图数据源：近 N 天逐日聚合（DailyStat[]，已零填充）。 */
  async loadHeatmapDays(days: number): Promise<DailyStat[]> {
    const aid = await this.syncDao.getActiveAccountId()
    if (aid === 0) {
      return []
    }
    return this.usageDao.dailyStats(days, aid)
  }

  /**
   * 模型用量趋势（近 N 天，日 × 模型）—— 对齐桌面 /api/model_trend。
   *
   * 返回的 days 恰好 N 个连续日期（今天-N+1 … 今天），series 按总用量降序；
   * 数值口径与模型构成环形图一致：input 含缓存读/写，output 为输出 token。
   */
  async loadModelTrend(days: number = 30): Promise<ModelTrendData> {
    const aid = await this.syncDao.getActiveAccountId()
    const clamped = Math.min(365, Math.max(1, days))
    const empty: ModelTrendData = { days: [], series: [] }
    if (aid === 0) {
      return empty
    }
    const rows = await this.usageDao.modelDailyStats(clamped, aid)
    const dayList: string[] = []
    const now = new Date()
    for (let i = clamped - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
      dayList.push(`${d.getFullYear()}-${Fmt.pad2(d.getMonth() + 1)}-${Fmt.pad2(d.getDate())}`)
    }
    const idx: Map<string, number> = new Map()
    for (let i = 0; i < dayList.length; i++) {
      idx.set(dayList[i], i)
    }
    const byModel: Map<string, ModelTrendSeries> = new Map()
    for (const r of rows) {
      const di = idx.get(r.date)
      if (di === undefined) {
        continue
      }
      let s = byModel.get(r.model)
      if (s === undefined) {
        const input: number[] = []
        const output: number[] = []
        const cost: number[] = []
        for (let k = 0; k < dayList.length; k++) {
          input.push(0)
          output.push(0)
          cost.push(0)
        }
        s = { model: r.model, input: input, output: output, cost: cost }
        byModel.set(r.model, s)
      }
      s.input[di] += r.input
      s.output[di] += r.output
      s.cost[di] += r.costUsd
    }
    const series: ModelTrendSeries[] = []
    byModel.forEach((v: ModelTrendSeries) => {
      series.push(v)
    })
    series.sort((a: ModelTrendSeries, b: ModelTrendSeries): number => {
      return DashboardRepository.sumOf(b.input) + DashboardRepository.sumOf(b.output)
        - (DashboardRepository.sumOf(a.input) + DashboardRepository.sumOf(a.output))
    })
    const out: ModelTrendData = { days: dayList, series: series }
    return out
  }

  private static sumOf(values: number[]): number {
    let t = 0
    for (const v of values) {
      t += v
    }
    return t
  }

  /**
   * 演示模式（仅 debug 截图工具使用）：把一组配额窗口写进缓存并保持常驻，
   * 让无网络/无有效凭证时首页也能渲染真实形态的配额卡。
   */
  setDemoQuota(data: QuotaResult | null): void {
    this.demoQuota = data
    if (data !== null) {
      this.quotaCache.set(0, { at: Date.now() / 1000, data: data })
    } else {
      this.quotaCache.clear()
    }
  }

  isDemoQuota(): boolean {
    return this.demoQuota !== null
  }

  // ------------------------------------------------------------------
  // 同步引擎 (多账号轮询)
  // ------------------------------------------------------------------

  async syncUsage(mode: string): Promise<SyncResult> {
    // incremental 轮询所有已登录账号; full 仅作用于活跃账号 (desktop parity)
    const targets: Array<[number, string]> = []
    if (mode === 'full') {
      const aid = await this.syncDao.getActiveAccountId()
      const acct = aid !== 0 ? await this.syncDao.getTokenFor(aid) : ''
      if (aid !== 0 && acct.length > 0) {
        const info = await this.syncDao.getAccount()
        targets.push([aid, info !== null ? info.name : `#${aid}`])
      }
    } else {
      const accounts = await this.syncDao.listAccounts()
      for (const a of accounts) {
        if (a.hasToken) {
          targets.push([a.id, a.name])
        }
      }
    }
    if (targets.length === 0) {
      return { ok: false, error: '未登录', inserted: 0, pages: 0, partial: false, failedPages: 0 }
    }
    if (this._progress.running) {
      return { ok: false, error: '已有同步任务进行中', inserted: 0, pages: 0, partial: false, failedPages: 0 }
    }
    // 同步占位必须在任何 await 之前: 否则前台定时器与后台 WorkScheduler 并发触发时
    // 会双双通过 running 检查, 互踩进度状态 (desktop _sync_lock / android syncMutex parity)
    this._progress = { running: true, mode: mode, page: 0, inserted: 0, phase: 'usage', message: '', account: '' }

    try {
      // 读设置必须放在 try 内 (Android syncUsage 同位): 它位于置位 running 之后且
      // 是 await —— 一旦抛错/被取消, 若在 try 之外就会跳过 finally, running 永久
      // 为 true, 此后所有同步都只返回「已有同步任务进行中」直到杀进程.
      const settings = await AppDb.settingsDao().getSettings()
      const windowDays: number | null = settings.windowDays

      let totalInserted = 0
      let pages = 0
      const errors: string[] = []
      let partial = false

      // 单账号失败不中断整轮 (与桌面 sync_usage / Android syncUsage 一致):
      // 否则首个 token 失效的账号会永久阻塞其后所有账号的自动同步
      for (const target of targets) {
        const aid = target[0]
        const name = target[1]
        this.updateProgress((p) => { p.account = name })
        // 自动全量校准 (desktop sync_usage full_sync_due parity): 账号距上次全量成功
        // 超过 AUTO_FULL_SYNC_DAYS (或从未成功全量) 时, 本轮对「该账号」改跑 full,
        // 自愈长期积压/历史遗留缺口; 对外 mode 枚举/进度结构保持不变。
        let accountMode = mode
        if (mode !== 'full') {
          if (await AppDb.settingsDao().fullSyncDue(aid, SyncPaging.AUTO_FULL_SYNC_DAYS)) {
            accountMode = 'full'
          }
        }
        const result = await this.syncOneAccount(aid, name, accountMode, windowDays)
        totalInserted += result.inserted
        pages += result.pages
        if (!result.ok) {
          errors.push(`[${name}] ${result.error !== null ? result.error : '同步失败'}`)
        }
        if (result.partial) {
          partial = true
        }
      }

      const anyError = errors.join('; ')
      if (errors.length === targets.length) {
        this.updateProgress((p) => { p.phase = 'error'; p.message = anyError })
        return { ok: false, error: anyError, inserted: totalInserted, pages: pages, partial: false, failedPages: 0 }
      }
      if (partial || errors.length > 0) {
        const msg = errors.length > 0 ? '部分账号同步异常' : '完成, 但部分页面拉取失败'
        this.updateProgress((p) => { p.phase = 'done'; p.message = msg })
        return { ok: true, error: null, inserted: totalInserted, pages: pages, partial: true, failedPages: 0 }
      }
      const msg = `同步完成, 新增 ${totalInserted} 条`
      this.updateProgress((p) => { p.phase = 'done'; p.message = msg })
      return { ok: true, error: null, inserted: totalInserted, pages: pages, partial: false, failedPages: 0 }
    } catch (e) {
      const errMsg = (e as Error).message !== undefined ? (e as Error).message : '同步失败'
      this.updateProgress((p) => { p.phase = 'error'; p.message = errMsg })
      return { ok: false, error: errMsg, inserted: 0, pages: 0, partial: false, failedPages: 0 }
    } finally {
      this.updateProgress((p) => { p.running = false; p.account = '' })
    }
  }

  /**
   * 统一收尾写同步状态: 按状态决定是否推进 newest_record_at 游标
   * (partial/error 一律不推进, 见 SyncPaging.advancesCursor)。
   */
  private async finishSync(
    accountId: number, status: string, error: string | null, inserted: number,
  ): Promise<void> {
    await this.syncDao.updateSyncStateAndTotals(
      accountId, status, error, inserted, SyncPaging.advancesCursor(status))
  }

  /**
   * 同步单个账号的用量记录 (desktop server._sync_one_account parity)。
   *
   * /console/api/request-logs 为游标分页 (按时间倒序, 无法并发跳页): 顺序翻页,
   * 直到游标耗尽 / 触达同步范围边界 / 增量翻到 since 边界; 页数预算只防病态。
   * 预算用完还没到自然停止点即视为截断 -> partial 且不推进游标 (见 SyncPaging)。
   * 旧实现的页码并发跳页 (fetchBatch) 是 /_server 时代的形态, 随 2026-09 改版下线。
   */
  private async syncOneAccount(
    accountId: number, name: string, mode: string, windowDays: number | null,
  ): Promise<SyncResult> {
    const token = await this.syncDao.getTokenFor(accountId)
    if (token.length === 0) {
      return { ok: false, error: '未登录', inserted: 0, pages: 0, partial: false, failedPages: 0 }
    }
    let workspaceId = await this.syncDao.getWorkspaceHintFor(accountId)

    try {
      // 确保工作区 ID 已解析
      try {
        const resolved = await OpenCodeApi.resolveWorkspaceId(workspaceId, token)
        if (!workspaceId.startsWith('wrk_')) {
          workspaceId = resolved
          await this.syncDao.saveResolvedWorkspace(accountId, resolved, new Date().toISOString())
        }
      } catch (e) {
        const msg = `工作区解析失败: ${(e as Error).message}`
        await this.finishSync(accountId, 'error', msg, 0)
        this.updateProgress((p) => { p.phase = 'error'; p.message = msg })
        return { ok: false, error: (e as Error).message, inserted: 0, pages: 0, partial: false, failedPages: 0 }
      }

      let totalInserted = 0
      // 页数预算: full 与 incremental 同为 1000。此前增量只有 10 页 (1000 条),
      // 休眠几天后追平缺口时会在预算处静默截断, 游标却照旧前移 -> 缺口永久漏掉。
      // 增量的自然停止点是 since 边界/游标耗尽, 页数上限只防病态数据。
      const maxPages = SyncPaging.maxPagesFor(mode)
      let page = 0
      let cursor: string | null = null
      let emptyPages = 0
      // 连续「原始 items 为空」计数: 防御「游标还在但服务端持续返回空页」把预算跑满
      let emptyRecordPages = 0
      let failedPages = 0
      let windowBoundaryReached = false
      let exhausted = false
      let reachedSince = false

      // 增量同步: 只取最新记录之后的一段时间 (重叠 1 小时防边界漏记),
      // 命中不到旧数据就不会去翻历史页, 既快又少请求
      let sinceMs: number | null = null
      if (mode !== 'full') {
        sinceMs = SyncPaging.sinceMsFromNewest((await this.syncDao.getSyncStateFor(accountId)).newestRecordAt)
      }

      while (page < maxPages) {
        this.updateProgress((p) => { p.page = page })
        let usagePage: UsagePage
        try {
          usagePage = await OpenCodeApi.fetchUsagePage(token, workspaceId, cursor, sinceMs)
        } catch (e) {
          // 首页即失败 -> 整体报错; 翻页中途失败 -> 保留已入库数据标记 partial
          // (深页偶尔慢/连接被重置; 桌面同语义, 无游标重试路径)
          if (page === 0) {
            const msg = `[${name}] ${(e as Error).message}`
            await this.finishSync(accountId, 'error', msg, 0)
            this.updateProgress((p) => { p.phase = 'error'; p.message = msg })
            return { ok: false, error: (e as Error).message, inserted: 0, pages: 0, partial: false, failedPages: 0 }
          }
          failedPages += 1
          break
        }
        page += 1
        const records = usagePage.records
        let inserted = 0
        let pageOldestIso: string | null = null
        if (records.length > 0) {
          emptyRecordPages = 0
          pageOldestIso = SyncPaging.oldestIso(records.map((r: UsageRecord): string => r.createdAt))
          // 同步范围: 全量拉取时, 若本页最早记录早于窗口边界 -> 该页保留后停止
          if (mode === 'full' && SyncPaging.beforeWindowBoundary(pageOldestIso, Date.now(), windowDays)) {
            windowBoundaryReached = true
          }
          const syncedAt = new Date().toISOString()
          const entities: UsageRecordEntity[] = records.map((r) => toEntity(r, syncedAt, accountId))
          inserted = await this.usageDao.insertUsageRecords(entities, accountId)
          totalInserted += inserted
          this.updateProgress((p) => { p.inserted = totalInserted })
        } else {
          // 过滤后 records 为空 ≠ 服务端到底: 一页可能全是 category=api 的控制台
          // 调用 (parseRequestLogsPayload 已滤掉), 游标与数据都还在。只有服务端
          // 原始 items 为空才算真正的空页 (desktop raw_item_count 同构) ——
          // 旧代码按过滤后的空判到底, 连续两页 api 就会在缺口中间提前收尾并
          // 前移游标, 缺口永久化。
          if (SyncPaging.isEmptyRawPage(usagePage.rawItemCount)) {
            emptyRecordPages += 1
            if (emptyRecordPages >= 2) {
              exhausted = true
              break
            }
          } else {
            emptyRecordPages = 0
          }
        }
        cursor = usagePage.nextCursor
        // 停止规则按序判定 (desktop _sync_one_account parity):
        // 0) 连续两页整页空 = 数据到底 (上方已处理);
        // 1) 游标耗尽 = 真正到底; 2) 全量撞窗口边界; 3) 增量已翻到 since 边界;
        // 4) 增量 since 未知时回退「连续两批 0 新增即追平」; 5) 否则继续翻。
        if (cursor === null) {
          exhausted = true
          break // 已到最早一条
        }
        if (windowBoundaryReached) {
          break
        }
        if (mode !== 'full') {
          if (sinceMs !== null) {
            // since 已知: 只有翻到 since 边界才算追平。中间命中已入库旧数据
            // (inserted == 0) 绝对不能停 —— 那会停在已知数据段, 越不过本地缺口
            // (本次「自动同步漏数据」的直接放大器)。
            if (SyncPaging.reachedSince(SyncPaging.isoToMs(pageOldestIso), sinceMs)) {
              reachedSince = true
              break
            }
          } else if (SyncPaging.isFilteredOnlyPage(records.length, usagePage.rawItemCount)) {
            // 过滤后的空页 (整页 api-only) 不是「已追平」的证据: 必须清零空批计数,
            // 否则无游标首轮遇到连续两页 api-only 仍会提前收尾并前移游标.
            emptyPages = 0
          } else if (inserted === 0) {
            emptyPages += 1
            if (emptyPages >= 2) {
              exhausted = true // since 未知的类全量回退: 两批空 = 追平
              break
            }
          } else {
            emptyPages = 0
          }
        }
      }

      // 页数上限截断: 循环因 maxPages 退出, 而游标未耗尽/未达 since 边界/未撞窗口边界。
      // 此前不看退出原因, 截断后照样写 ok 并推进游标 -> 缺口从此只能手动全量补回。
      const truncated = SyncPaging.isTruncated(page, maxPages, exhausted, windowBoundaryReached, reachedSince)

      // 同步只按范围取数, 不裁剪本地存量: window_days 是取数范围, 不是保留期
      // (desktop 6995669 同语义: 过期数据由设置页「按同步范围清理」显式删除)

      // 刷新该账号的 key 显示名称缓存 (失败不影响已有缓存)
      try {
        const names = await OpenCodeApi.fetchKeyNames(token, workspaceId)
        if (names.size > 0) {
          const merged: Map<string, string> = await AppDb.settingsDao().getKeyNames()
          names.forEach((v, k) => {
            merged.set(k, v)
          })
          await AppDb.settingsDao().saveKeyNames(merged)
        }
      } catch (e) {
        // ignore
      }

      if (failedPages > 0) {
        const msg = '完成, 但翻页中断 (数据不完整, 下次同步自动继续补拉; 如持续出现可手动全量同步)'
        await this.finishSync(accountId, 'partial', msg, totalInserted)
        return { ok: true, error: null, inserted: totalInserted, pages: page, partial: true, failedPages: failedPages }
      }
      if (truncated) {
        // 截断绝不写 ok: 明确告知数据不完整, 下轮增量会继续补拉
        const msg = '达到单轮翻页上限 (数据不完整, 下次同步继续补拉; 如持续出现可手动全量同步)'
        await this.finishSync(accountId, 'partial', msg, totalInserted)
        return { ok: true, error: null, inserted: totalInserted, pages: page, partial: true, failedPages: 0 }
      }
      await this.finishSync(accountId, 'ok', null, totalInserted)
      if (mode === 'full') {
        // 只有全量「成功」才记录校准时间: 截断/失败不记录, 下轮仍判 due 并自动重试
        try {
          await AppDb.settingsDao().markFullSyncDone(accountId)
        } catch (e) {
          // 标记失败不影响同步结果: 下轮判 due 会再跑一次 full (幂等)
        }
      }
      return { ok: true, error: null, inserted: totalInserted, pages: page, partial: false, failedPages: 0 }
    } catch (e) {
      const errMsg = (e as Error).message !== undefined ? (e as Error).message : '同步失败'
      await this.finishSync(accountId, 'error', errMsg, 0)
      return { ok: false, error: errMsg, inserted: 0, pages: 0, partial: false, failedPages: 0 }
    }
  }

  /** 配额刷新 + 用量同步; 返回同步结果文本供调用方展示 (full 模式必须可被触发, 见设置页说明). */
  async syncAll(mode: string): Promise<string> {
    await this.ensureQuota()
    const result = await this.syncUsage(mode)
    if (!result.ok) {
      return `同步失败: ${result.error !== null ? result.error : ''}`
    }
    if (result.partial) {
      return `同步完成（部分数据）: 新增 ${result.inserted} 条 / ${result.pages} 页`
    }
    return `同步完成: 新增 ${result.inserted} 条 / ${result.pages} 页`
  }

  // ------------------------------------------------------------------
  // 页面 / 设置 / 账号 (server.py API parity — 活跃账号)
  // ------------------------------------------------------------------

  async recordsPage(page: number, pageSize: number, model: string | null, days: number | null): Promise<PageResult<UsageRecordRow>> {
    const aid = await this.syncDao.getActiveAccountId()
    const paged = await this.usageDao.usageRecordsPage(page, pageSize, model, days, aid)
    const records = paged[0]
    const total = paged[1]
    const names = await AppDb.settingsDao().getKeyNames()
    if (names.size > 0) {
      for (const r of records) {
        if (r.keyId !== null) {
          const n = names.get(r.keyId)
          if (n !== undefined) {
            r.keyName = n
          }
        }
      }
    }
    return { records: records, total: total }
  }

  async sessionsPage(page: number, pageSize: number, days: number | null): Promise<PageResult<SessionStat>> {
    const aid = await this.syncDao.getActiveAccountId()
    const paged = await this.usageDao.sessionStatsPage(page, pageSize, days, aid)
    const records = paged[0]
    const total = paged[1]
    const names = await AppDb.settingsDao().getKeyNames()
    for (const st of records) {
      const keyGroup = st.keyId !== null && st.keyId.length > 0 && st.sessionId.startsWith('key_')
      if (keyGroup) {
        st.sessionId = ''
      }
      if (st.keyId !== null) {
        const n = names.get(st.keyId)
        if (n !== undefined && n.length > 0) {
          st.keyName = n
        }
      }
    }
    return { records: records, total: total }
  }

  async listModels(): Promise<string[]> {
    return this.usageDao.listModels(await this.syncDao.getActiveAccountId())
  }

  async settings(): Promise<AppSettings> {
    return AppDb.settingsDao().getSettings()
  }

  async saveSettings(patch: AppSettings): Promise<AppSettings> {
    return AppDb.settingsDao().saveSettings(patch)
  }

  /**
   * 「按同步范围清理」预演 (desktop db.prune_preview parity): [窗口天数, 边界, 待删数],
   * 跨账号不写库; 同步范围为「所有」(windowDays=null) 时返回 null (无需清理)。
   */
  async prunePreview(): Promise<[number, string, number] | null> {
    const wd = (await AppDb.settingsDao().getSettings()).windowDays
    if (wd === null) {
      return null
    }
    const cutoff = await this.usageDao.pruneCutoff(wd)
    return [wd, cutoff, await this.usageDao.prunePreviewCount(cutoff)]
  }

  /**
   * 按同步范围清理**所有账号**的过期记录 (desktop db.prune_expired parity)。
   * 删除不可恢复, 调用方负责二次确认; 删除后回填同步状态的总数/最老最新。
   */
  async pruneExpired(): Promise<number> {
    const wd = (await AppDb.settingsDao().getSettings()).windowDays
    if (wd === null) {
      return 0
    }
    const cutoff = await this.usageDao.pruneCutoff(wd)
    const deleted = await this.usageDao.pruneExpiredAll(cutoff)
    if (deleted > 0) {
      for (const acc of await this.syncDao.listAccounts()) {
        await this.syncDao.refreshSyncTotals(acc.id)
      }
    }
    return deleted
  }

  /** 退出登录当前活跃账号 (清其数据, 保留账号行)。 */
  async logout(): Promise<void> {
    await this.syncDao.clearAccount()
    // 清空配额缓存槽: 否则重新登录前 UI 可能取到上一个账号的残留配额
    // (Android DashboardRepository.logout 同做法)
    this.quotaCache.clear()
    // 清 WebView cookie 库: 登录时从 opencode.ai 读走的会话 cookie 会留在
    // 应用持久化 Web 数据里, 登出后仍可用 (Android LoginScreen 在捕获时就
    // removeAllCookies; 这里在登出侧兜底清理).
    await DashboardRepository.clearWebCookies()
  }

  /**
   * 清理 WebView 侧的会话 cookie (含 opencode.ai 登录态)。
   * 导入失败/无 webview 能力时静默跳过 (非致命, 不影响本地登出).
   */
  static async clearWebCookies(): Promise<void> {
    try {
      const webviewMod = await import('@ohos.web.webview')
      // clearAllCookiesSync: 同步清空 cookie 库 (API 8+);
      // 没有 removeAllCookies 这个成员, 名称写错会直接编译失败
      webviewMod.default.WebCookieManager.clearAllCookiesSync()
    } catch (e) {
      // WebView 不可用时无需清理
    }
  }

  /** 清除 injectSampleData 注入的调试记录 (debug 构建设置页入口), 返回删除条数。 */
  async clearSampleData(): Promise<number> {
    const deleted = await this.usageDao.clearSampleData()
    if (deleted > 0) {
      // 刷新同步统计口径, 使明细总数与新记录集一致
      const aid = await this.syncDao.getActiveAccountId()
      if (aid !== 0) {
        await this.syncDao.updateSyncStateAndTotals(aid, 'ok', null, 0)
      }
    }
    return deleted
  }

  /**
   * 开发调试: 注入一组模拟用量记录 (360 条, 覆盖今天全部 24 小时/多模型/多会话/多 key),
   * 用于无网络环境下验证图表/列表渲染 (上架截图前准备数据)。返回新增条数。
   */
  async injectSampleData(days: number = 180): Promise<number> {
    const aid = await this.syncDao.getActiveAccountId()
    if (aid === 0) {
      return 0
    }
    // 多模型 / 多 Key / 多渠道：与真实 opencode 记录形状一致（provider 仅作展示）
    const models: string[] = ['deepseek-v4.1-flash', 'deepseek-v4-flash', 'gpt-5.1-codex', 'qwen3.5-coder', 'glm-5', 'claude-sonnet-4.5']
    const plans: string[] = ['lite', 'pro', 'max']
    const keys: string[] = ['key_demo1', 'key_demo2', 'key_demo3']
    const now = new Date()
    const records: UsageRecord[] = []
    let seq = 0
    const totalDays = Math.min(180, Math.max(1, days))
    for (let d = totalDays - 1; d >= 0; d--) {
      // 越接近今天记录越多（自然增长趋势）+ 工作日/周末节律 + 确定性噪声：
      // 让 7 天/30 天趋势图有真实起伏，而不是一条直线（截图与演示观感）
      const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d)
      const weekday = dayDate.getDay()
      const weekendFactor = (weekday === 0 || weekday === 6) ? 0.5 : 1.0
      const noise = 0.75 + ((d * 37 + 11) % 50) / 100.0
      const dayCount = Math.max(4,
        Math.round((14 + (totalDays - d) / 2 + (d % 4)) * weekendFactor * noise))
      for (let i = 0; i < dayCount; i++) {
        // 时/分：今天必须覆盖全部 24 小时（24h 柱状图不留空档）
        let hour = 9 + (i % 11)
        let minute = (i * 17) % 60
        if (d === 0 && i < 24) {
          hour = i
          minute = (i * 7) % 60
        }
        const ts = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, hour, minute, (i * 13) % 60)
        if (ts.getTime() > now.getTime()) {
          ts.setHours(Math.max(0, ts.getHours() - 6))
        }
        const model = models[(d + i) % models.length]
        const uncached = 800 + ((d * 37 + i * 131) % 6000)
        const cached = 12000 + ((d * 211 + i * 977) % 52000)
        const out = 300 + ((d * 17 + i * 53) % 2600)
        const reasoning = (i % 3 === 0) ? 120 + ((d * 11 + i * 29) % 700) : 0
        const cacheWrite = (i % 4 === 0) ? 400 + ((d * 7 + i * 23) % 1200) : 0
        const cost = (uncached + cached + out + reasoning) * 0.0000032
          + (cached * 0.0000009) + (i % 5) * 0.0002
        records.push({
          usgId: `usg_demo_${d}_${i}_${seq}`,
          createdAt: ts.toISOString(),
          model: model,
          provider: model.split('-')[0],
          inputTokens: uncached,
          outputTokens: out,
          reasoningTokens: reasoning,
          cacheReadTokens: cached,
          cacheWrite5mTokens: cacheWrite,
          cacheWrite1hTokens: 0,
          costRaw: Math.max(1, Math.round(cost * 100000000.0)),
          keyId: keys[(d + i) % keys.length],
          sessionId: `ses_${(d * 3 + Math.floor(i / 3)) % 28}`,
          plan: (i % 4 === 0) ? plans[(d + i) % plans.length] : null,
        })
        seq++
      }
    }
    const syncedAt = new Date().toISOString()
    const entities: UsageRecordEntity[] = records.map((r: UsageRecord) => toEntity(r, syncedAt, aid))
    const inserted = await this.usageDao.insertUsageRecords(entities, aid)
    const names: Map<string, string> = new Map()
    names.set('key_demo1', '产品密钥')
    names.set('key_demo2', '测试密钥')
    names.set('key_demo3', '个人密钥')
    await AppDb.settingsDao().saveKeyNames(names)
    return inserted
  }
}

export function toEntity(r: UsageRecord, syncedAt: string, accountId: number): UsageRecordEntity {
  return {
    usgId: r.usgId,
    createdAt: r.createdAt,
    model: r.model,
    provider: r.provider,
    inputTokens: r.inputTokens,
    outputTokens: r.outputTokens,
    reasoningTokens: r.reasoningTokens,
    cacheReadTokens: r.cacheReadTokens,
    cacheWrite5mTokens: r.cacheWrite5mTokens,
    cacheWrite1hTokens: r.cacheWrite1hTokens,
    costRaw: r.costRaw,
    costUsd: r.costRaw / 100_000_000.0,
    keyId: r.keyId,
    sessionId: r.sessionId,
    plan: r.plan,
    syncedAt: syncedAt,
    accountId: accountId,
  }
}

/** 仓库单例 —— UI/入口层统一入口。 */
export class Repo {
  private static instance: DashboardRepository | null = null

  static get(): DashboardRepository {
    if (Repo.instance === null) {
      Repo.instance = new DashboardRepository()
    }
    return Repo.instance
  }
}
