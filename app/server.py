"""本地 HTTP 服务: 静态资源 + JSON API + 后台同步."""
from __future__ import annotations

import json
import os
import secrets
import sys
import threading
import time
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from email import utils as email_utils
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Callable, Optional
from urllib.parse import parse_qs, unquote, urlparse

from . import __version__, backup, db, forecast, updater
from .autostart import disable as _autostart_disable, enable as _autostart_enable
from .updater import check_update, download_update
from .commandcode_api import (
    AuthError as CCAuthError,
    CommandCodeAPIError,
    fetch_quota as cc_fetch_quota,
    fetch_usage_charts as cc_fetch_usage_charts,
    fetch_usage_page as cc_fetch_usage_page,
)
from .db import PROVIDER_COMMANDCODE, PROVIDER_OPENCODE
from .opencode_api import (
    AuthError,
    OpenCodeAPIError,
    fetch_key_names,
    fetch_quota,
    fetch_usage_page,
    iso_to_ms,
    resolve_workspace_id,
)

PAGE_SIZE = 50  # commandcode 明细单页条数
QUOTA_CACHE_TTL = 30.0
PAGE_LIMIT = 100  # opencode /request-logs 单页条数上限
# 增量/全量同步的翻页预算。增量的**自然停止点**是 since 边界或游标耗尽, 页数上限只防
# 病态服务端 —— 旧值 10 页 (1000 条) 会在"休眠几天后追平缺口"时静默截断: 剩下的旧端
# 缺口因游标已前移而永远不会被增量补上, 只能手动全量同步 (用户实测丢数据的根因)。
INCREMENTAL_PAGES = 1000
MAX_FULL_PAGES = 1000  # 全量同步翻页上限, 防失控 (服务端仅保留 30 天明细)
PAGE_RETRIES = 2  # 单页失败重试次数 (深页偶尔慢/连接被重置)
INCREMENTAL_OVERLAP_MS = 3600_000  # 增量同步回溯 1 小时, 防边界漏记
# 每账号自动全量校准周期: 旧版本遗留的缺口 / 服务端迟到记录 / 失败页残留, 靠它兜底自愈。
AUTO_FULL_SYNC_DAYS = 7
KEY_NAMES_REFRESH_SEC = 24 * 3600  # key 名称缓存刷新周期 (变化极少, 无需每轮同步都拉)
_key_names_fetched_at: dict[int, float] = {}  # {account_id: 上次成功拉取时刻}


def _resource_path(rel: str) -> str:
    """定位资源文件 (开发/打包后通用)."""
    if getattr(sys, "frozen", False):
        base = getattr(sys, "_MEIPASS", os.path.dirname(sys.executable))
        return os.path.join(base, "app", "web", rel)
    return os.path.join(os.path.dirname(__file__), "web", rel)


# ---------------------------------------------------------------------------
# 同步状态 (跨线程)
# ---------------------------------------------------------------------------

_sync_lock = threading.Lock()
_sync_state: dict[str, Any] = {
    "running": False,
    "mode": "",
    "page": 0,
    "inserted": 0,
    "phase": "idle",  # idle | quota | usage | done | partial | error
    "message": "",
    "account": "",  # 当前正在同步的账号名 (多账号顺序轮询)
}
_quota_cache: dict[int, dict[str, Any]] = {}  # {account_id: {"at": float, "data": ...}}
_quota_refreshing: set[int] = set()  # 防重入: 同一账号同一时刻只允许一个 quota 刷新线程
_quota_gate = threading.Lock()  # check-then-add 原子化 (并发 dashboard 请求)
_exchange_cache: dict[str, Any] = {"at": 0.0, "usd_cny": 7.2}
_EXCHANGE_TTL = 6 * 3600  # 汇率缓存 6 小时
_exchange_refreshing = threading.Event()  # 防重入: 汇率后台刷新单线程
_DEFAULT_USD_CNY = 7.2


def _fetch_usd_cny() -> float:
    """返回 USD→CNY 汇率 (缓存值即时返回, 过期由后台线程刷新, 不阻塞请求)."""
    now = time.time()
    if now - _exchange_cache["at"] >= _EXCHANGE_TTL and not _exchange_refreshing.is_set():
        _exchange_refreshing.set()
        threading.Thread(target=_refresh_exchange_async, daemon=True,
                         name="gousage-fx").start()
    return _exchange_cache["usd_cny"]


def _refresh_exchange_async() -> None:
    """后台刷新汇率: 成功按 TTL 缓存, 失败短重试 (5 分钟), 不阻塞调用方."""
    try:
        import urllib.request
        req = urllib.request.Request(
            "https://open.er-api.com/v6/latest/USD",
            headers={"User-Agent": "GoGauge/1.0", "Accept": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
        rate = float(data.get("rates", {}).get("CNY") or 0)
        if rate > 0:
            _exchange_cache.update(at=time.time(), usd_cny=rate)
        else:
            _exchange_cache["at"] = time.time() - _EXCHANGE_TTL + 300
    except Exception:  # noqa: BLE001 网络失败: 短 TTL 重试, 保留旧值
        _exchange_cache["at"] = time.time() - _EXCHANGE_TTL + 300
    finally:
        _exchange_refreshing.clear()


def _sync_progress_snapshot() -> dict[str, Any]:
    with _sync_lock:
        return dict(_sync_state)


def _set_phase(phase: str, message: str = "") -> None:
    # 只更新 phase/message, 刻意**不**碰 running.
    #
    # running 是同步的单飞闸门, 只能由 sync_usage 的进入/退出来置位与清零.
    # 过去这里写 running = (phase == "usage"), 而 _sync_one_account 在账号失败时
    # 会从 sync_usage 的账号循环内部回调 _set_phase("error") —— 闸门于是被中途
    # 放开, 第二个 POST /api/sync 会被放行并另起一个线程, 两个线程并发写同一批
    # 记录: 新增计数重复累加、增量判定失效, 并发写还可能撞 "database is locked".
    #
    # 配额刷新 (见 _ensure_quota_async) 是独立的非阻塞后台线程, 同样不该改这里.
    with _sync_lock:
        _sync_state["phase"] = phase
        _sync_state["message"] = message


# ---------------------------------------------------------------------------
# 认证失效识别 (同步状态只落错误文案, 接口层补结构化标记给前端引导重新登录)
# ---------------------------------------------------------------------------

# 两个 provider 的 401/403 文案: opencode "登录已过期，请重新登录" /
# commandcode "认证失败 (HTTP 401)，请重新登录" (见各自 *_api.py 的 AuthError).
_AUTH_ERROR_MARKERS = (
    "登录已过期",
    "重新登录",
    "认证失败",
    "HTTP 401",
    "HTTP 403",
    "Unauthorized",
    "unauthorized",
)


def _is_auth_error(message: Any) -> bool:
    """错误文案是否表示登录凭证失效 (这类失败重试无意义, 必须重新登录)."""
    text = str(message or "")
    return any(marker in text for marker in _AUTH_ERROR_MARKERS)


def _sync_state_payload(account_id: Optional[int] = None) -> dict[str, Any]:
    """同步状态 + auth_error 标记.

    ``last_sync_error`` 是库里唯一跨重启保留的失败原因; 首页错误条、顶栏状态、
    账号菜单的「登录已过期」标记都依赖它, 因此在此统一贴一个结构化布尔值,
    避免前端各调用点各自写正则 (文案随 provider/语言变化时会漏).
    """
    state = db.get_sync_state(account_id)
    if not state:
        return {}
    enriched = dict(state)
    enriched["auth_error"] = _is_auth_error(enriched.get("last_sync_error"))
    return enriched


def _accounts_payload() -> list[dict[str, Any]]:
    """账号列表 + 每账号的同步认证失效标记 (用户菜单/设置页显示「登录已过期」)."""
    accounts = db.list_accounts()
    for acc in accounts:
        sync_state = _sync_state_payload(acc.get("id")) if acc.get("has_token") else {}
        acc["last_sync_status"] = sync_state.get("last_sync_status")
        acc["last_sync_error"] = sync_state.get("last_sync_error")
        acc["auth_error"] = bool(sync_state.get("auth_error"))
    return accounts


# ---------------------------------------------------------------------------
# 导出/导入路径授权 (confused deputy 防护)
# ---------------------------------------------------------------------------
#
# /api/export/csv、/api/backup/* 过去直接采用请求里的绝对路径写文件, 而本地 HTTP
# 层没有任何鉴权 (只有 Host/Origin 回环校验). 于是同机任意进程可以 POST 一个路径,
# 让本应用以**登录用户**的权限覆写任意可写文件 (已实测覆盖未选中的既有文件).
#
# 真实路径只来自用户在系统对话框里的选择 —— pywebview 的 pick_save_path /
# pick_open_path 与 HTTP 服务同进程, 对话框选中时把路径登记进来, HTTP 侧只认
# 登记过的路径. 前端契约不变 (仍回传路径字符串), 差别只在于路径必须经用户点头.
#
# 授权按**用途**分开: 保存对话框选中的路径只能作导出目标, 打开对话框选中的只能
# 作导入来源. 否则用户为导入点过的那份文件, 在 TTL 内还能被当成导出目标覆写 ——
# 用户点头的是"读它", 不是"覆盖它". 用途由发起对话框的 js_api 方法给定.

APPROVAL_SAVE = "save"  # 系统保存对话框: /api/export/csv、/api/backup/export
APPROVAL_OPEN = "open"  # 系统打开对话框: /api/backup/import

_APPROVED_PATHS: dict[tuple[str, str], float] = {}
_APPROVED_TTL_SEC = 300.0
_approved_lock = threading.Lock()


def _real_path(path: str) -> str:
    return os.path.normcase(os.path.realpath(os.path.abspath(str(path))))


def approve_path(path: str, purpose: str) -> None:
    """登记用户在系统对话框中亲自选定的路径 (由 js_api 按用途调用)."""
    real = _real_path(path)
    now = time.time()
    key = (purpose, real)
    with _approved_lock:
        for old, exp in list(_APPROVED_PATHS.items()):
            if exp < now:
                del _APPROVED_PATHS[old]
        _APPROVED_PATHS[key] = now + _APPROVED_TTL_SEC


def resolve_approved_path(raw: Any, purpose: str) -> Optional[str]:
    """按用途把请求路径解析为已登记路径; 未登记 / 用途不符 / 已过期返回 None."""
    if not raw:
        return None
    try:
        real = _real_path(raw)
    except (TypeError, ValueError):
        return None
    key = (purpose, real)
    now = time.time()
    with _approved_lock:
        exp = _APPROVED_PATHS.get(key)
        if exp is None or exp < now:
            _APPROVED_PATHS.pop(key, None)
            return None
        return real


# ---------------------------------------------------------------------------
# 同步执行
# ---------------------------------------------------------------------------


def invalidate_quota_cache(account_id: Optional[int] = None) -> None:
    """凭证变更 (登录/重新登录/新增账号) 后丢弃配额缓存, 让面板按新凭证立即重拉.

    否则在 QUOTA_CACHE_TTL 内仍会读到旧凭证的结果 (通常是 401 失败值), 界面
    表现为"重新登录成功但配额依旧是空的". 在途刷新线程的写回由
    _fetch_quota_with_cache 的缓存槽 identity 校验拦下, 不会把旧凭证结果塞回.
    """
    with _quota_gate:
        if account_id is None:
            _quota_cache.clear()
        else:
            _quota_cache.pop(int(account_id), None)
            # 放行后续刷新: 不清则 _ensure_quota_async 会认为"已有线程在跑"而不重拉
            _quota_refreshing.discard(int(account_id))


def _fetch_quota_with_cache(account_id: int, token: str, workspace_hint: str, provider: str = PROVIDER_OPENCODE) -> dict[str, Any]:
    slot = _quota_cache.setdefault(account_id, {"at": 0.0, "data": None})
    now = time.time()
    if slot["data"] and now - slot["at"] < QUOTA_CACHE_TTL:
        return slot["data"]
    if provider == PROVIDER_COMMANDCODE:
        result = cc_fetch_quota(token)
    else:
        result = fetch_quota(token, workspace_hint)
    data = result.to_dict()
    # 缓存槽已被凭证变更清掉 (relogin): 丢弃本次结果, 否则旧 token 的结果会落进
    # 新槽并在 TTL 内被当成新凭证的配额返回
    if _quota_cache.get(account_id) is not slot:
        return data
    # 取**请求前**的 now 会让实际有效期变成 TTL + 本次网络耗时, 慢网下配额
    # 比声明的 30s 更久不刷新; 取请求后的时刻才是"多久之后可再拉"的真实起点
    slot["at"] = time.time()
    slot["data"] = data
    _record_cycle_bounds(account_id, data)
    return data


def _record_cycle_bounds(account_id: int, quota: dict[str, Any]) -> None:
    """配额拉取成功后持久化计费周期边界 (供「本周期」筛选取起点).

    真实周期 (GOAT subscriptions / Go 的 access.startsAt·endsAt) 一律落库 —— 只有
    「下次重置」的旧口径要靠回推推算, 而 Go 月度周期实测按自然月 (31 天), 回推
    30 天会得到未来起点、「本周期」筛出 0 条. 两者都记录: 真实周期缺位时
    (老接口/异常响应) 回推路径仍有新鲜的「下次重置」兜底.

    计费周期起点是**聚合口径的一部分** (period="month" 的 WHERE 起点取自
    monthly_cycle_start), 所以它一变就必须让聚合缓存失效: 否则首次拉到真实周期
    后「本周期」还会停在按滚动 30 天算出的旧值.
    """
    try:
        before = db.monthly_cycle_start(account_id)
        if quota.get("period_start") and quota.get("period_end"):
            db.record_period_bounds(account_id, quota["period_start"], quota["period_end"])
        for window in quota.get("windows") or []:
            # P3-19: 窗口身份用 API 客户端提供的稳定 kind ("rolling"/"weekly"/
            # "monthly"), 不再拿展示文案 "Monthly" 当协议 —— 文案本地化/改名
            # 会静默破坏周期落库. 旧响应/旧测试无 kind 时回退 label 兼容.
            kind = str(window.get("kind") or "").strip().lower()
            label = str(window.get("label") or "").strip()
            if (kind == "monthly" or (not kind and label == "Monthly")) and window.get("reset_at"):
                db.record_monthly_reset(account_id, window["reset_at"])
                break
        if db.monthly_cycle_start(account_id) != before:
            bump_data_generation(account_id)
    except Exception:  # noqa: BLE001 持久化失败不影响配额返回
        pass


def _parse_exclude_models(query: dict[str, list[str]]) -> list[str]:
    """「排除模型」查询参数清洗 (dashboard 与 model_trend 同一口径).

    可重复查询参数, 逐项去空白/去重, 长度与数量设上限防止超长 WHERE 拖慢聚合.
    """
    exclude: list[str] = []
    for raw in query.get("exclude_models", []):
        name = (raw or "").strip()
        if name and len(name) <= 200 and name not in exclude:
            exclude.append(name)
        if len(exclude) >= 50:
            break
    return exclude


def _attach_forecast(quota: Optional[dict[str, Any]]) -> Optional[dict[str, Any]]:
    """给配额窗口附加打满预测 (window.forecast), 供首页三窗口展示.

    不改动缓存对象: 复制一层 dict, 缓存里存的仍是接口原始形状.
    """
    if not quota or not quota.get("success") or not quota.get("windows"):
        return quota
    period_start, period_end = quota.get("period_start"), quota.get("period_end")
    payload = dict(quota)
    payload["windows"] = []
    for window in quota["windows"]:
        item = dict(window)
        # 无重置时间 = 窗口未开始 (见 opencode_api.parse_go_status): 没有已过时间,
        # 速率外推无从谈起 —— reset_in_sec 此时为 0, 硬算会把整窗当样本得出「不会打满」
        item["forecast"] = (
            forecast.window_forecast(
                used=window.get("used"),
                reset_in_sec=window.get("reset_in_sec"),
                window_len=forecast.window_len_sec(
                    window.get("label") or "", period_start, period_end
                ),
            )
            if window.get("reset_at")
            else None
        )
        payload["windows"].append(item)
    return payload


# ---------------------------------------------------------------------------
# usage 聚合缓存 (只缓存「由 usage 数据聚合出来的部分」)
# ---------------------------------------------------------------------------
#
# dashboard 的 totals/today/daily/trend/today_trend/models、/api/heatmap、
# /api/model_trend 与 list_models 都是对 usage_records/usage_charts 的纯聚合:
# 20 万行档单次 dashboard 270~600ms, 而前端连点 range pill / 模型图例会重复打同一
# 接口. 这里按「(账号, 口径) → 聚合结果」做进程内缓存.
#
# 边界 (最容易踩的坑): **只缓存聚合本身**. quota (来自 _quota_cache, 30s TTL)、
# progress、sync、account、logged_in、accounts_*、exchange_rate、server_time
# 一律每次请求实时计算再合并 —— 整包缓存会让配额条卡死在旧值、同步进度不动.
#
# 失效靠三层:
#   1. 「数据代数」_agg_gen: 任何写 usage 数据的路径 (同步收尾 / 退出 / 删号 /
#      导入备份 / 改同步窗口) bump 一次; 命中条件 = 键相同 **且** 代数相同;
#   2. 缓存键带本地日期: today/7d/热力图等是 date('now','localtime') 相对窗口,
#      跨零点必须整体失效, 否则「今天」会永远停在昨天;
#   3. _AGG_CACHE_TTL 兜底: 未预期的时间相关输入 (计费周期滚动等) 最多陈旧 5 分钟.
# 另外: 同步进行中不读不写缓存 (聚合结果正在滚动变化, 保持改动前的实时语义).

_AGG_CACHE_MAX = 64  # 容量上限 (FIFO 淘汰): 防账号 × 口径组合无界增长
_AGG_CACHE_TTL = 300.0  # 兜底 TTL (秒): 时间相关输入的最长陈旧时间
_agg_lock = threading.Lock()  # ThreadingHTTPServer 每请求一线程, 缓存读写必须加锁
_agg_cache: "OrderedDict[tuple, tuple[int, float, Any]]" = OrderedDict()  # key -> (gen, at, value)
_agg_gen: dict[Any, int] = {}  # 数据代数 {account_id: gen} / {None: 全局 gen}


def bump_data_generation(account_id: Optional[int] = None) -> None:
    """数据代数 +1, 让相关聚合缓存整体失效 (任何写 usage 数据的路径都要调用).

    account_id=None 表示全局失效 (导入备份等可能跨账号写入的路径).
    """
    key: Any = None if account_id is None else int(account_id)
    with _agg_lock:
        _agg_gen[key] = _agg_gen.get(key, 0) + 1


def _agg_generation_locked(aid: Any) -> int:
    gen = _agg_gen.get(None, 0)
    if aid is not None:
        gen += _agg_gen.get(aid, 0)
    return gen


def _agg_generation(aid: Any) -> int:
    with _agg_lock:
        return _agg_generation_locked(aid)


def _sync_running() -> bool:
    with _sync_lock:
        return bool(_sync_state.get("running"))


def _agg_day() -> str:
    """缓存键的日期分量: 相对时间窗口 (今天 / 近 N 天) 跨零点必须失效."""
    return time.strftime("%Y-%m-%d")


def _agg_cached(key: tuple, producer: Callable[[], Any]) -> Any:
    """读聚合缓存; 未命中则调用 producer 生成并回写. 线程安全 + 容量上限.

    key[0] 必须是账号 id (失效代数按账号记账).
    """
    # 同步进行中: 聚合结果正随落库滚动变化, 不读也不写 —— 保持与改动前一致的实时语义
    if _sync_running():
        return producer()
    aid = key[0]
    gen = _agg_generation(aid)
    now = time.time()
    with _agg_lock:
        hit = _agg_cache.get(key)
        if hit is not None and hit[0] == gen and now - hit[1] < _AGG_CACHE_TTL:
            _agg_cache.move_to_end(key)
            return hit[2]
    value = producer()
    with _agg_lock:
        # 生成期间数据变了 (代数前移) 就不写回: 否则同步前的旧值会被标成新代, 更陈旧
        if _agg_generation_locked(aid) == gen:
            _agg_cache[key] = (gen, time.time(), value)
            _agg_cache.move_to_end(key)
            while len(_agg_cache) > _AGG_CACHE_MAX:
                _agg_cache.popitem(last=False)  # FIFO 淘汰最旧
    return value


def _dashboard_aggregates(
    active_id: Optional[int],
    period: str,
    exclude_models: list[str],
    peak_split: bool = False,
) -> dict[str, Any]:
    """dashboard 里由 usage 数据聚合出来的部分 (可缓存); 易变字段由调用方实时合并."""
    # 显式透传 active_id: 各聚合内部若收到 None 会各自重跑
    # get_active_account_id() (settings 读取 + JSON 解析 + MIN(id) 查询),
    # 一次 dashboard 会重复 7 次.
    totals_period = db.totals(period, active_id, exclude_models)
    # 首页默认 range 即 today: 此时 totals(period) 与 totals("today") 是同一个查询,
    # 复用结果省一次聚合 (弱机上聚合是 dashboard 的 CPU 大头)
    totals_today = (
        totals_period if period == "today" else db.totals("today", active_id, exclude_models)
    )
    # 近 7 天趋势是 30 天序列的后缀子集: 一次聚合切片复用, 省一条按天 GROUP BY
    daily30 = db.daily_stats(30, active_id, exclude_models)
    return {
        "totals": totals_period,
        "today": totals_today,
        "daily": daily30[-7:],  # 每日趋势固定显示近 7 天
        "trend": daily30,  # 用量趋势 (费用/请求双轴)
        "today_trend": db.today_trend(active_id),  # 今日 24 小时趋势
        # models 始终全量: 环形图需保留被排除模型 (图例删除线 + 点击即加回),
        # 排行由前端按 excluded_models 过滤; 排除只作用于 totals/trend 聚合.
        # 峰谷分档只影响统计页 —— 首页请求不带 peak_split, 模型构成保持整条.
        "models": db.model_stats(period, active_id, peak_split=peak_split),
    }


def _ensure_quota_async(account_id: Optional[int] = None) -> None:
    """若该账号配额缓存过期, 在后台线程刷新 (不阻塞 dashboard 响应, 防重入).

    支持任意账号 (非活跃账号凭证从 accounts 表直接读取, 供账户总览面板使用).
    """
    aid = account_id or db.get_active_account_id()
    if not aid:
        return
    slot = _quota_cache.get(aid)
    now = time.time()
    if slot and slot["data"] and now - slot["at"] < QUOTA_CACHE_TTL:
        return
    token, workspace_hint, provider = db.get_account_credentials(aid)
    if not token:
        return
    # check-then-add 原子化: 并发 dashboard 请求只放一个刷新线程过去
    with _quota_gate:
        if aid in _quota_refreshing:
            return  # 该账号已有刷新线程在跑
        _quota_refreshing.add(aid)

    def worker() -> None:
        try:
            # 失败也写入缓存 (None), TTL 内不再重试, 避免前端无限刷新
            _fetch_quota_with_cache(aid, token, workspace_hint, provider)
        except Exception:  # noqa: BLE001
            # 缓存槽已被凭证变更清掉时不再回写 (也不重建): 让下次请求按新凭证重拉
            slot = _quota_cache.get(aid)
            if slot is None:
                return
            if slot.get("data"):
                # 保留上次成功的配额 (界面不闪空), 仅把时间戳拨到短退避点:
                # 30s 后才允许后台再试, 不随每个请求都触发刷新线程
                slot["at"] = time.time() - QUOTA_CACHE_TTL + 30.0
            else:
                slot["at"] = time.time()
                slot["data"] = None
        finally:
            _quota_refreshing.discard(aid)

    threading.Thread(target=worker, daemon=True, name="gousage-quota").start()


def _max_pages_for(mode: str) -> int:
    """全量/增量的页数上限 (两种 provider 共用, 避免各自定义漂移)."""
    return MAX_FULL_PAGES if mode == "full" else INCREMENTAL_PAGES


def _window_boundary_hit(records: Any, mode: str, window_days: Optional[int]) -> bool:
    """全量同步时判断本页是否已越过同步范围边界 (最早记录早于 今天-window_days).

    该页整页保留后再停止: 保证边界附近不丢数据, 又不继续向更早翻页.
    """
    if mode != "full" or window_days is None:
        return False
    earliest = min((r.created_at for r in records), default="")
    if not earliest:
        return False
    try:
        et = datetime.fromisoformat(earliest.replace("Z", "+00:00"))
    except (ValueError, TypeError):
        return False
    return et < datetime.now(timezone.utc) - timedelta(days=window_days)


def _incremental_done(inserted: int, empty_batches: int, mode: str) -> tuple[bool, int]:
    """增量模式「两批 0 新增即追平」判定 —— **仅用于 since 未知的回退路径**
    (账号还没有游标) 与 commandcode 分支.

    since 已知时不能再用这条: 本地数据中间若存在缺口, 翻到已知数据段就会连出两批
    0 新增而提前停, 越不过缺口 —— 正是本次"自动同步漏数据"的直接放大器。已知 since
    时改为翻到 since 边界为止 (`_oldest_record_ms` <= since)。
    """
    if mode == "incremental" and inserted == 0:
        empty_batches += 1
        return empty_batches >= 2, empty_batches
    return False, 0


def _oldest_record_ms(records: Any) -> Optional[int]:
    """本页最早记录的毫秒时间戳 (解析失败/空页返回 None)."""
    oldest = ""
    for r in records:
        created = getattr(r, "created_at", "") or ""
        if created and (not oldest or created < oldest):
            oldest = created
    if not oldest:
        return None
    stamp = iso_to_ms(oldest)
    return stamp if stamp > 0 else None


def _reached_since_boundary(records: Any, since_ms: Optional[int]) -> bool:
    """增量窗口是否已从最新记录连续翻到 since 边界 (本页最早记录已不晚于 since).

    这是增量同步的正确停止点: 只要还没越过 since, 中间哪怕命中已入库的旧数据
    (inserted==0) 也必须继续翻 —— 否则本地缺口永远补不上。
    """
    if since_ms is None or since_ms <= 0:
        return False
    oldest_ms = _oldest_record_ms(records)
    return oldest_ms is not None and oldest_ms <= since_ms


def _finish_sync(
    account_id: int,
    total_inserted: int,
    pages: int,
    *,
    failed_pages: int = 0,
    charts_ok: bool = True,
    retention_days: Optional[int] = None,
    truncated: bool = False,
    full_mode: bool = False,
) -> dict[str, Any]:
    """两种 provider 共用的收尾: 按失败维度写状态并构造返回体.

    统一 partial 语义 (此前 opencode 报 partial, commandcode 分支另有措辞,
    且失败信息不一致), 保证前端看到同一种状态形状. retention_days 是
    opencode 控制台接口上报的明细保留天数 (commandcode 无此概念, 传 None).

    ``truncated``: 本轮因**页数预算耗尽**提前结束 (游标未到底/未到 since 边界),
    数据不完整. 必须记 partial 而不是 ok —— 旧实现把它当成功, 而收尾会刷新游标,
    下一轮 since 直接越过未拉的区域, 缺口只能手动全量同步才补得回来.

    数据不完整的收尾 (failed_pages/truncated) 一律 ``advance_cursor=False``:
    保留旧游标, 下一轮从同一窗口继续补拉, 直到补齐后再由 ok 收尾前移游标.
    """
    # 本节已写入 usage 明细/聚合 (含按窗口裁剪): 聚合缓存必须失效, 否则同步
    # 完成后 dashboard 仍是同步前的旧数. 所有收尾 (ok/partial/失败) 都要失效,
    # 所以放在最前面按账号 bump 一次.
    bump_data_generation(account_id)
    if failed_pages:
        msg = "完成, 但翻页中断 (数据不完整, 下次同步自动继续补拉; 如持续出现可手动全量同步)"
        db.update_sync_state("partial", msg, total_inserted, account_id,
                             advance_cursor=False)
        return {"ok": True, "partial": True, "failed_pages": failed_pages,
                "message": msg, "inserted": total_inserted, "pages": pages}
    if truncated:
        msg = "达到单轮翻页上限 (数据不完整, 下次同步继续补拉; 如持续出现可手动全量同步)"
        db.update_sync_state("partial", msg, total_inserted, account_id,
                             advance_cursor=False)
        return {"ok": True, "partial": True, "truncated": True, "message": msg,
                "inserted": total_inserted, "pages": pages}
    if not charts_ok:
        # 明细已完整, 只是聚合快照缺失: 游标照常推进 (游标语义只约束明细).
        msg = "完成, 但聚合数据拉取失败 (统计暂缺全周期数据, 下次同步自动重试)"
        db.update_sync_state("partial", msg, total_inserted, account_id)
        return {"ok": True, "partial": True, "message": msg,
                "inserted": total_inserted, "pages": pages}
    db.update_sync_state("ok", None, total_inserted, account_id)
    if full_mode:
        # 全量跑完 (含历史缺口修复) 才算一次"校准完成", 供 AUTO_FULL_SYNC_DAYS 节流
        db.mark_full_sync_done(account_id)
    return {"ok": True, "inserted": total_inserted, "pages": pages,
            "retention_days": retention_days}


def _sync_one_account(
    account_id: int, name: str, mode: str, window_days: Optional[int]
) -> dict[str, Any]:
    """同步单个账号的用量记录 (显式传入账号上下文, 按 provider 分流)."""
    # 凭证经 _storage_decode 解出 (frozen 下库内为加密形态)
    token_str, workspace_hint, provider = db.get_account_credentials(account_id)
    if not token_str:
        return {"ok": False, "error": "未登录"}
    workspace_id = workspace_hint

    with _sync_lock:
        _sync_state.update(account=name)

    try:
        # commandcode: 无 workspace 概念, 游标翻页; opencode: 页式 + workspace 解析
        if provider == PROVIDER_COMMANDCODE:
            return _sync_one_cc_account(account_id, name, token_str, mode, window_days)

        # ---------- opencode: /console/api 游标分页 (按时间倒序, 无法并发跳页) ----------
        # 确保工作区 ID 已解析
        try:
            resolved = resolve_workspace_id(workspace_id, token_str)
            if not workspace_id.startswith("wrk_"):
                workspace_id = resolved
                db.save_resolved_workspace(resolved, account_id)
        except (AuthError, OpenCodeAPIError) as exc:
            _set_phase("error", f"[{name}] 工作区解析失败: {exc}")
            db.update_sync_state("error", str(exc), 0, account_id, advance_cursor=False)
            return {"ok": False, "error": str(exc)}

        total_inserted = 0
        max_pages = _max_pages_for(mode)
        page = 0
        cursor: Optional[str] = None
        empty_pages = 0
        empty_record_pages = 0
        failed_pages = 0
        page_retries = 0
        window_boundary_reached = False
        reached_since = False
        exhausted = False
        retention_days: Optional[int] = None

        # 增量同步: 只取最新记录之后的一段时间 (重叠 1 小时防边界漏记),
        # 命中不到旧数据就不会去翻历史页, 既快又少请求
        since_ms: Optional[int] = None
        if mode != "full":
            newest_local = (db.get_sync_state(account_id) or {}).get("newest_record_at")
            if newest_local:
                stamp = iso_to_ms(newest_local) - INCREMENTAL_OVERLAP_MS
                since_ms = stamp if stamp > 0 else None

        while page < max_pages:
            with _sync_lock:
                _sync_state["page"] = page
            try:
                usage_page = fetch_usage_page(
                    token_str, workspace_id, cursor=cursor, limit=PAGE_LIMIT,
                    since_ms=since_ms,
                )
            except AuthError as exc:
                _set_phase("error", f"[{name}] {exc}")
                db.update_sync_state("error", str(exc), total_inserted, account_id,
                                     advance_cursor=False)
                return {"ok": False, "error": str(exc), "partial_inserted": total_inserted}
            except OpenCodeAPIError as exc:
                # 首页即失败 -> 整体报错; 翻页中途失败 -> 同一游标重试, 仍失败则保留已入库数据
                if page == 0:
                    _set_phase("error", f"[{name}] {exc}")
                    db.update_sync_state("error", str(exc), 0, account_id,
                                         advance_cursor=False)
                    return {"ok": False, "error": str(exc)}
                if page_retries < PAGE_RETRIES:
                    page_retries += 1
                    time.sleep(1.5 * page_retries)
                    continue
                failed_pages += 1
                break

            page += 1
            page_retries = 0
            if usage_page.retention_days:
                retention_days = usage_page.retention_days
            records = usage_page.records

            inserted = 0
            if records:
                empty_record_pages = 0
                # 同步范围: 全量拉取时, 若本页最早记录早于窗口边界 -> 该页保留后停止
                # (与 commandcode 分支共用同一判定, 此前这里内联了一份等价逻辑)
                if _window_boundary_hit(records, mode, window_days):
                    window_boundary_reached = True
                # 增量正确停止点: 已从最新连续翻到 since 边界 (本页最早记录 <= since).
                # 在此之前, 即使本页全是已入库记录 (inserted==0) 也必须继续翻 ——
                # 本地中间的缺口正是靠这段连续翻页补上的.
                if mode != "full" and _reached_since_boundary(records, since_ms):
                    reached_since = True
                inserted = db.insert_usage_records(
                    [r.to_db_dict() for r in records], account_id
                )
                total_inserted += inserted
                with _sync_lock:
                    _sync_state["inserted"] = total_inserted
            else:
                # 过滤后 records 为空 ≠ 服务端没有数据了: request-logs 一页可能
                # 100 条全是 category=api 的控制台 self-call, 被 parse_request_logs
                # 过滤掉。只有原始 items 本身为空才算真正的空页; 用过滤后的空
                # 判「到底」会在缺口中间提前收尾 → 游标前移 → 缺口永久化。
                if usage_page.raw_item_count > 0:
                    empty_record_pages = 0
                else:
                    empty_record_pages += 1
                    if empty_record_pages >= 2:
                        exhausted = True
                        break
            # 「连续两批 0 新增」兜底只在 since 未知 (账号还没有游标) 时使用;
            # since 已知时它会被「已知数据段」提前触发, 越过缺口后游标前移 ——
            # 这正是自动增量同步漏数据的放大器, 必须让位给 since 边界判定.
            if mode == "incremental" and since_ms is None:
                if not records and usage_page.raw_item_count > 0:
                    # 过滤后的空页 (整页 api-only) 不是「已追平」的证据: 它说明游标
                    # 后面还有数据, 只是全被 category=api 过滤掉了. 必须清零空批计数,
                    # 否则无游标的首轮同步遇到连续两页 api-only 仍会提前收尾并前移
                    # 游标 → 缺口永久跳过.
                    empty_pages = 0
                    stop = False
                else:
                    stop, empty_pages = _incremental_done(inserted, empty_pages, mode)
            else:
                stop = False

            cursor = usage_page.next_cursor
            if not cursor:
                exhausted = True
                break  # 已到最早一条
            if window_boundary_reached:
                break
            if reached_since:
                break
            if stop:
                exhausted = True
                break

        # 因页数预算耗尽提前结束 (游标没到底 / 没到窗口或 since 边界) = 本轮数据不完整.
        # 旧实现静默写 ok 并前移游标, 缺口从此只能手动全量同步补回 —— 必须显式 partial,
        # 且收尾不推进游标, 让下一轮从同一窗口继续补拉.
        truncated = (
            page >= max_pages
            and not exhausted
            and not window_boundary_reached
            and not reached_since
        )

        # 同步只按范围取数, 不裁剪本地存量: window_days 是取数范围, 不是保留期.
        # 过期数据只能由设置页「按同步范围清理」显式删除 (删除不可恢复).

        # 顺带刷新该账号的 key 显示名称缓存 (合并写入: key_id 全局唯一,
        # 多账号各补各的条目; 单账号失败不影响已有缓存).
        # 24h 内不重复拉取: keys 页面是一个完整网络请求 + settings 整包读改写,
        # 而名称变化极少, 没必要每轮增量同步都跑一遍.
        now = time.time()
        if now - _key_names_fetched_at.get(account_id, 0.0) > KEY_NAMES_REFRESH_SEC:
            try:
                fresh_keys = fetch_key_names(token_str, workspace_id)
                merged = dict(db.get_key_names())
                merged.update(fresh_keys)
                db.save_key_names(merged)
                _key_names_fetched_at[account_id] = now
            except Exception:  # noqa: BLE001
                pass

        return _finish_sync(account_id, total_inserted, page,
                            failed_pages=failed_pages, retention_days=retention_days,
                            truncated=truncated, full_mode=(mode == "full"))
    except Exception as exc:  # noqa: BLE001
        db.update_sync_state("error", str(exc), 0, account_id, advance_cursor=False)
        return {"ok": False, "error": str(exc)}


def _sync_one_cc_account(
    account_id: int, name: str, token: str, mode: str, window_days: Optional[int]
) -> dict[str, Any]:
    """同步单个 Command Code 账号: 明细游标翻页 + charts 全周期聚合落库."""
    total_inserted = 0
    pages = 0
    cursor: Optional[str] = None
    empty_batches = 0
    failed_pages = 0
    window_boundary_reached = False
    exhausted = False

    max_pages = _max_pages_for(mode)
    try:
        while pages < max_pages:
            with _sync_lock:
                _sync_state["page"] = pages
            try:
                records, next_cursor = cc_fetch_usage_page(token, cursor, PAGE_SIZE)
            except (CCAuthError, CommandCodeAPIError) as exc:
                if mode == "incremental":
                    _set_phase("error", f"[{name}] 第 {pages + 1} 页拉取失败: {exc}")
                    db.update_sync_state("error", str(exc), total_inserted, account_id,
                                         advance_cursor=False)
                    return {"ok": False, "error": str(exc), "partial_inserted": total_inserted}
                failed_pages += 1
                break
            if not records:
                exhausted = True
                break  # 没有更多数据

            if _window_boundary_hit(records, mode, window_days):
                window_boundary_reached = True

            inserted = db.insert_usage_records(
                [r.to_db_dict() for r in records], account_id
            )
            total_inserted += inserted
            pages += 1
            with _sync_lock:
                _sync_state["inserted"] = total_inserted

            if window_boundary_reached:
                break
            # 游标翻页: 无 next_cursor 即到底
            if not next_cursor:
                exhausted = True
                break
            stop, empty_batches = _incremental_done(inserted, empty_batches, mode)
            if stop:
                exhausted = True
                break
            cursor = next_cursor

        # 页数预算耗尽且游标没到底/没到窗口边界 = 本轮明细不完整 (同 opencode 分支)
        truncated = pages >= max_pages and not exhausted and not window_boundary_reached

        # 同步只按范围取数, 不裁剪本地存量 (同 opencode 分支)

        # commandcode 无 key 名称概念, 不需要 fetch_key_names

        # charts 聚合 (全计费周期, 模型×5min 桶): 补全明细接口 24h/100 条之外的
        # 历史统计 (统计面板的 totals/趋势/模型占比以聚合表为准). 独立容错:
        # 失败仅标记 partial, 不影响已落库明细, 下次同步自动重试.
        charts_ok = True
        try:
            chart_rows = cc_fetch_usage_charts(token)
            db.insert_usage_charts([r.to_db_dict() for r in chart_rows], account_id)
        except Exception:  # noqa: BLE001
            charts_ok = False

        return _finish_sync(
            account_id, total_inserted, pages,
            failed_pages=failed_pages, charts_ok=charts_ok,
            truncated=truncated, full_mode=(mode == "full"),
        )
    except Exception as exc:  # noqa: BLE001
        db.update_sync_state("error", str(exc), total_inserted, account_id,
                             advance_cursor=False)
        return {"ok": False, "error": str(exc), "partial_inserted": total_inserted}


def sync_usage(mode: str = "incremental") -> dict[str, Any]:
    """同步用量记录.

    - incremental: 顺序轮询所有已登录账号 (各账号独立游标/状态)
    - full: 仅对当前活跃账号全量拉取
    进度快照在原有字段上追加 account (当前正在同步的账号名), 前端兼容旧字段.
    """
    # N4: 备份导入持写锁期间不启动新同步 —— 否则本线程读 settings/写记录会
    # 排队等锁, 15s busy_timeout 用尽后报 "database is locked" (用户看到同步
    # 失败). 路由层已 409, 这里兜住直达调用 (自动同步定时器/测试/后台线程).
    if backup.is_importing():
        return {"ok": False, "error": "导入进行中"}
    window_days = db.get_settings().get("window_days")

    if mode == "full":
        aid = db.get_active_account_id()
        targets = [(aid, db.get_account().get("name") or f"#{aid}")] if aid and db.get_token() else []
    else:
        targets = [
            (a["id"], a["name"]) for a in db.list_accounts() if a["has_token"]
        ]
    if not targets:
        return {"ok": False, "error": "未登录"}

    with _sync_lock:
        if _sync_state["running"]:
            return {"ok": False, "error": "已有同步任务进行中"}
        _sync_state.update(running=True, mode=mode, page=0, inserted=0, phase="usage", message="")

    try:
        total_inserted = 0
        errors: list[str] = []
        partial = False
        partial_messages: list[str] = []
        pages = 0
        calibrated = 0
        # 单账号失败不中断整轮同步: 此前 incremental 直接 return, 导致首个
        # token 过期的账号会永久阻塞其后所有账号的自动同步 (定时器每轮撞同一处).
        for aid, name in targets:
            # 自动全量校准: 该账号距上次成功全量已超过 AUTO_FULL_SYNC_DAYS (或从未全量)
            # 时, 本轮用 full 模式重扫 —— 修掉旧版本遗留的缺口、服务端迟到记录与失败页
            # 残留。只在 incremental 轮询里做: 用户手动点「全量同步」语义不变。
            run_mode = mode
            if mode == "incremental" and db.full_sync_due(aid, AUTO_FULL_SYNC_DAYS):
                run_mode = "full"
                calibrated += 1
                _set_phase("usage", f"[{name}] 自动全量校准中…")
            result = _sync_one_account(aid, name, run_mode, window_days)
            total_inserted += int(result.get("inserted") or 0)
            pages += int(result.get("pages") or 0)
            if not result.get("ok"):
                errors.append(f"[{name}] {result.get('error') or '同步失败'}")
            if result.get("partial"):
                partial = True
                detail = str(result.get("message") or "").strip()
                if detail:
                    partial_messages.append(f"[{name}] {detail}")

        any_error = "; ".join(errors)
        # 全部账号都失败才算整轮失败; 任一成功即为 partial (前端展示警告但不报错)
        if errors and len(errors) == len(targets):
            _set_phase("error", any_error)
            # 同步出错收尾: 失败账号可能已落了一部分页 (如增量翻页中途失败),
            # 明细不清空 -> 聚合缓存必须整体失效, 不能停在同步前的旧值.
            bump_data_generation()
            return {"ok": False, "error": any_error, "partial_inserted": total_inserted}
        if partial or errors:
            if errors:
                msg = "部分账号同步异常"
            elif partial_messages:
                # 透出具体原因 (翻页上限/聚合失败), 前端 partial toast 与错误条都能看到
                msg = partial_messages[0]
            else:
                msg = "完成, 但部分页面拉取失败"
            # phase=partial 而不是 done: 前端据此在同步结束的 toast 里给出警告,
            # 与成功一视同仁会继续"看起来什么都没发生" (旧版正是这样静默的).
            _set_phase("partial", msg)
            # 失败账号的半截落库同样要失效 (成功账号已在 _finish_sync 里 bump 过)
            bump_data_generation()
            return {
                "ok": True, "partial": True, "inserted": total_inserted,
                "pages": pages, "errors": errors,
            }
        done_msg = f"同步完成, 新增 {total_inserted} 条"
        if calibrated:
            done_msg += f" (含 {calibrated} 个账号自动全量校准)"
        _set_phase("done", done_msg)
        return {"ok": True, "inserted": total_inserted, "pages": pages}
    except Exception as exc:  # noqa: BLE001
        _set_phase("error", str(exc))
        bump_data_generation()  # 异常收尾: 状态与数据都可能已变
        return {"ok": False, "error": str(exc)}
    finally:
        # 收尾兜底: 无论走到哪个分支, 本轮之后都不允许再返回同步前的聚合
        # (bump 幂等无害, 一轮里被调用多次只是代数前移).
        # 先 bump 再放开 running: 期间到达的请求会走「同步中不读缓存」分支重算,
        # 不会读到刚好在窗口里残留的旧条目.
        bump_data_generation()
        with _sync_lock:
            _sync_state["running"] = False


def startup_sync_needed() -> bool:
    """启动时是否应立即补一轮同步 (上次同步已过期 / 从未同步 / 上次失败).

    自动同步的周期驱动来自前端的 WebView setInterval: 应用关窗、隐藏到托盘或机器
    休眠期间定时器不跑, 重开后要等一个间隔才补数据 —— 而"长时间没跑"正是缺口
    最大的时候。启动即补一轮能显著缩短这段窗口; 是否进一步升级为全量校准由
    ``sync_usage`` 里的 per-account due 策略决定。
    """
    if not db.get_token():
        return False
    settings = db.get_settings()
    if settings.get("auto_sync") is False:
        return False
    aid = db.get_active_account_id()
    if not aid:
        return False
    state = db.get_sync_state(aid) or {}
    last = state.get("last_sync_at")
    if not last:
        return True
    stamp = iso_to_ms(str(last))
    if stamp <= 0:
        return True
    try:
        interval = int(settings.get("sync_interval_sec") or 300)
    except (TypeError, ValueError):
        interval = 300
    # 至少 60s 才补: 刚同步完立刻重开窗口时不再打一次多余请求
    return (time.time() * 1000 - stamp) > max(60, interval) * 1000


def sync_all_async(mode: str) -> None:
    """后台线程执行 用量同步 (配额由独立后台线程刷新, 不阻塞用量)."""
    def worker() -> None:
        # N4: 导入正在持写锁 -> 本轮直接跳过, 不排队等锁 (否则 15s 后
        # database is locked). 路由层对显式请求返回 409, 这里是自动定时器兜底.
        if backup.is_importing():
            return
        try:
            _ensure_quota_async()  # 触发配额后台刷新 (独立线程, 防重入)
        except Exception:  # noqa: BLE001 配额刷新失败不影响用量同步
            pass
        try:
            result = sync_usage(mode)
        except Exception:  # noqa: BLE001
            _set_phase("error", "同步失败")
            return
        # P3-5: 请求被单飞闸门拒绝 (路由层检查与线程启动之间的竞态) 时不能静默:
        # 把非 ok 结果写进 progress, 前端轮询能看到 "error" 而不是永远停在旧状态.
        # "导入进行中" 是维护态跳过, 不写 error (避免前端误报同步失败).
        if not result.get("ok"):
            error = str(result.get("error") or "")
            if error != "导入进行中":
                _set_phase("error", error or "同步失败")

    thread = threading.Thread(target=worker, daemon=True, name="gousage-sync")
    thread.start()


# ---------------------------------------------------------------------------
# HTTP 服务
# ---------------------------------------------------------------------------

_on_open_login: Optional[Callable[[str, str], None]] = None
_server: Optional[ThreadingHTTPServer] = None

# ---------------------------------------------------------------------------
# 本地 API 随机 token 鉴权 (I4)
# ---------------------------------------------------------------------------
#
# loopback 只是**主机级**共享资源, 不是单用户边界: 同一台机器上的其他 OS 用户 /
# 任意进程用 netstat 就能枚举到本服务的 ephemeral 端口, 读走账号/用量元数据,
# 甚至执行 prune/logout/delete 这些不可恢复操作 (审查已实测 logout 后
# usage_records 10 → 0). main.py 启动时生成每进程随机 token, 经 WebView URL
# fragment 交给前端, 前端每个 /api/* 请求带 X-GoGauge-Token.
#
# 默认 None = 不校验: 现有测试/开发直连 HTTP 的用法保持兼容; 生产入口
# (main.py) 必定设置 token. 静态资源不校验 —— token 本身经 fragment 交付,
# 首屏 HTML/JS 的加载不能要求 header.
_auth_token: Optional[str] = None


def set_auth_token(token: Optional[str]) -> None:
    """设置/清除本地 API 鉴权 token; None/空串表示不鉴权."""
    global _auth_token
    cleaned = (token or "").strip()
    _auth_token = cleaned or None


def auth_token() -> Optional[str]:
    """当前鉴权 token (None = 未启用鉴权)."""
    return _auth_token


def _authorized(handler: BaseHTTPRequestHandler) -> bool:
    """校验 /api/* 请求的 token; 未配置 token 时恒通过."""
    expected = _auth_token
    if not expected:
        return True
    supplied = handler.headers.get("X-GoGauge-Token") or ""
    # compare_digest 要求同类型且 str 仅限 ASCII; 统一编码成 bytes 比较,
    # 非 ASCII 的伪造 header 只会走到"不匹配"而不是抛 TypeError.
    try:
        ok = secrets.compare_digest(supplied.encode("utf-8"), expected.encode("utf-8"))
    except (TypeError, ValueError):
        ok = False
    if ok:
        return True
    _json_response(handler, {"ok": False, "error": "unauthorized"}, 401)
    return False


# 半自动更新下载状态机: idle -> checking -> downloading -> done/no_update/no_asset/error
_update_download: dict[str, Any] = {"state": "idle", "path": "", "error": "", "latest": ""}
_update_lock = threading.Lock()  # 下载状态机原子占位: 防并发双开写坏同一 .part

# 检查更新状态机 (I5): idle -> checking -> done/error.
# 保留原同步 GET /api/update/check (前端旧版/测试依赖), 新增 async+status 供前端
# 轮询: 慢网/被墙时检查更新最坏 51.2s, 远超前端 15s 请求超时 (P2-11).
_update_check: dict[str, Any] = {"state": "idle", "result": None, "error": ""}
_update_check_lock = threading.Lock()


def _start_update_check() -> bool:
    """启动后台检查更新; 已在跑时不重复起线程并返回 True."""
    with _update_check_lock:
        if _update_check["state"] == "checking":
            return True
        _update_check.update(state="checking", result=None, error="")
    threading.Thread(
        target=_update_check_worker, daemon=True, name="gousage-update-check"
    ).start()
    return False


def _update_check_worker() -> None:
    try:
        # 模块级引用 (而非局部 import): 测试可 monkeypatch server.check_update
        result = check_update()
    except Exception as exc:  # noqa: BLE001 网络/解析失败 -> 前端轮询看到 error
        with _update_check_lock:
            _update_check.update(state="error", result=None, error=str(exc)[:300])
        return
    with _update_check_lock:
        _update_check.update(state="done", result=result, error="")


def _update_check_snapshot() -> dict[str, Any]:
    with _update_check_lock:
        return {
            "state": _update_check["state"],
            "result": _update_check["result"],
            "error": _update_check["error"],
        }


def _releases_list_url() -> str:
    """本仓库的 releases 列表页 (I8: 兜底打开列表页, 不再用 /latest)."""
    return f"https://github.com/{updater.REPO}/releases"


def _is_allowed_update_url(url: str) -> bool:
    """只允许打开本仓库的 GitHub releases 页面 (前端传入 check_update 的 release_url).

    用 urlparse 而非字符串 startswith 校验: 防止 `.../releases@evil.example/`
    之类的同前缀伪造, 也拒绝 userinfo/非 443 端口/非 https.
    """
    if not isinstance(url, str) or not url or len(url) > 500:
        return False
    try:
        parsed = urlparse(url)
    except ValueError:
        return False
    if parsed.scheme != "https":
        return False
    if parsed.username or parsed.password:
        return False
    if (parsed.hostname or "").lower() != "github.com":
        return False
    if parsed.port not in (None, 443):
        return False
    base = f"/{updater.REPO}/releases"
    path = (parsed.path or "").rstrip("/")
    return path == base or path.startswith(base + "/")



def _update_download_worker() -> None:
    """后台下载新版本 zip 到 ~/Downloads, 完成后在 Finder 中定位."""
    try:
        downloads = os.path.join(os.path.expanduser("~"), "Downloads")
        result = download_update(downloads)
        _update_download.update(result)
        if result.get("state") == "done" and result.get("path"):
            import subprocess

            if sys.platform == "win32":
                # Windows: 资源管理器定位文件 (open -R 仅 macOS)
                subprocess.Popen(["explorer", "/select,", os.path.normpath(result["path"])])
            else:
                subprocess.Popen(["open", "-R", result["path"]])
    except Exception as exc:  # noqa: BLE001
        _update_download.update({"state": "error", "error": str(exc)[:300]})


def set_login_callback(callback: Callable[[str, str], None]) -> None:
    """由 main.py 注册: 前端请求登录时触发窗口跳转.

    回调契约: callback(mode, provider), mode 为 "add" (添加新用户) 或
    "relogin" (重新登录当前用户), provider 为 "opencode" / "commandcode".
    """
    global _on_open_login
    _on_open_login = callback


_MAX_BODY_BYTES = 1 << 20  # 1 MiB: 本地接口请求体上限 (防异常声明挂死线程)

# P2-9: 所有响应 (静态/JSON/错误) 都必须带的四个安全头.
# 点击劫持防线与 Host/Origin 校验互相独立: 被第三方站点 iframe 的本地页面仍是
# same-origin, Host/Origin 全部通过, 只有 frame-ancestors/XFO 能挡住.
_SECURITY_HEADERS: tuple[tuple[str, str], ...] = (
    ("X-Frame-Options", "DENY"),
    ("Content-Security-Policy", "frame-ancestors 'none'"),
    ("X-Content-Type-Options", "nosniff"),
    ("Referrer-Policy", "no-referrer"),
)

# P3-1: 显式 MIME 表. Windows 上 mimetypes 会读注册表, .js 可能被第三方软件
# 注册成 text/plain, 而 nosniff 下浏览器会拒绝执行 —— 不依赖系统注册表.
_MIME_TYPES: dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".txt": "text/plain; charset=utf-8",
    ".wasm": "application/wasm",
}


def _content_type_for(path: str) -> str:
    """按显式表取静态文件 MIME; 未知扩展一律 octet-stream (配合 nosniff)."""
    return _MIME_TYPES.get(os.path.splitext(path)[1].lower(), "application/octet-stream")


def _log_error(context: str, exc: BaseException) -> None:
    """内部错误写 stderr; 回给客户端的文案必须泛化 (可能含绝对路径)."""
    try:
        sys.stderr.write(f"[server] {context}: {type(exc).__name__}: {exc}\n")
    except Exception:  # noqa: BLE001 日志失败不得影响响应
        pass


def _read_json_body(handler: BaseHTTPRequestHandler, allow_empty: bool = False) -> Any:
    """读取并解析 JSON 请求体, 失败抛 ValueError.

    allow_empty=True 时 Content-Length 为 0/缺失按空对象处理: 可选 body 的端点
    (如 POST /api/update/open) 既兼容不带 body 的旧前端, 也接受 {"url": ...}.
    """
    length = int(handler.headers.get("Content-Length") or 0)
    # 必须一并挡掉负数: rfile.read(-1) 语义是"读到 EOF", 会一直阻塞到
    # Handler.timeout (15s). ThreadingHTTPServer 下每个畸形请求白占一个线程.
    if length < 0 or length > _MAX_BODY_BYTES:
        raise ValueError("请求体大小非法")
    if length == 0:
        if allow_empty:
            return {}
        raise ValueError("请求体为空")
    try:
        return json.loads(handler.rfile.read(length).decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise ValueError("请求体不是合法 JSON") from exc


def _write_body(handler: BaseHTTPRequestHandler, body: bytes) -> None:
    """写响应体; 客户端已断开 (前端 15s 超时/关窗) 时静默放弃.

    不吞掉的话 socketserver 的 handle_error 会为 BrokenPipe 打印完整 traceback ——
    GUI 日志噪音, 还会掩盖真实错误.
    """
    try:
        handler.wfile.write(body)
    except (BrokenPipeError, ConnectionResetError, OSError):
        pass


def _json_response(handler: BaseHTTPRequestHandler, data: Any, status: int = 200) -> None:
    body = json.dumps(data, ensure_ascii=False).encode("utf-8")
    try:
        handler.send_response(status)
        handler.send_header("Content-Type", "application/json; charset=utf-8")
        handler.send_header("Content-Length", str(len(body)))
        handler.send_header("Cache-Control", "no-store")
        handler.end_headers()
    except (BrokenPipeError, ConnectionResetError, OSError):
        return  # 客户端已断开: 不写 body, 也不让异常冒到 handle_error
    _write_body(handler, body)


def _static_response(handler: BaseHTTPRequestHandler, rel: str) -> None:
    # 防目录穿越: 单纯过滤 '..' 不够 —— Windows 下 os.path.join 遇到盘符绝对
    # 组件会丢弃前缀 (GET /C:/Users/.../gousage.db 可读任意文件). 解码后做
    # realpath 包含校验, 双平台都强制落在资源目录内.
    try:
        rel = unquote(rel or "").lstrip("/")
        if ".." in rel.replace("\\", "/").split("/"):
            handler.send_error(403)
            return
        path = _resource_path(rel)
        root = os.path.normcase(
            os.path.dirname(os.path.realpath(_resource_path("index.html")))
        )
        real = os.path.normcase(os.path.realpath(path))
        if real != root and not real.startswith(root + os.sep):
            handler.send_error(403)
            return
    except (ValueError, UnicodeError, OSError):
        # GET /%00 会让 realpath 抛 "embedded null character": 原先直接空响应 +
        # traceback, 现在明确 400
        handler.send_error(400)
        return
    if not os.path.isfile(path):
        handler.send_error(404)
        return
    ctype = _content_type_for(path)
    try:
        st = os.stat(path)
    except OSError:
        handler.send_error(404)
        return
    # 弱校验: 大小 + mtime 纳秒 (文件极小概率同刻变更, 对本地静态资源足够).
    # 原先恒定 no-cache 且无校验器, 每次窗口刷新都要重下 app.js/图表库.
    etag = f'W/"{st.st_size:x}-{st.st_mtime_ns:x}"'
    last_modified = email_utils.formatdate(st.st_mtime, usegmt=True)
    if handler.headers.get("If-None-Match") == etag:
        handler.send_response(304)
        handler.send_header("ETag", etag)
        handler.send_header("Cache-Control", "no-cache")
        handler.end_headers()
        return
    ims = handler.headers.get("If-Modified-Since")
    if ims and not handler.headers.get("If-None-Match"):
        try:
            if email_utils.parsedate_to_datetime(ims).timestamp() >= int(st.st_mtime):
                handler.send_response(304)
                handler.send_header("ETag", etag)
                handler.send_header("Cache-Control", "no-cache")
                handler.end_headers()
                return
        except (TypeError, ValueError):
            pass  # 非法日期头: 按普通 GET 处理
    try:
        with open(path, "rb") as fh:
            body = fh.read()
    except OSError as exc:
        _log_error("static read", exc)
        handler.send_error(500)
        return
    try:
        handler.send_response(200)
        handler.send_header("Content-Type", ctype)
        handler.send_header("Content-Length", str(len(body)))
        # no-cache = 允许缓存但每次需校验 (304 时无 body, 省下重复传输)
        handler.send_header("Cache-Control", "no-cache")
        handler.send_header("ETag", etag)
        handler.send_header("Last-Modified", last_modified)
        handler.end_headers()
    except (BrokenPipeError, ConnectionResetError, OSError):
        return
    _write_body(handler, body)


def _handle_api(handler: BaseHTTPRequestHandler, path: str, query: dict[str, list[str]]) -> None:
    method = handler.command
    route = path

    if route == "/api/version" and method == "GET":
        _json_response(handler, {"ok": True, "version": __version__})
        return

    if route == "/api/update/check" and method == "GET":
        # 同步版保留给旧前端/测试 (I5: additive), 慢网由 async+status 端点承担
        try:
            # N3: 契约统一 —— 成功响应带 ok=true, 检查结果字段结构不变
            _json_response(handler, {"ok": True, **check_update()})
        except Exception as exc:  # noqa: BLE001 网络/解析失败 -> 前端提示
            _json_response(handler, {"ok": False, "error": str(exc)}, status=502)
        return

    if route == "/api/update/check/async" and method == "POST":
        # 触发后台检查 (I5): 慢网/被墙时一次检查最坏 51.2s, 前端只轮询状态
        already = _start_update_check()
        payload: dict[str, Any] = {"ok": True, "state": "checking"}
        if already:
            payload["already"] = True
        _json_response(handler, payload)
        return

    if route == "/api/update/check/status" and method == "GET":
        # N3: 成功响应统一带 ok=true; state/result/error 结构不变 (I5 契约)
        _json_response(handler, {"ok": True, **_update_check_snapshot()})
        return

    if route == "/api/update/open" and method == "POST":
        # 用系统默认浏览器打开 GitHub Releases 页 (WebView 内 window.open 不可靠).
        # I8: 默认打开**列表页** (不再 /latest —— 那是全平台共享标记, 可能不是
        # 桌面 release); 传入 URL 仅允许本仓库 releases 域内地址, 否则 400.
        try:
            body = _read_json_body(handler, allow_empty=True)
            if not isinstance(body, dict):
                raise ValueError("无效请求体")
        except ValueError:
            _json_response(handler, {"ok": False, "error": "无效请求体"}, 400)
            return
        raw_url = body.get("url")
        if raw_url in (None, ""):
            url = _releases_list_url()
        else:
            url = str(raw_url).strip()
            if not _is_allowed_update_url(url):
                _json_response(handler, {"ok": False, "error": "更新地址无效"}, 400)
                return
        import webbrowser

        try:
            webbrowser.open(url)
        except Exception as exc:  # noqa: BLE001 无默认浏览器等: 不阻塞 UI
            _log_error("update/open", exc)
        _json_response(handler, {"ok": True})
        return

    if route == "/api/state" and method == "GET":
        account = db.get_account()
        sync = _sync_state_payload()
        _json_response(
            handler,
            {
                "ok": True,
                "logged_in": bool(db.count_logged_in_accounts()),
                "account": account,
                "accounts": _accounts_payload(),
                "accounts_total": db.count_accounts(),
                "accounts_logged_in": db.count_logged_in_accounts(),
                "sync": sync,
                "progress": _sync_progress_snapshot(),
                "datadir": db.data_dir(),
                # I11: 凭证存储形态只读展示 (不改变存储行为)
                "token_storage": db.token_storage_mode(),
            },
        )
        return

    if route == "/api/sync" and method == "POST":
        mode = (query.get("mode") or ["incremental"])[0]
        if mode not in ("incremental", "full"):
            _json_response(handler, {"ok": False, "error": "invalid mode"}, 400)
            return
        # N4: 备份导入持写锁期间拒绝新同步 (排队等锁会 15s 后 database is locked,
        # 表现为用户点同步却报同步失败). 维护态由 backup.import_backup 的
        # try/finally 保证清理, 导入结束即可正常同步.
        if backup.is_importing():
            _json_response(handler, {"ok": False, "error": "导入进行中，请稍后重试"}, 409)
            return
        # P3-5: 同步进行中再点"全量同步"不得静默丢弃 —— 明确 409 让前端 toast.
        # 检查-启动之间只有极小的竞态窗口; worker 内部 sync_usage 的单飞闸门
        # 仍会兜住 (sync_all_async 会把非 ok 结果写进 progress).
        if _sync_running():
            _json_response(handler, {"ok": False, "error": "同步进行中"}, 409)
            return
        # incremental 轮询所有已登录账号; full 仅作用于活跃账号 (需其 token)
        if mode == "incremental":
            if not db.count_logged_in_accounts():
                _json_response(handler, {"ok": False, "error": "未登录"}, 401)
                return
        elif not db.get_token():
            _json_response(handler, {"ok": False, "error": "未登录"}, 401)
            return
        sync_all_async(mode)
        _json_response(handler, {"ok": True})
        return

    # 「按同步范围清理」: GET = 预演 (只算数不写库), POST = 真删 (不可恢复).
    # 同步流程不再自动删数据, 这里是唯一的删除入口, 由设置页按钮显式触发.
    # I3: 预演/删除都同时覆盖 usage_records 与 usage_charts (GOAT 统计主口径是
    # charts, 此前"已清理 N 条"后 totals("all") 仍含历史 = 承诺不一致).
    if route == "/api/usage/prune" and method == "GET":
        _json_response(
            handler,
            {"ok": True, **db.prune_preview(db.get_settings().get("window_days"))},
        )
        return

    if route == "/api/usage/prune" and method == "POST":
        window_days = db.get_settings().get("window_days")
        preview = db.prune_preview(window_days)  # 删除前口径 (前端确认文案)
        result = db.prune_expired(window_days)
        deleted = int(result["records"])
        deleted_charts = int(result["charts"])
        if deleted or deleted_charts:
            bump_data_generation()  # 存量记录/charts 变了: 聚合缓存整体失效
        _json_response(
            handler,
            {
                "ok": True,
                "deleted": deleted,
                "deleted_charts": deleted_charts,
                **preview,
            },
        )
        return

    if route == "/api/dashboard" and method == "GET":
        # 时间范围: today / 7d / 30d / month / all
        range_param = query.get("range", ["today"])[0]
        if range_param == "today":
            period, days = "today", 1
        elif range_param == "7d":
            period, days = "7d", 7
        elif range_param == "month":
            period, days = "month", 31
        elif range_param == "all":
            period, days = "all", 365
        else:
            period, days = "30d", 30
        token = db.get_token()
        # 统计页「排除模型」筛选 (模型用量环形图图例点击): 可重复查询参数
        exclude_models = _parse_exclude_models(query)
        # 峰谷分档只作用于统计页: 前端在统计页请求带 peak_split=1, 首页不带.
        # 设置关闭时即使请求带了也按不拆处理 —— 开关始终是最终闸门.
        want_split = query.get("peak_split", ["0"])[0] in ("1", "true", "True")
        peak_split = bool(want_split and db.peak_split_enabled())
        # quota 使用缓存 (按账号分槽), 过期时后台刷新, 不阻塞 dashboard 响应
        active_id = db.get_active_account_id()
        _ensure_quota_async(active_id)
        slot = _quota_cache.get(active_id) or {}
        quota = slot.get("data") if token else None
        account = db.get_account()
        # 只有「由 usage 数据聚合出来的部分」进缓存 (键含账号 / 口径 / 排除项 /
        # 本地日期); quota / progress / sync / account / 汇率 / 服务器时间等易变
        # 字段一律在下面每次实时计算 —— 整包缓存会让配额条卡死、同步进度不动.
        agg = _agg_cached(
            # 末位是这次请求实际生效的峰谷口径: 首页 (False) 与统计页 (True)
            # 必须分开缓存, 否则后到的请求会命中另一页的聚合结果
            (active_id, "dashboard", range_param, tuple(exclude_models), _agg_day(),
             peak_split),
            lambda: _dashboard_aggregates(active_id, period, exclude_models, peak_split),
        )
        _json_response(
            handler,
            {
                "ok": True,  # 契约统一: 成功响应都带 ok
                "logged_in": bool(token),
                "account": account,
                "account_name": account.get("name", ""),
                "accounts_total": db.count_accounts(),
                "accounts_logged_in": db.count_logged_in_accounts(),
                "quota": _attach_forecast(quota),
                **agg,
                "excluded_models": exclude_models,  # 回显生效的排除项
                "sync": _sync_state_payload(active_id),
                "progress": _sync_progress_snapshot(),
                "range": range_param,
                "exchange_rate": {"usd_cny": _fetch_usd_cny(), "currency": "CNY"},
                "server_time": time.strftime("%Y-%m-%d %H:%M:%S"),
            },
        )
        return

    if route == "/api/logout" and method == "POST":
        # 退出前记录账号 id, 退出后清理其配额缓存槽 (防止残留旧配额);
        # 同步丢弃在途刷新防重启标记, 避免进行中的 worker 把弹出的槽位塞回去
        aid = db.get_active_account_id()
        db.clear_account()
        if aid:
            _quota_cache.pop(aid, None)
            _quota_refreshing.discard(aid)
            bump_data_generation(aid)  # clear_account 删掉了该账号的 usage 明细/聚合
        _json_response(handler, {"ok": True})
        return

    if route == "/api/relogin" and method == "POST":
        provider = (query.get("provider") or ["opencode"])[0]
        if provider not in (PROVIDER_OPENCODE, PROVIDER_COMMANDCODE):
            provider = PROVIDER_OPENCODE
        if _on_open_login:
            _on_open_login("relogin", provider)
        bump_data_generation(db.get_active_account_id())  # 凭证变更: 口径可能随之变
        _json_response(handler, {"ok": True})
        return

    # ---------------- 多账号管理 ----------------

    if route == "/api/accounts" and method == "GET":
        _json_response(
            handler,
            {
                "ok": True,
                "accounts": _accounts_payload(),
                "active_id": db.get_active_account_id(),
            },
        )
        return

    if route == "/api/accounts/overview" and method == "GET":
        # 账户总览面板: 仅返回已登录账号 (退出登录即移除本地数据, 未登录账号无展示意义)
        active_id = db.get_active_account_id()
        accounts: list[dict[str, Any]] = []
        for acc in db.list_accounts():
            if not acc["has_token"]:
                continue
            aid = acc["id"]
            # 过期配额后台刷新 (不阻塞响应), 本次先返回缓存值
            _ensure_quota_async(aid)
            slot = _quota_cache.get(aid)
            quota = slot.get("data") if slot else None
            sync_state = db.get_sync_state(aid)
            accounts.append(
                {
                    "id": aid,
                    "name": acc["name"],
                    "logged_in": True,
                    "active": aid == active_id,
                    "provider": acc.get("provider") or PROVIDER_OPENCODE,
                    "quota": quota,
                    "today": db.totals("today", aid),
                    "today_trend": db.today_trend(aid),
                    "daily7": db.daily_stats(7, aid),
                    "last_sync_at": sync_state.get("last_sync_at"),
                    "last_sync_status": sync_state.get("last_sync_status"),
                }
            )
        _json_response(
            handler,
            {
                "ok": True,
                "accounts": accounts,
                "active_id": active_id,
                "exchange_rate": {"usd_cny": _fetch_usd_cny(), "currency": "CNY"},
                "server_time": time.strftime("%Y-%m-%d %H:%M:%S"),
            },
        )
        return

    if route.startswith("/api/accounts/") and method == "POST":
        try:
            body = _read_json_body(handler)
            if not isinstance(body, dict):
                raise ValueError
        except Exception:  # noqa: BLE001
            _json_response(handler, {"ok": False, "error": "无效请求体"}, 400)
            return
        action = route[len("/api/accounts/"):]

        if action == "switch":
            try:
                aid = int(body.get("id"))
            except (TypeError, ValueError):
                aid = 0
            row = db.get_db().execute(
                "SELECT TRIM(token) AS t FROM accounts WHERE id = ?", (aid,)
            ).fetchone() if aid else None
            if row is None:
                _json_response(handler, {"ok": False, "error": "账号不存在"}, 404)
                return
            if not row["t"]:
                _json_response(handler, {"ok": False, "error": "该账号未登录"}, 400)
                return
            db.set_active_account(aid)
            # 切换账号: 聚合口径整体换人 (键里带 account_id, 但按约定在此显式失效)
            bump_data_generation(aid)
            _json_response(handler, {"ok": True, "active_id": aid})
            return

        if action == "rename":
            try:
                aid = int(body.get("id"))
            except (TypeError, ValueError):
                aid = 0
            if not db.rename_account(aid, str(body.get("name") or "")):
                _json_response(handler, {"ok": False, "error": "重命名失败 (账号不存在或名称为空)"}, 400)
                return
            _json_response(handler, {"ok": True})
            return

        if action == "delete":
            try:
                aid = int(body.get("id"))
            except (TypeError, ValueError):
                aid = 0
            remaining = db.delete_account(aid) if aid else -1
            if remaining < 0:
                _json_response(handler, {"ok": False, "error": "无效账号 id"}, 400)
                return
            _quota_cache.pop(aid, None)  # 清理该账号的配额缓存槽
            _key_names_fetched_at.pop(aid, None)  # key 名称刷新时间戳一并回收
            bump_data_generation(aid)  # delete_account 删掉了该账号的 usage 明细/聚合
            _json_response(handler, {"ok": True, "remaining": remaining})
            return

        if action == "add":
            # 触发登录窗口 (add 模式, 带 provider); 无窗口环境 (纯浏览器/冒烟) 时返回未打开状态
            provider = str(body.get("provider") or PROVIDER_OPENCODE)
            if provider not in (PROVIDER_OPENCODE, PROVIDER_COMMANDCODE):
                provider = PROVIDER_OPENCODE
            opened = bool(_on_open_login)
            if opened:
                _on_open_login("add", provider)
            _json_response(handler, {"ok": True, "opened": opened})
            return

        if action == "add-token":
            # 手动粘贴 token/cookie 登录 (commandcode 内嵌登录窗不可用时的兜底,
            # opencode 也可用). 先校验有效性再落库.
            provider = str(body.get("provider") or PROVIDER_OPENCODE)
            if provider not in (PROVIDER_OPENCODE, PROVIDER_COMMANDCODE):
                provider = PROVIDER_OPENCODE
            token = str(body.get("token") or "").strip()
            if not token:
                _json_response(handler, {"ok": False, "error": "token 为空"}, 400)
                return
            try:
                # 校验: 拉一次配额确认凭证可用
                if provider == PROVIDER_COMMANDCODE:
                    result = cc_fetch_quota(token)
                else:
                    result = fetch_quota(token, "Default")
                if not result.success:
                    _json_response(handler, {"ok": False, "error": result.error or "凭证无效"}, 400)
                    return
            except Exception as exc:  # noqa: BLE001
                _json_response(handler, {"ok": False, "error": str(exc)}, 400)
                return
            try:
                aid = db.add_account(token, "", switch=True, provider=provider)
            except Exception as exc:  # noqa: BLE001
                # 内部错误 (如 DB 异常) 的 str 可能含绝对路径: 详情只进日志
                _log_error("accounts/add-token", exc)
                _json_response(handler, {"ok": False, "error": "保存凭证失败, 请重试"}, 500)
                return
            bump_data_generation(aid)  # 新凭证/新活跃账号: 聚合缓存按新账号重算
            _json_response(handler, {"ok": True, "id": aid, "provider": provider})
            return

        _json_response(handler, {"ok": False, "error": "未知操作"}, 404)
        return

    if route == "/api/usage/records" and method == "GET":
        try:
            page = max(1, int(query.get("page", ["1"])[0]))
        except ValueError:
            page = 1
        try:
            page_size = max(1, min(int(query.get("page_size", ["50"])[0]), 100))
        except ValueError:
            page_size = 50
        model = query.get("model", [""])[0] or None
        days_raw = query.get("days", [""])[0]
        try:
            days = max(1, min(int(days_raw), 365)) if days_raw else None
        except ValueError:
            days = None
        records, total = db.usage_records_page(page, page_size, model, days)
        key_names = db.get_key_names()
        for rec in records:
            rec["key_name"] = key_names.get(rec.get("key_id") or "", "")
        # 记录页每次翻页都在重算模型全集 (DISTINCT + UNION, 20 万行档不便宜),
        # 而它只随 usage 数据变化 -> 按账号缓存
        records_aid = db.get_active_account_id()
        models = _agg_cached(
            (records_aid, "models"), lambda: db.list_models(records_aid)
        )
        _json_response(
            handler,
            {
                "ok": True,
                "records": records,
                "total": total,
                "page": page,
                "page_size": page_size,
                "models": models,
                "filter": {"model": model, "days": days},
            },
        )
        return

    if route == "/api/usage/sessions" and method == "GET":
        try:
            page = max(1, int(query.get("page", ["1"])[0]))
        except ValueError:
            page = 1
        try:
            page_size = max(1, min(int(query.get("page_size", ["10"])[0]), 50))
        except ValueError:
            page_size = 10
        days_raw = query.get("days", [""])[0]
        try:
            days = max(1, min(int(days_raw), 365)) if days_raw else None
        except ValueError:
            days = None
        records, total = db.session_stats_page(page, page_size, days)
        key_names = db.get_key_names()
        for rec in records:
            rec["key_name"] = key_names.get(rec.get("key_id") or "", "")
            # 无 session 的行分组键为 key_id (key_/sk_ 前缀), 前端据此显示"未归属"
            if rec["session_id"] and rec["session_id"].startswith(("key_", "sk_")):
                rec["session_id"] = ""
        _json_response(
            handler,
            {
                "ok": True,
                "records": records,
                "total": total,
                "page": page,
                "page_size": page_size,
                "filter": {"days": days},
            },
        )
        return

    if route == "/api/heatmap" and method == "GET":
        # 日历热力图 (v2.2.0b): 近 N 天逐日聚合 (默认 18 周), 统计页独立拉取
        try:
            days = max(7, min(int(query.get("days", ["126"])[0]), 365))
        except ValueError:
            days = 126
        active_id = db.get_active_account_id()
        payload = _agg_cached(
            (active_id, "heatmap", days, _agg_day()),
            lambda: {"days": db.daily_stats(days, active_id)},
        )
        _json_response(handler, {"ok": True, **payload})
        return

    if route == "/api/model_trend" and method == "GET":
        # 模型堆叠趋势: 近 N 天 日×模型 用量 (默认 30 天), 统计页独立拉取.
        # 返回全量模型 —— top 截取与排除过滤由前端按当前维度即时完成 (排除是
        # 图例点击的交互, 不因此重拉接口)
        try:
            days = max(7, min(int(query.get("days", ["30"])[0]), 365))
        except ValueError:
            days = 30
        active_id = db.get_active_account_id()
        # 趋势图只出现在统计页: 跟随设置即可 (首页不拉这个端点)
        peak_split = db.peak_split_enabled()
        payload = _agg_cached(
            # 峰谷分档开关进键: 切换设置后必须立刻按新口径重算, 不能命中旧缓存
            (active_id, "model_trend", days, _agg_day(), peak_split),
            lambda: {
                "ok": True,
                **db.model_daily_stats(days, active_id, peak_split=peak_split),
            },
        )
        _json_response(handler, payload)
        return

    if route == "/api/export/csv" and method == "POST":
        try:
            body = _read_json_body(handler)
            if not isinstance(body, dict):
                raise ValueError
        except ValueError as exc:
            # 请求体语法错误是 400; 此前被并进"路径未授权"的 403, 语义误导
            _json_response(handler, {"ok": False, "error": str(exc)}, 400)
            return
        path = resolve_approved_path(body.get("path"), APPROVAL_SAVE)
        if not path:
            _json_response(handler, {"ok": False, "error": "导出路径未授权, 请重新选择保存位置"}, 403)
            return
        try:
            rows = backup.export_csv(path)
        except OSError as exc:
            # OS 错误文案含绝对路径: 只进日志, 回给前端泛化文案 (P3-6)
            _log_error("export csv", exc)
            _json_response(handler, {"ok": False, "error": "导出失败: 无法写入目标文件"}, 500)
            return
        except Exception as exc:  # noqa: BLE001
            _log_error("export csv", exc)
            _json_response(handler, {"ok": False, "error": "导出失败"}, 500)
            return
        _json_response(handler, {"ok": True, "path": path, "rows": rows})
        return

    if route == "/api/backup/export" and method == "POST":
        try:
            body = _read_json_body(handler)
            if not isinstance(body, dict):
                raise ValueError
        except ValueError as exc:
            _json_response(handler, {"ok": False, "error": str(exc)}, 400)
            return
        path = resolve_approved_path(body.get("path"), APPROVAL_SAVE)
        if not path:
            _json_response(handler, {"ok": False, "error": "导出路径未授权, 请重新选择保存位置"}, 403)
            return
        try:
            n = backup.export_backup(path)
        except OSError as exc:
            _log_error("backup export", exc)
            _json_response(handler, {"ok": False, "error": "备份导出失败: 无法写入目标文件"}, 500)
            return
        except Exception as exc:  # noqa: BLE001
            _log_error("backup export", exc)
            _json_response(handler, {"ok": False, "error": "备份导出失败"}, 500)
            return
        _json_response(handler, {"ok": True, "path": path, "records": n})
        return

    if route == "/api/backup/import" and method == "POST":
        try:
            body = _read_json_body(handler)
            if not isinstance(body, dict):
                raise ValueError
        except ValueError as exc:
            _json_response(handler, {"ok": False, "error": str(exc)}, 400)
            return
        path = resolve_approved_path(body.get("path"), APPROVAL_OPEN)
        if not path:
            _json_response(handler, {"ok": False, "error": "备份路径未授权, 请重新选择文件"}, 403)
            return
        # N4: 导入持写锁最长可达数十秒 —— 与进行中的同步/另一个导入互斥, 直接
        # 409 而不是排队等锁 (排队 15s 后会 database is locked). 维护态标志由
        # import_backup 的 try/finally 清理, 失败/异常路径不会残留.
        if backup.is_importing():
            _json_response(handler, {"ok": False, "error": "导入进行中，请稍后重试"}, 409)
            return
        if _sync_running():
            _json_response(handler, {"ok": False, "error": "同步进行中，请稍后重试"}, 409)
            return
        try:
            result = backup.import_backup(path)
        except ValueError as exc:
            # 预校验失败 (不是备份/字段损坏/超限): 400 + 具体原因, 且 import_backup
            # 保证此时未写入任何行 (校验全部在事务之前)
            _json_response(handler, {"ok": False, "error": str(exc)}, 400)
            return
        except Exception as exc:  # noqa: BLE001
            _log_error("backup import", exc)
            _json_response(handler, {"ok": False, "error": "导入失败: 备份文件无法读取或已损坏"}, 500)
            return
        # 只有成功路径需要失效聚合缓存: 失败时事务已回滚 (零写入), 无需 bump.
        # 导入可能跨账号写入 usage 明细 -> 全局失效 (不做按账号精细判断).
        bump_data_generation()
        _json_response(handler, {"ok": True, **result})
        return

    if route == "/api/settings" and method == "GET":
        _json_response(handler, {"ok": True, **db.get_settings()})
        return

    if route == "/api/settings" and method == "PUT":
        try:
            body = _read_json_body(handler)
            if not isinstance(body, dict):
                raise ValueError
        except ValueError as exc:
            _json_response(handler, {"ok": False, "error": str(exc)}, 400)
            return
        old_settings = db.get_settings()
        old_autostart = bool(old_settings.get("autostart"))
        old_window_days = old_settings.get("window_days")
        saved = db.save_settings(body)
        new_autostart = bool(saved.get("autostart"))
        # 同步窗口 (window_days) 变更会影响后续裁剪后的可见数据: 聚合缓存失效.
        # 其余设置 (sync_interval_sec 等) 不影响聚合, 不必失效.
        if saved.get("window_days") != old_window_days:
            bump_data_generation()
        # 开机自启副作用: 设置变化时注册/注销 LaunchAgent (仅 mac 打包版实际生效)
        if new_autostart != old_autostart:
            try:
                ok = _autostart_enable() if new_autostart else _autostart_disable()
            except Exception:  # noqa: BLE001
                ok = False
            saved["autostart_applied"] = bool(ok)
        else:
            saved["autostart_applied"] = True
        _json_response(handler, {"ok": True, **saved})
        return

    if route == "/api/update/download" and method == "POST":
        with _update_lock:
            if _update_download["state"] in ("checking", "downloading"):
                _json_response(handler, {"ok": False, "error": "下载进行中"}, 409)
                return
            _update_download.update({"state": "checking", "path": "", "error": "", "latest": ""})
        threading.Thread(target=_update_download_worker, daemon=True,
                         name="gousage-update-dl").start()
        _json_response(handler, {"ok": True})
        return

    if route == "/api/update/download/status" and method == "GET":
        # N3: 成功响应统一带 ok=true; state/path/latest/error 结构不变
        _json_response(handler, {"ok": True, **dict(_update_download)})
        return

    # 未知 /api 路由: 统一 JSON 404 (此前 send_error -> HTML, 前端只能显示 "HTTP 404")
    _json_response(handler, {"ok": False, "error": "not found"}, 404)


class _Handler(BaseHTTPRequestHandler):
    server_version = "GoGauge/1.0"
    timeout = 15  # socket 读超时: 防异常客户端声明超大 Content-Length 挂死线程

    def log_message(self, fmt: str, *args: Any) -> None:  # 静默日志
        pass

    def send_response(self, code: int, message: Optional[str] = None) -> None:
        """所有响应 (静态/JSON/304/send_error 的错误页) 统一注入 P2-9 安全头.

        放在 send_response 而不是各响应构造函数里: 既有静态 304、send_error
        生成的 HTML 错误页, 也有 JSON 路由, 逐个补容易漏; 而点击劫持只需一条
        未加固的响应即可被利用.
        """
        super().send_response(code, message)
        for name, value in _SECURITY_HEADERS:
            self.send_header(name, value)

    def _reject_non_local(self) -> bool:
        """请求来自本机才处理. Host 必须为本机 (防 DNS rebinding 把外部域名
        解析到 127.0.0.1); 浏览器跨站请求必带 Origin (CSRF), 只允许本机来源.
        无 Origin 的请求 (本机进程/脚本) 放行 —— 本机可信边界即安全边界.

        SEC-3: 浏览器对跨站 GET (<img>/<script>/fetch(no-cors)) 本来就不发
        Origin, 这类请求会命中"无 Origin 放行"分支, 进而驱动 /api/dashboard、
        /api/accounts/overview 等端点用**用户凭证**发起上游配额/汇率/更新检查
        请求. Sec-Fetch-Site 是浏览器在 GET 上也必带的请求元数据: 仅当它明确
        为 ``cross-site`` 时拒绝; same-origin/same-site/none 及缺省 (老 WebKit、
        本机脚本、测试) 一律保持原有放行语义 —— 不做白名单拒绝, 避免误伤.
        """
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip().lower()
        if host and host not in ("127.0.0.1", "localhost", "::1", "[::1]"):
            self.send_error(403)
            return True
        origin = (self.headers.get("Origin") or "").strip()
        if origin:
            try:
                o = urlparse(origin)
            except ValueError:
                self.send_error(403)
                return True
            if (o.hostname or "").lower() not in ("127.0.0.1", "localhost", "::1"):
                self.send_error(403)
                return True
        if (self.headers.get("Sec-Fetch-Site") or "").strip().lower() == "cross-site":
            self.send_error(403)
            return True
        return False

    def _run_api(self, path: str, query: dict[str, list[str]]) -> None:
        """执行 API 路由并统一收尾: 用户输入错误 400, 内部错误 500 且不回显细节."""
        try:
            _handle_api(self, path, query)
        except ValueError as exc:
            _json_response(self, {"ok": False, "error": str(exc)}, 400)
        except Exception as exc:  # noqa: BLE001 未预期异常: 详情只进日志
            _log_error("api", exc)
            _json_response(self, {"ok": False, "error": "服务器内部错误"}, 500)

    def do_GET(self) -> None:  # noqa: N802
        if self._reject_non_local():
            return
        try:
            parsed = urlparse(self.path)
        except ValueError:
            self.send_error(400)
            return
        path = parsed.path
        if path.startswith("/api/"):
            if not _authorized(self):
                return
            self._run_api(path, parse_qs(parsed.query))
            return
        try:
            _static_response(self, "index.html" if path in ("", "/") else path)
        except Exception as exc:  # noqa: BLE001 静态分派兜底: 不得留下空响应/traceback
            _log_error("static", exc)
            try:
                self.send_error(500)
            except OSError:
                pass

    def do_POST(self) -> None:  # noqa: N802
        self._handle_api_request()

    def do_PUT(self) -> None:  # noqa: N802
        self._handle_api_request()

    def _handle_api_request(self) -> None:
        if self._reject_non_local():
            return
        try:
            parsed = urlparse(self.path)
        except ValueError:
            self.send_error(400)
            return
        path = parsed.path
        if path.startswith("/api/"):
            if not _authorized(self):
                return
            self._run_api(path, parse_qs(parsed.query))
            return
        self.send_error(404)


class _ThreadingHTTPServer(ThreadingHTTPServer):
    """静默 socketserver 的 handle_error.

    断连 (前端 15s 超时/关窗) 与畸形请求会让 socketserver 打印完整 traceback,
    GUI 日志噪音且掩盖真实错误. 注意这是**server 级**回调: 重写 _Handler 上
    同名方法不生效 (请求处理器异常由 server.handle_error 兜底).
    """

    daemon_threads = True

    def handle_error(self, request: Any, client_address: Any) -> None:
        pass


def start_server(host: str = "127.0.0.1", port: int = 0) -> tuple[str, int]:
    """启动 HTTP 服务, 返回 (host, port)."""
    global _server
    _server = _ThreadingHTTPServer((host, port), _Handler)
    thread = threading.Thread(target=_server.serve_forever, daemon=True, name="gousage-http")
    thread.start()
    return _server.server_address[0], _server.server_address[1]


def stop_server() -> None:
    global _server
    if _server:
        _server.shutdown()
        _server.server_close()
        _server = None
