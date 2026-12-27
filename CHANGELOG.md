# 更新日志 / Changelog

## 1.0.2-lab.6 · Screening fix · 2026-12-27

* Retry a pending study after the chart history arrives. Keep the selected dates, unsaved edits and imported files intact. A late response cannot reopen a closed panel.
* 筛选联动新页时，历史数据到达后自动复算待完成的结果。保留原有日期、正在编辑的参数和已导入的文件。迟到的响应不会重新打开已关闭的面板。

## 1.0.2-lab.6 · Personal preview · 2026-12-24

* Open, group, pin and restore chart pages. Keep studies independent on new tabs. Choose tool shortcuts and a side or bottom panel.
* 新增浏览器式页面、分组、固定与恢复。新页独立保存指标，可自选常用工具和面板位置。
* Screen daily closes, save filters, and link a result to its chart with the same observation dates. Inspect average crosses, RSI re-entry and breakouts. Import local JSON and Tushare daily files.
* 已收日线支持组合筛选、保存条件、按原时段联动图表。可复盘均线交叉、RSI 回穿和区间突破，支持本地 JSON 与 Tushare 日线文件。
* Validate the desktop news replay against the same ETF closing tick. Export a 1, 5 and 15 minute study for the local JSON interface.
* 桌面事件回放与日线按 ETF 报价精度核对。支持导出快讯窗口，并在本机量化接口复算 1、5、15 分钟变化。
* Add an optional read-only desktop daily pack, manual paper orders and a portfolio grouped by currency. Keep all three separate from live alerts.
* 桌面版可选只读日线包。模拟单手动确认，组合按币种分列。归档与模拟数据独立于实时提醒。

## 1.0.2-lab.5 · Personal preview · 2026-12-24

* Separate A shares from the international market browser. Filter listings by venue, keep mixed watchlists intact, and return to the active chart.
* A 股独立入口与海外市场分类并列。按交易市场筛选，保留跨市场自选、工作区和原有行情来源。
* Exercise desktop navigation on Apple silicon and under Rosetta. Check session file permissions under both common and restrictive file creation masks.
* 核验 Apple 芯片与 Rosetta 转译下的桌面导航。补充不同文件权限环境下的会话存储检查。

## 1.0.2-lab.4 · Personal preview · 2026-12-24

* Differentiate a minute bar’s last price from the daily close and NAV. Label snapshots after the close and keep each date visible.
* 区分分钟柱末价、日收盘和基金净值。盘后对照保留每条数据所属日，来源报价和盘后记录分别标示。

## 1.0.2-lab.3 · Personal preview · 2026-12-24

* Keep the regular Tencent timeline available when fixed-price rows follow the close. Only show verified after-hours timestamps separately. The chart, replay, holdings and alert inputs stay independent.
* 盘后记录单列。腾讯分时保留日内最多 240 个时点，未结束的分钟、盘后时点不进入图中。持仓、提醒和快讯回放不换源。

## 1.0.2-lab.2 · Personal preview · 2026-12-24

* Add an optional local daily chart with independently dated close checks, turnover bars, historical event replay and explicit handoff to a simulation. Show the 5% group reserve in supported local model pickers.
* 增加盘后日线、成交额、同日归档核对、历史快讯回放与持仓试算衔接。分时参考可自由选价。接入本机用量时，模型组最低剩余达到 5% 即暂停。源码不含个人资料、行情样本或私人连接器。

## 1.0.2-lab.1 · Personal preview · 2026-12-24

* [Independent preview based on v1.0.1](docs/LAB.md). Separate desktop identity and data folder. Compare timestamped source observations without switching chart or alert inputs.
* 个人实验分支新增同屏对照、分钟快讯复盘、本机持仓试算和明暗界面。此前设计轮次仅作归档。保留原有 MIT 声明和下方上游历史。

## 1.0.1 — 2026-12-11

### 新增
- **图表指标跨设备同步。** 图表上设置的技术指标（类型、参数、显示/隐藏状态）按“品种:数据源”在设备间同步，此前只有绘图和笔记会同步。新增同步记录类型 `indicators`，Web、macOS、Windows、iOS、Android 共用同一套逻辑（`prototype/indicator-sync.js`）。
- **同步开关。** 设置 > 同步新增“同步图表指标”，默认开启，保存在加密的账户存储中，每台设备独立。关闭后既不上传也不应用远端指标；重新开启时先应用服务器已有指标，再补传本机尚无云端记录的指标。

### 行为说明
- 只同步指标列表。指标面板高度、缩放位置、手动坐标和对比品种仍各设备独立。
- 收到远端指标时复用现有图表，不重建图表，视口和绘图保持不变。发布前先比较内容（顺序无关），避免设备间来回覆盖。
- 离线修改先保存在本机，联网后补传；并发修改产生冲突时只能选择“本机”或“服务器”版本，不提供另存副本。
- 旧版服务器或旧版客户端不识别该类型时，指标留在待传队列，不影响绘图、笔记和自选列表同步。

### 构建与发布
- 所有安装包（macOS arm64/x64、Windows 安装版/便携版/ZIP、iOS 未签名 IPA 与模拟器包、Android APK）从同一份整合源码重新构建，版本号 1.0.1（Android versionCode 101）。
- **Android 改用新的发布密钥签名**（证书 SHA-256 `cdf54bc40558d7ef44ebf423fa436ba760c64f48e941935b0868b7ecd959da4c`）。与 1.0.0 的 APK 签名不同，无法覆盖安装，须先卸载旧版（会清除本机数据，请先确认已云同步）。
- 云端同步与 Web 须更新到本版本后才能同步指标。

### 验证
- 完整自动测试 553 项：552 通过、0 失败、1 项公网综合测试跳过。新增 `tests/indicator-sync.test.mjs`，覆盖开关、合并、跨设备编辑/清空、离线重试恢复和冲突。
- 移动公开资源隐私审计通过；macOS 包通过隔离目录自检。
- 未完成：Windows、Android、iOS 真机运行；图表上实时应用远端指标的多设备界面交互需用户验收。

## 1.0.0
首个正式版本。详见 GitHub Release 及 `docs/RELEASE-SOURCES.md` 中记录的 2026-12-08 / 12-09 桌面、Android、iOS 修订。
