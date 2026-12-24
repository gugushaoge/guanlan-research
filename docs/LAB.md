# Guanlan Lab · 观澜个人实验版

**Personal preview 1.0.2-lab.6** builds on [upstream v1.0.1](https://github.com/Felix-Theodore-Zeng/Guanlan/tree/v1.0.1) at [86d292e](https://github.com/Felix-Theodore-Zeng/Guanlan/commit/86d292e2174c5db5351c61a37f9e182a85b6ddf5). The original license and attribution remain in place.

**独立个人预发布 1.0.2-lab.6** 基于作者 v1.0.1。旧图册数字表示设计轮次。独立发布渠道与作者的安装、更新互相隔离。这里提供源码和构建说明，不提供作者的新安装包或应用商店版本。

See [the workbench guide](WORKBENCH.md) to create chart tabs, screen completed bars, import Tushare files or record manual paper orders.

[工作台说明](WORKBENCH.md)介绍新建页面、按已收柱筛选、导入 Tushare 文件和记录模拟订单。

## Markets · 市场切换

The A shares button opens a separate workspace. **Overseas** filters supported listings by venue. It reuses the active workspace quotes and shows their timestamp in UTC+8 when available. Unknown exchanges stay in the personal watchlist. The back button preserves the chart selection. On mobile, open the watchlist to reach both sections.

点击「A 股」打开国内研究台。点击「海外市场」按交易市场筛选，沿用当前工作区行情，报价时间按北京时间显示。未识别交易所的品种保留在自选中。返回时保留原先选择的图表。手机界面从自选页进入两个栏目。

The public source tree excludes private extensions, account data, model credentials, saved replays and paid feeds. Features that need those inputs show an unavailable state until configured. It contains no personal account for sign-in.

公开源码不带个人扩展、账户资料、模型凭据、历史回放文件和付费行情。相关功能在缺少数据时保留不可用状态。首次启动请创建本机账户。

### Verification · 复核

Use Node.js 24, install the locked dependencies with `npm ci --ignore-scripts`, and run `npm run check`, `npm run build` and `npm test`. To include the optional public feed check set `MOBILE_REAL_TESTS=1`. For the navigation test start the server with a temporary `GUANLAN_DATA_DIR`, then run `node scripts/verify-markets-browser.mjs` with `GUANLAN_TEST_CREATE=1` and `GUANLAN_TEST_URL` set to its loopback URL. Set `GUANLAN_TEST_CHROMIUM` for a nonstandard Chrome path. Only use this test with an empty local test profile.

用 Node.js 24 按上述命令安装锁定的依赖并检查、构建、测试。可选公网测试会访问公开行情。导航测试仅针对一次性本机测试资料，覆盖中英文、明暗切换、触屏与桌面，以及返回后的图表和市场分类。运行时不会下单或发送外部消息。

## Check a quote · 看清报价

Open **China → Sources → Compare sources** or choose **Compare sources** below a paused chart. Enter SH518880 to compare the last available Tencent point, a completed Sina five-minute bar, a delayed Yahoo minute bar, the HuaAn fund filing and any verified local Tushare close. Open a row for the independent source. The main chart keeps its symbol.

打开 **A 股研究 → 多源行情 → 同屏对照**。主源中断时也可从图下直接进入。输入 SH518880。腾讯用最后一个分时点，新浪、Yahoo 用完整柱结束时间，华安基金用每份净值所属日期，Tushare 只看本机已核实盘前稿。点行打开对应图或归档。沪深同码时在代码前加 SH 或 SZ。

A dash means there is no verified observation. No interpolation, automatic switch, trading or alerts. The stand-alone source distribution does not include private morning reports. A missing report does not reveal account permissions.

横线表示没有可核实的数值。不补格，不自动换价，不交易，不在此触发提醒。独立源码不带个人盘前稿。未收录不代表账号没有权限。[查看研究台双语说明](CN-WORKSPACE.md)。

## Daily history · 盘后研究

A compatible local companion or the optional desktop data pack can expose **Daily review** in China. This optional adapter checks the symbol, exchange, date, price basis and turnover unit. Data is read on demand. The source distribution contains the view and tests only. No local login, market subscription, personal archive or model service is bundled. If unavailable, the companion controls stay hidden.

具备相应本机扩展或桌面日线包时，选「A 股研究 → 盘后日 K」或「同屏对照 → SparkData 日 K」。该视图以同一来源的完整日线绘图。北京时间 15:30 是本机最早查询时点，来源的实际发布时间可能更晚。日线不作为盘中触发价。开高低相对昨收着色，蜡烛和成交额柱按开收方向着色。停牌和不明缺口分开列出。历史股票数据不复权，跨分红或拆分日的价格变化可能包含除权除息。

The pointer is an independent price level. Move left or right to select a session, up or down to change the pointer. Choose **Use close** to prefill a historical simulation. Saved costs and alert lines appear only after **My levels**. Selecting a local news marker opens a recorded minute chart. A time match cannot establish causality.

试算按钮只带入所选日真实收盘价。价格假设、成本、数量和计划留在本机。点击模拟提醒预览后，仍需明确保存才会改变本机设置。风险线按当前设置与历史价对照，不代表历史实际持仓。快讯可跳至发布、5 根和 15 根，数据只到分钟级。来源折溢价与同日净值推算分列。快讯回放、用户记录、应用扩展与用量凭据均不包含在分发包中。

**AI usage** shows the lowest available bucket for each supported Antigravity group. The connector checks again before a model request. At 5% or lower, or if the reading cannot be verified, that group pauses. Other manually configured chat providers have separate controls.

使用「AI 额度」查看本机模型组最低剩余，再点可收起。Gemini 组包含 Carbon 和 Neon。Claude 与该服务内的 GPT 共享另一组。这些读数不表示 Codex 客户端额度。读图和复核仍需用户确认。每次调用前核实，剩余 ≤ 5% 或无法核实时停用该组。

[Daily bars](https://spark-data.cn/plans/modules/basic) · [ETF fields](https://spark-data.cn/data/operations/FundIntradayDailyQuote?plan=free) · [HuaAn](https://www.huaan.com.cn/funds/518880/index.shtml) · [Tushare minutes](https://tushare.pro/document/2?doc_id=457)

## Release channel · 版本顺序

The root package sets the web and staged desktop version. Use `npm version --no-git-tag-version prerelease --preid=lab` for the next internal build, then `npm run build`, `npm run check`, `npm test` and `npm run desktop:stage`. Refresh the release notes. Review the diff before any commit. These steps do not publish.

根目录 package.json 是版本源。先确认上游基线和对应提交。保持该基线时依次使用 1.0.2-lab.1、1.0.2-lab.2、1.0.2-lab.3、1.0.2-lab.4、1.0.2-lab.5、1.0.2-lab.6。作者新版本需先独立核对、合并和验收，之后才更新 guanlanLab.base、commit 和下一个补丁预发布号。旧版历史随原版本保留。[语义版本规范](https://semver.org/)规定构建元数据不参与排序。个人预发布只在实验渠道内比较，不以版本高低跨渠道升级。

Desktop target **Guanlan Lab** uses `app.guanlan.research.lab` and separate application data. Automatic publishing is off. Android and iOS project versions are unchanged. Native package identity, signing and release checks remain separate tasks before any mobile distribution.

桌面暂存目标称作 Guanlan Lab，独立数据目录。Android、iOS 原生版本仍与原始项目一致。手机仅验网页布局。原生分发前需独立核对包标识、签名、递增内部序号和真机安装。下游不得沿用作者身份发包。
