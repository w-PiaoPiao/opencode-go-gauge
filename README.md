# GoGauge — OpenCode Go / Command Code GOAT 用量仪表盘

<p align="center">
  <img src="assets/GoGauge-logo.svg" width="64" alt="GoGauge">
</p>

<p align="center">
  <b>本地优先的用量统计面板</b>：配额窗口、Token 构成、模型排行、使用记录，打开即见。
  支持 <b>OpenCode Go</b> 与 <b>Command Code GOAT</b> 套餐。
</p>

<p align="center">
  <a href="./README_en.md">🌐 English</a>
</p>

> 🔀 本仓库 fork 自 [yphyphyph/opencode-go-gauge](https://github.com/yphyphyph/opencode-go-gauge)，
> 在原 Windows 版基础上新增 **macOS** 与 **Android** 平台支持。
> 全平台安装包（Windows / macOS / Android）均发布在本仓库 [Releases](releases)。
> 同一版本的所有平台安装包放在**同一个 Release** 里（一个版本 tag，如 `v2.2.1d`），发布流程见 [docs/release.md](docs/release.md)。

## 🗺 平台支持

| 平台 | 状态 | 安装包 | 文档 |
|:---:|:---:|:---|:---|
| **Windows** | ✅ 正式版 | [本仓库 Releases](releases)：`GoGauge-vX.X.X-windows.exe`（单文件，无需安装） | — |
| **macOS** | ✅ 正式版 | [本仓库 Releases](releases)：arm64 / x86_64 分包（以 Releases 页实际产物为准） | [docs/macos.md](docs/macos.md) |
| **Android** | ✅ 正式版 | [本仓库 Releases](releases)：`GoGauge-vX.X.X-android.apk`（APK 侧载） | [android/README.md](android/README.md) |
| **HarmonyOS NEXT** | 🚧 开发中（opencode 配额/概览/统计/记录/多账号可用；缺 Command Code 与账户总览） | HAP（构建/签名/上架见 [harmonyos/README.md](harmonyos/README.md)） | [harmonyos/README.md](harmonyos/README.md) |

---

## 📸 截图

| 主页（亮色） | 主页（暗色） |
|:---:|:---:|
| ![Home Light](assets/screenshots/home-light.png) | ![Home Dark](assets/screenshots/home-dark.png) |

| 用量统计 | 使用记录 |
|:---:|:---:|
| ![Stats](assets/screenshots/stats.png) | ![Records](assets/screenshots/records.png) |

| 设置 | 登录 | 关于 |
|:---:|:---:|:---:|
| ![Settings](assets/screenshots/settings.png) | ![Login](assets/screenshots/login.png) | ![About](assets/screenshots/about.png) |

---

## ✨ 功能

- **配额窗口实时监控**：滚动 5 小时 / 每周 / 每月，进度条 + 剩余比例 + 重置倒计时
- **用量概览**：缓存命中率 / 命中量 / 总 TOKEN（含缓存命中）/ 请求数 / 费用 / 会话数
- **今日趋势**：24 小时输入 / 输出柱状图
- **用量统计**：Token 构成（输入 / 输出 / 推理 / 缓存读 / 缓存写 / 会话）、模型用量环形图 + 排行、费用/请求/总 TOKEN 三线趋势；点击环形图图例即可排除/加回模型（隐藏项带删除线），顶部总卡 / Token 构成 / 排行 / 趋势全部联动
- **DeepSeek 峰谷分档**：统计页可开关（默认关），把 DeepSeek flash 模型按「峰 / 谷」两条展示（北京工作日 09:00–12:00、14:00–18:00 为峰，其余时段含周末与法定节假日为谷）；只改统计展示口径，不改变同步数据与账单费用
- **会话历史**：按会话聚合请求数 / 输入 / 输出 / 推理 / 总 Token / 成本，分页浏览
- **使用记录**：请求级明细分页浏览，支持模型筛选，含模型 / Key 名称列
- **多账号支持**：用户管理（添加 / 切换 / 重命名 / 删除 / 重新登录），用量按账号隔离，记录与会话表显示 Key 名称列；账号可来自 OpenCode 或 Command Code（带来源徽标）
- **Command Code GOAT 支持**：登录 Command Code 账号后展示 5 小时 / 每周 / 每月三窗口配额与请求级明细（来源徽标 GOAT）
- **账户总览面板**：设置中可开关，聚合展示各账户配额三窗口、今日用量与跨账号合计 KPI、7 日费用趋势对比
- **内置 WebView 登录**：独立登录窗口打开 opencode.ai 控制台登录页，自动回填会话凭证与工作区，无需手动复制
- **自动同步**：增量同步（1/5/15/30 分钟可选；休眠后追平缺口会自动续拉，翻页上限截断不再静默成功）+ 每账号每 7 天自动全量校准一次（自愈历史缺口，也可随时手动「立即全量同步」）+ 同步范围设置（30/60/90/180 天 / 所有，仅决定取数深度，不删本地数据）；清理旧记录需在设置页手动「按同步范围清理」并二次确认
- **版本更新**：设置页检查 GitHub Releases；有新版可应用内下载（Windows 取 `.exe`，macOS 取 `.zip` 并定位到 Finder），失败时兜底打开发布页
- **双主题**：亮色 / 深色一键切换；中英双语界面
- **系统托盘 / 菜单栏**：Windows 关闭窗口最小化到托盘，macOS 关闭窗口最小化到菜单栏；应用图标使用品牌 Logo
- **macOS 增强**：菜单栏今日用量快捷面板（30s 刷新）、开机自启（LaunchAgent）—— 详见 [docs/macos.md](docs/macos.md)
- **本地优先**：所有数据保存在本机 SQLite，登录凭据仅用于同步官方接口

## 🖥 快速开始

### Windows

从本仓库 [Releases](releases) 下载 `GoGauge-vX.X.X-windows.exe`（单文件，无需安装）：

1. 双击运行，欢迎页点击「立即登录」弹出 opencode.ai 控制台登录窗口
2. 完成登录后自动进入面板并同步用量数据
3. 数据保存在 exe 同目录 `data\` 文件夹

> 需要 Windows 10/11（自带 WebView2 Runtime）。关闭窗口最小化到系统托盘，退出请用托盘菜单「退出」。

> ⚠️ **从 v2.1.0 及更早版本升级**：opencode.ai 已改用新的控制台接口，登录态随之失效。旧凭证会被自动清除，应用会回到欢迎页，重新登录一次即可（本地历史数据保留）。

### macOS

从本仓库 [Releases](releases) 下载对应架构的安装包（arm64 / x86_64），解压后将 `GoGauge.app` 拖入「应用程序」。

> 菜单栏快捷面板 / 开机自启 / 半自动更新 / Gatekeeper 放行等说明见 [docs/macos.md](docs/macos.md)。

### Android

从本仓库 [Releases](releases) 下载 `GoGauge-vX.X.X-android.apk`，在系统设置中允许「安装未知来源应用」后侧载安装。

> Android 版为 Kotlin + Jetpack Compose 原生实现，功能与桌面版一致，
> 构建 / 技术栈 / 与桌面版的差异详见 [android/README.md](android/README.md)。

### 源码运行

```bash
pip install -r requirements.txt
python entry.py
```

### 打包

**Windows**

```bash
build.bat
```

输出 `dist\GoGauge.exe`（约 17 MB，--noconsole 无黑窗，含 logo 图标）。

**macOS**

```bash
./build_macos.sh
```

输出 `dist/GoGauge.app`（无终端窗口，含 `.icns` 图标与菜单栏托盘支持）。

> 需要 macOS 11+（内置 WebKit，pywebview 使用 WKWebView）。关闭窗口会最小化到菜单栏。
> 双架构 / 依赖锁定 / CI 自动构建等详见 [docs/macos.md](docs/macos.md)。

## 📊 数据说明

- **数据来源**：OpenCode Go = opencode.ai 控制台接口（`/console/api`）—— `go/status` 配额 + `request-logs` 请求明细 + `service-accounts` Key 名称；Command Code GOAT = api.commandcode.ai internal API —— `billing/credits` / `billing/subscriptions` 配额 + `usage` / `usage/summary` 明细 + `usage/charts` 整周期聚合
- **总 TOKEN** = 输入（含缓存命中）+ 输出 + 推理
- **缓存命中率** = 命中 /（命中 + 未命中）
- **费用**：USD 原始值，人民币按 open.er-api.com 实时汇率换算（6 小时缓存，过期后后台刷新）
- **明细范围**：OpenCode 官方接口仅保留最近 30 天请求明细（配额窗口不受影响）；Command Code 的 `usage` 接口仅保留最近 24 小时 / 100 条，更早的数据由 `usage/charts` 周期聚合补齐

## 🔒 隐私

- 登录 cookie / token 仅保存在本机（Windows 打包版经 DPAPI 加密、macOS 打包版存入系统钥匙串），绝不上传
- 登录诊断日志（系统临时目录 `gousage_login.log`）只记录页面分类与截断后的导航 URL，不含 cookie 值；主流程日志（数据目录 `gousage_main.log`）仅记录启动/同步节点
- 用量数据全部本地存储，应用不含任何遥测

## 🛠 技术栈

Python · pywebview (WebView2 / WKWebView) · SQLite · Chart.js · pystray

## 📬 联系

- GitHub：[w-PiaoPiao/opencode-go-gauge](https://github.com/w-PiaoPiao/opencode-go-gauge)

## 🙏 致谢

- 数据提供：**OpenCode**
- 原始项目：**yphyphyph** —— [yphyphyph/opencode-go-gauge](https://github.com/yphyphyph/opencode-go-gauge)（本项目 fork 自该仓库）

## 📄 许可证

自 v2.2.5 起，GoGauge 采用 [MITNC-1.1（MIT + No Capture）](LICENSE) 协议：在 MIT 式宽松授权的基础上，排除对公开 AI 研究成果施加限制并保留自身不受限模型、或以邀请制封锁前沿能力的实体。个人、公司及不受该行为影响的团队仍可自由使用、修改、分发与商用，详见 [MITNC 协议](https://github.com/the-shop/mitnc)。

v2.2.4 及更早版本按其发布时的 [MIT 协议](LICENSE-MIT) 授权，已经授予的权利不受影响。