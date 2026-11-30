# GoGauge 做成 DSH 插件的可行性调研

> 调研对象：本仓库 GoGauge（Python + pywebview + SQLite）与 DeepSeek Harness 桌面版
> `0.2.2-rc.5`（Electron 44.7.0 / Node 24.21.0，profile `desktop`）。
> 调研方式：读 GoGauge 源码 + 读 DSH 安装包内的插件文档与包源码；未安装任何插件、未修改 profile。
> 结论中的"已验证"指在 DSH 运行时里实测过，其余为按文档/源码推断，已单列在 §8。

---

## 0. 一句话结论

**可行，但不是"把程序搬进 DSH"，而是"在 DSH 里再做一个 GoGauge 前端"。**
GoGauge 的数据与同步引擎（Python，1.07 万行，631 个测试）无法作为插件运行——
DSH 插件只有 TypeScript/JavaScript 一种形态，**没有 Python 插件**（DSH 的 Python SDK 是
"用 Python 去驱动 DSH"，方向相反）。

因此真正的问题是**复用哪一层**。三种形态成本相差 20 倍：

| 形态 | 交付物 | 数据来源 | 工作量 | 建议 |
| --- | --- | --- | --- | --- |
| **A 工具型** | 只给 Agent 用的 `gogauge_*` 工具，无 UI | 只读 `gousage.db` | 1–2 人日 | ✅ 先做，验证价值 |
| **B 面板型** | 侧边栏图标 + 全屏面板（配额 / 统计 / 记录） | 只读 `gousage.db` + 可选自取实时配额 | 8–12 人日 | ✅ 推荐主形态 |
| **C 全量移植** | 完全独立于 GoGauge 的新前端 + 新同步引擎 | 插件自己登录、自己同步 | 25–40 人日 + 长期维护 | ❌ 不建议 |

---

## 1. 两端盘点

### GoGauge（本仓库）

| 部分 | 规模 | 对插件的意义 |
| --- | --- | --- |
| `app/db.py` | 3 370 行，SQLite schema v8 | 表结构稳定（`usage_records` / `accounts` / `usage_sync_state` / `usage_charts` / `settings`），可被外部只读复用 |
| `app/server.py` | 1 888 行，`ThreadingHTTPServer` + 24 个 `/api/*` 端点 | 聚合逻辑可参照移植；HTTP 层不能直接给插件用（见 §2.1） |
| `app/auth.py` | 1 180 行，pywebview 抓 HttpOnly cookie | **不可移植**（§3.1） |
| `app/opencode_api.py` / `app/commandcode_api.py` | 572 + 487 行 | 单次配额查询很小，可移植；明细翻页是同步引擎的活 |
| `app/main.py` | 1 552 行（窗口 / 托盘 / 单实例） | DSH 里全部由宿主承担，不需要 |
| `app/web/app.js` | 2 596 行，113 个函数，6 个 `<section>` 页面 | DOM 直操 + 全局状态，**无法复用**；只能当交互规格书 |
| `app/web/style.css` / `index.html` | 558 / 280 行 | 需换成 DSH 主题令牌重写 |
| `tests/` | 37 文件 631 个测试 | 同步引擎改动的安全网，移植即失去 |
| 本地 API 鉴权 | 每进程随机 token，经 WebView URL fragment 下发，**不落盘** | 插件直接调 `/api/*` 会 401 |

### DSH（安装包 `app.asar\dsh\node_modules\@deepseek-ai`）

- **插件 = Cordis 插件（TS/JS）**，一个包可以同时有 Host 侧（Node，Electron 主进程）和
  Client 侧（浏览器，React 组件注册到 slot）。安装形态是 bundle（`package.json` 里
  `dsh.bundle.patch` + `dsh.client`），`plugin_manager install_bundle` 装本地目录。
- **可用的 UI 落点**（`@deepseek-ai/dsh-client-ui-sidebar`、`dsh-client-ui-layout`）：
  - `sidebar.panellist`：往左侧栏加一个图标条目（`id` / `order` / `label`）；
  - `main` keyed slot：同一 `id` 注册全屏页面组件，`ctx.layout.selectPanel(id)` 切换；
  - 另有右栏 `ctx.sidebarRightTabs`（文档明确为第三方扩展预留 extension 优先级）。
- **Host ↔ Client 数据通道**（`@deepseek-ai/dsh-client-connection`）：
  Host 侧 `ctx.connection.fetch.register({ path, methods, fetch })` 注册 `/api` 下的精确路由，
  浏览器同源 `fetch('/api/...')` 自动带会话 Cookie——不需要 CORS、不需要自己开端口。
- **禁止 iframe 承载自带页面**：文档明确要求 React 组件 + `--dsw-alias-*` 主题令牌，
  iframe 拿不到主题/暗色/多语言。

---

## 2. 逐层判断

| 层 | 能否复用 | 结论 |
| --- | --- | --- |
| SQLite 数据 | ✅ 只读 | DSH 的 Node 24 **自带 `node:sqlite`，已在本机运行时实测可用**（`DatabaseSync` 建表/查询正常），无需 better-sqlite3 原生编译 |
| 同步引擎 | ⚠️ 不建议移植 | 游标/分页/7 天全量校准那套不变量（`AGENTS.md` §5）是 631 个测试换来的；TS 再写一份等于开第四份实现 |
| 登录 | ❌ 不可移植 | 见 §3.1 |
| 配额查询 | ✅ 小 | `go/status`、`billing/credits` 单次调用，各约 100–200 行 |
| UI | ❌ 重写 | 2 596 行 DOM 代码只能作规格参照 |
| 图表 | ⚠️ 自带 | 客户端只能 import 冻结的 PLATFORM_MODULES（React 等），Chart.js 必须打进 `client.js`（~200 KB）或改手写 SVG |
| 分发 | ⚠️ 手工 | 外部包要自己产出 `window.__ModuleLoader__.load({...})` 包装的 `client.js` |
| 生命周期 | ⚠️ 差异 | DSH 退出插件即停；没有托盘、没有开机自启 |

### 2.1 为什么不能直接把 GoGauge 的 HTTP API 接过来

`app/server.py` 的 24 个 `/api/*` 端点本身很合适（`/api/dashboard`、`/api/state`、
`/api/usage/records`、`/api/usage/sessions`、`/api/heatmap`、`/api/model_trend`、`/api/sync`），
但三个硬门槛：

1. **token 不落盘**（`server.py` §"本地 API 随机 token 鉴权"）：每进程随机生成、经 URL fragment 交给
   WebView，插件拿不到；直接请求 401。
2. **端口随机**：ephemeral 端口，需要额外发现机制。
3. **CORS**：DSH 页面在 `127.0.0.1:<web 端口>`，GoGauge 在另一个随机端口，浏览器直连会被同源策略挡。

→ 绕开方式（任选其一，都要求"GoGauge 正在运行"）：
(a) 给 GoGauge 加一个开关，把 token 写进 `%LOCALAPPDATA%\GoGauge\api-token`（0600）并加 CORS 头；
(b) 由插件 Host 侧代理转发（Host 是 Node，没有同源限制），但 token 仍要解决。
都不如"直接读 SQLite"干净。

---

## 3. 关键卡点

### 3.1 登录：最硬的一堵墙

`app/auth.py` 的原理是**用 pywebview 打开 provider 官方登录页，然后读 HttpOnly cookie**
（`__Host-console_session`；Command Code 是 `__Secure-commandcode_prod_.session_token`）。
DSH 插件没有内嵌浏览器窗口（也不允许自带页面/iframe），这条路走不通。可行替代只有三条：

| 方案 | 可行性 | 代价 |
| --- | --- | --- |
| 复用 GoGauge 已存的凭证 | Windows ✅ / macOS ⚠️ | 凭证在 `gousage.db` 里：Windows 是 DPAPI 密文（同用户可解，Node 侧需借 PowerShell 调 `ProtectedData`），macOS 在登录钥匙串（`security find-generic-password`，第三方 App 读取可能弹授权框） |
| 用户手工粘贴 cookie | ✅ 但难用 | 需要用户开 DevTools 复制 HttpOnly cookie，普通用户做不到 |
| 系统浏览器 OAuth 回调 | ❌ | 两个 provider 的控制台登录都不是标准 OAuth 授权码流程，抓不到可回调的 code |

**结论：插件不应该承担"登录"职责。** 首次登录仍由 GoGauge 完成，插件只消费结果。

### 3.2 同步：不要让插件再实现一遍

同步引擎的不变量（游标只有 `ok` 才前移、页数预算耗尽必须收尾为 `partial`、每账号 7 天全量校准）
是三端逐字对齐的行为契约。在 TS 里重写等于引入第四份实现，且 DSH 插件的更新节奏与
GoGauge 发布节奏无关，漂移几乎必然。**插件只读 GoGauge 写的库**，数据新鲜度交给 GoGauge。

### 3.3 产品定位：别和 DSH 自带的统计打架

DSH 已经有会话级统计能力：Host 侧有 `dsh-session-stats` 投影，另有一个实验性面板
`dsh-experimental-client-ui-stats`（约 6 300 行 TS，按 turn/step 展示上下文大小、缓存命中率、
首 token 延迟、输出速度；注意它默认不挂载，需要显式启用）。
所以插件**不该把"会话级 token 统计"当作卖点**——DSH 自己的 session log 就有这些数据。
真正稀缺的是 GoGauge 独有的东西：

- 账号级配额窗口（5 小时 / 每周 / 每月）与重置倒计时；
- 跨工具、跨设备的消费（GoGauge 手机端 / 鸿蒙端已覆盖的场景）；
- 费用（USD/CNY）与模型账单口径。

---

## 4. 形态 B 的推荐架构

```
DSH (Electron)
├─ Host 侧 (Node 24)
│   ├─ node:sqlite 只读打开 gousage.db
│   ├─ 30–60s 轮询 / 变更检测
│   ├─ ctx.connection.fetch.register('/api/gogauge/*')
│   └─ ctx.tools.register('gogauge_quota', ...)
├─ Client 侧 (React)
│   ├─ sidebar.panellist 图标 → main 面板
│   ├─ 配额条 + KPI + 24h 柱图 + 模型环图（SVG）
│   └─ 记录 / 会话分页表、主题令牌、中英 locale
└─ 只读（WAL）→ gousage.db ← GoGauge 继续负责登录 / 同步 / 托盘
```

要点：

- **只读不写**：以 `?mode=ro&immutable=0` 打开，读到 `SQLITE_BUSY` 就退避重试；
  绝不调用 GoGauge 的任何写接口，避免两套写入者破坏游标不变量。
- **新鲜度可见**：面板角上显示"最后同步 xx 分钟前"，库超过阈值就降级为"历史数据"提示。
- **降级路径**：GoGauge 没装 / 没登录 → 面板给一句安装引导，不报错。
- **工具与面板共用一份数据层**：`gogauge_quota` 之类的工具和面板读同一个聚合函数，
  保证 Agent 说的数字和用户看到的一致。
- **凭证策略**：第一版不碰凭证（只读历史 + 由 GoGauge 负责刷配额）；
  第二版再决定是否读 DPAPI/钥匙串做"GoGauge 没开也能看实时配额"。

---

## 5. 工作量拆解（形态 B，单人，熟悉 React 与 DSH 插件的前提下）

| 工作项 | 估算 | 说明 |
| --- | --- | --- |
| 插件骨架（Host + Client + locale + 图标 + DETAIL） | 1 人日 | 有官方模板 `templates/decoration` 可抄 |
| SQLite 只读数据层 + 聚合 SQL（totals / daily / model / records 分页） | 2–3 人日 | 参照 `db.py` 的查询改写成 SQL，`node:sqlite` 已验证可用 |
| Host 路由 + 工具注册 | 1 人日 | `ctx.connection.fetch.register` + `ctx.tools.register` |
| 首页面板（3 配额条 + KPI + 24h 柱图 + 倒计时） | 2 人日 | 无 Chart.js 时手写 SVG |
| 统计页（Token 构成 + 模型环图 + 三线趋势 + 图例联动） | 3–4 人日 | 交互最重；环图/折线建议 SVG 而非内联 Chart.js |
| 记录 / 会话分页表 | 1–2 人日 | 虚拟滚动或简单分页 |
| 中英 locale（约 120 键）+ 主题令牌校准 | 1 人日 | 键量来自 `app.js` 的 `I18N.zh` |
| 端到端验证（真实库 + 空库 + GoGauge 未运行） | 1 人日 |  |
| **合计** | **9–13 人日** | 不含可选的"自取实时配额" |

对照：形态 A 只需"数据层 + 工具 + 一句系统提示"，1–2 人日；
形态 C 要再加登录（不可行）、同步引擎移植（1.5–2.5k 行 + 不变量测试）、双 provider API，
25–40 人日且长期背维护成本。

---

## 6. 风险清单

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| DSH 客户端 API 仍在演进（0.2.x-rc） | slot / sidebar 注册方式可能变 | 只用文档化的公共 seat；锁 DSH 版本范围；把 client 侧耦合收在一个薄适配层 |
| 外部包的 `client.js` 构建链 | 只能 import PLATFORM_MODULES；要自己包 `__ModuleLoader__` | 用 esbuild 打 IIFE 再包一层；先做最小 spike 跑通 |
| 图表库缺失 | 视觉与 GoGauge 不一致 | 手写 SVG + 主题令牌，反而更贴 DSH 观感 |
| 读库与 GoGauge 写入竞争 | 偶发 `SQLITE_BUSY` | WAL + 只读连接 + 退避重试；必要时读 `-wal` 快照 |
| 凭证读取（DPAPI/钥匙串） | macOS 可能弹授权框 | 第一版不做；做成可选开关 |
| 数据新鲜度 | 用户以为数字是实时的 | UI 明示"最后同步时间"，过期态换色 |
| 重复实现同步引擎 | 长期维护 + 行为漂移 | **明确不做**，写进插件 DETAIL 的限制说明 |
| 双端维护（GoGauge 6 屏 vs 插件 2–3 屏） | 新功能两边都要做 | 插件只承诺"配额 + 统计"，不追平全部功能 |

---

## 7. 建议路线

1. **阶段 0（半天）· 技术 spike**：最小 bundle，Host 用 `node:sqlite` 读 `gousage.db` 的
   账号数与今日总量，注册 `/api/gogauge/ping`；Client 注册一个 `main` 面板显示三个数字。
   验证 §8 的 5 个未知项。**这一步失败的话，后面都不用谈。**
2. **阶段 1（1–2 天）· 形态 A 上线**：`gogauge_quota` / `gogauge_usage_summary` 工具 +
   `ctx.systemPrompt.section()` 一句"需要配额/费用时用这些工具"。此时已经能回答
   "我本周还剩多少额度"。
3. **阶段 2（1–2 周）· 形态 B 面板**：首页 + 统计两屏，侧边栏入口，中英 locale。
4. **阶段 3（可选）· 实时配额**：决定是否读凭证直连 provider；不读就保持"GoGauge 在跑才刷新"。
5. **不做**：登录、同步引擎、托盘、自动更新——这些继续由 GoGauge 承担。

验收标准（阶段 2 结束）：

- 空库 / 未登录 / GoGauge 未运行三种情况都有明确空态，不抛异常；
- 面板数字与 GoGauge 桌面端同一时刻的首页一致（同一份聚合口径）；
- 工具返回的配额与面板显示一致；
- 明暗主题切换、中英切换、窄窗（<768px）都正常；
- 卸载插件后 DSH 无残留（无后台定时器、无打开的数据库句柄）。

---

## 8. 待 spike 验证的 5 件事

1. 外部作者手写的 `window.__ModuleLoader__.load({ id, factory })` 包，能否被
   `plugin_manager install_bundle` 正常加载并注册 slot（模板能跑，但模板只有二十来行）。
2. `sidebar.panellist` + `main` keyed slot 的组合对第三方包是否同样生效（文档是这么写的，
   但示例只出现在内置包里）。
3. `ctx.connection.fetch.register` 在第三方 Host 插件里是否可直接调用（需要 `connection`
   服务在 profile 中可用——desktop profile 已启用）。
4. 已实测：`node:sqlite` 在 Electron 44 / Node 24.21 下可用；还需验证在 ASAR 打包的
   DSH 里 `require('node:sqlite')` 不受限（本次是在 `ELECTRON_RUN_AS_NODE` 下测的）。
5. 只读打开正在被 GoGauge 写入的库（WAL、`busy_timeout`）是否稳定。

---

## 9. 参考

- DSH 插件开发：安装包内 `docs/user/develop/basic/{index,tool,config}.md`；
  skill `dsh-doc` 的 `references/{plugin-development,host-plugin,ui-plugin,practices}.md`。
- UI 落点：`@deepseek-ai/dsh-client-ui-sidebar`（`sidebar.panellist`）、
  `@deepseek-ai/dsh-client-ui-layout`（`main` keyed slot、`ctx.layout.selectPanel`）、
  `@deepseek-ai/dsh-client-ui-sidebar-right`（`ctx.sidebarRightTabs`）。
- 数据通道：`@deepseek-ai/dsh-client-connection`（`HostConnectionFetch.register`、`/api` 路由）。
- 反例参考：`@deepseek-ai/dsh-experimental-client-ui-stats`（约 6 300 行 TS 的面板插件，
  可用来校准"一个数据面板在 DSH 里该有多大"）。
- GoGauge 侧：`app/db.py`（schema v8）、`app/server.py`（24 个端点与聚合）、`app/auth.py`（登录原理）。
