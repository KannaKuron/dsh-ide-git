# Changelog — dsh-ide-git

> 倒序排列,新版本条目在最上面。条目格式:`## vX.Y.Z — YYYY-MM-DD` + 类型(feat / fix / docs / chore)+ 要点 + 相关链接。
> 纪律见 AGENTS.md「变更记录纪律」:发版前先更新本文件并随版本提交。

## v0.50.1 — 2027-01-02

**类型**：fix（合并 [PR #64](https://github.com/KannaKuron/dsh-ide-git/pull/64)，作者 [@xyz007qw](https://github.com/xyz007qw)）

- **「AI 写提交信息」支持纯未跟踪新文件仓库**：此前只有未 `git add` 的新文件时，宿主只把 staged 与已跟踪文件的 unstaged 两份 `git diff` 送给模型，未跟踪文件一份都没送，导致面板「变更」里明明列着文件，点「AI 写提交信息」却报 `400 bad-request: nothing to describe: stage or edit something first`。
  - 宿主半（`src/host/commit-message.js`）：新增 `untrackedPatchPartsOf`，对 `summary.changes.untracked` 逐个复用既有 `diff({untracked:true, path})`（`git diff --no-index /dev/null <file>`）生成新文件 patch 并入模型输入；读取数受 `COMMIT_MAX_FILES`（30）约束，超出部分计入 `input.dropped`（与 `commitInputOf` 的合并预算叠加后，`dropped` 恰好等于实际未送达模型的未跟踪文件数），单文件读取失败静默跳过；二进制/锁文件仍由 `commitInputOf` 既有规则过滤，总字节/行数预算不变。
  - 客户端半（`src/client.js` `ChangesPanel.aiRun`）：`summary` 已加载且 `total === 0`（`conflicted + staged + unstaged + untracked` 全空，即干净仓库或仅有 ignored 文件）时本地显示空态文案 `t('changes.empty')`（21 语言已有键，无新增词典键），不再发送必然失败的请求。
- **审查与验证**：
  - 贡献者提交 `npm test` 通过；维护者在本机 Windows 上将 PR（基线 v0.48.4）与最新 `main`（v0.50.0）合并后实测 `npm test` **224/224 通过、0 失败**（含新增用例 `commit-message: untracked new files are described, not answered with nothing to describe`）；GitHub Actions CI（run `53158185634`，批准后运行）`completed success`。
  - 额外边界实测（真实临时仓库直驱宿主路由 + fake LLM）：仅未跟踪中文文件名（`说明文档.txt`，模型 prompt 含原名与中文正文）、文件名带空格、仅空未跟踪文件均返回 `200`；staged + unstaged + untracked 混合场景三者全部送达（`input.files = 3`）；仅二进制未跟踪文件返回既有 `400 only-ignored-changes`；35 个未跟踪文件时 `input.files = 30`、`input.dropped = 5`，计数准确。
  - `ssr-check.mjs` 本机因 profile `react` 链接目标不存在而跳过（改动为点击回调内早退分支，不涉及渲染路径、hooks 依赖或词典键集）。
- 相关链接：[PR #64](https://github.com/KannaKuron/dsh-ide-git/pull/64)、[Release v0.50.1](https://github.com/KannaKuron/dsh-ide-git/releases/tag/v0.50.1)

## v0.50.0 — 2027-01-02

**类型**：feat · 可视化拖拽位置设置 + 四种底部落点自由定制；fix · 分支弹层真正磨砂模糊（Portal 到 document.body）

- **可视化拖拽放置控件（替换两个下拉框）**：设置「面板放置」里的「显示位置 / 底部排版」两个 `<select>` 换成一块迷你布局预览（`.dig-place-editor` / `.dig-place-stage`）：
  - 预览画出真实底部结构：上面的输入框卡片（含 `+`、`▾` 固定示意位）＋ 底部统计行（中间 `⚡ 18·420`、`▤ 121M`、`◔ 27%` 灰色固定统计胶囊示意）＋ 各自上方/下方的行槽。
  - 一枚带拖拽手柄的「Git 状态条」小标签（`.dig-place-chip`）落在当前位置槽里；**支持原生 HTML5 鼠标拖拽（`draggable` + `dragstart`/`dragover`/`drop`/`dragend`）拖到任一虚线框，也支持直接点击虚线框或键盘 Enter/Space 放置**（既好玩又不会卡在不会拖的人手里）。
  - 拖拽悬停目标框时高亮（`data-over="true"`），右上角显示「可拖拽 · 可点击」与当前落点摘要；只读配置下自动禁用并置灰。
  - 写入走 `writeRailFields` **单次原子 mutate**（`composerStatusSlotPatch(slot)` 生成字段补丁 + `textDraft` 乐观更新，失败自动回滚草稿并提示），杜绝位置和底部排版分两次写出现中间态。
- **位置落点扩展为 5 个（底部 4 种排列）**：
  - `输入框工具条`（`composerStatusPlacement: 'input'`，默认）——保持原有输入框内位置；切回输入框时保留用户上次选好的底部排版，下次切回底部不丢选择。
  - `拼到前面`（`composerStatusBottomLayout: 'front'`）——拼在底部统计行**最前面**（宿主统计胶囊左侧，`order:-1` + `dock.insertBefore(host, dock.firstChild)`）。
  - `拼到尾部`（沿用 `'inline'`，默认兼容 0.49.0 已存配置）——拼在底部统计行**尾部**（`27%` 右侧，`order:10` + `dock.appendChild(host)`）。
  - `单独一行 · 统计上方`（新增 `'line-above'`）——在输入框卡片和统计行之间**上方单独一行**（`dock.parentNode.insertBefore(host, dock)`）。
  - `单独一行 · 最底下`（沿用 `'line'`，默认）——排在统计行**下方最底下**独占一行（`dock.parentNode.insertBefore(host, dock.nextSibling)`）。
  - 四种底部模式都不改宿主 `.dock` 自身的 CSS（`flex-wrap` 仍为 `nowrap`），切换或卸载时移除临时 Portal 宿主容器 `[data-dig-status-dock-host]`，实测零 DOM 残留。
- **修复：分支下拉看起来没有磨砂（根因与修复）**：
  - **现象**：用户反馈 0.49.0 仓库下拉已有磨砂，但分支下拉（尤其只筛选出 1 个 `main` 时的高 76px 短卡片）看着是实灰块。
  - **根因**：仓库/分支外层 CSS 本来就一模一样，问题不在类名而在 **DOM 挂载位置**：弹层原先作为 `position:absolute` 内联在输入框卡片 `.card` **内部**。`.card` 的 `--dsw-specific-input-major` 是 100% 不透明背景；同时祖先 `.composerSeat` 带 `will-change: transform` 与 sticky `z-index:9`——它既是 `fixed` 后代的包含块，也是 **`backdrop-filter` 的采样背景根（backdrop root）**。因此挂在其内部的下拉只能采样到卡片内部那一小片纯色背景，采不到背后的会话文字/壁纸，短菜单几乎全部压在死背景上自然看不出模糊。
  - **修复（对齐官方 `ui-primitives/Menu.tsx` 的 `createPortal(list, document.body)`）**：新增通用 `PortalMenu` + `usePortalMenuPosition`（用触发按钮 `getBoundingClientRect()` 计算视口 `left`/`top`，默认在按钮上方 6px 打开、上方空间不足且下方够时自动翻转到下方；监听 `resize`/捕获阶段 `scroll` 并用 `ResizeObserver` 跟随分支列表异步加载后的高度变化）。仓库下拉、分支下拉与面板内 `ModelRoutePicker` 下拉统一通过 `PortalMenu` 挂到 `document.body`，`position:fixed`、`z-index:1100`，彻底跳出 `.composerSeat` 采样背景根与 `.card` 遮挡。
  - 点击外部关闭同时认状态条容器 `rootRef` 与浮层 `menuRef`（两者任一命中都算内部），支持 `Escape` 关闭，触发器再点一次正常 toggle 关闭；React Portal 内点击不冒泡误触外层。
- **验证（隔离 `DSH_HOME` + 发布版 `@deepseek-ai/dsh@0.4.1-alpha.2` + 本地模拟模型真回合生成 `1 轮 1 步·tok/s`、`缓存命中`、`2%` 真实统计胶囊）**：
  - **像素级模糊铁证**：在只过滤出 1 个 `main` 的 76px 短分支弹层正下方垫一层 `12px` 黑白棋盘格，截取菜单上边缘 3px 纯背景条带测亮度标准差：开启 blur 时标准差 **≈ 6.8×10⁻¹³（纯平模糊）**，禁用 `backdrop-filter` 后同位置标准差 **46.0（强烈棋盘对比）**——证明模糊真正采样并模糊了页面像素，而非仅有 CSS 字符串。
  - **交互实测**：Playwright `dragTo` 真鼠标 HTML5 拖拽把标签从输入框槽拖到「拼到前面」槽并持久化成功；点击 5 个槽位逐一在真实会话验证 DOM 位置（前/后/上/下/输入框）全部精确命中，切换回来零残留容器，宿主 `.dock` `flex-wrap` 全程 `nowrap`；`ModelRoutePicker` Portal 后点「模型」下钻二级面板与外点关闭均正常；全程 0 pageerror。
  - `npm test` **223/223 全绿**，`node --check` 与 `ssr-check` 4 项通过。
- **多语言**：移除两个下拉专用且不再使用的 5 个 `settings.composer.*` 键，新增 7 个拖拽控件文案键并更新 `placeHint`，全部同步进 21 本全量词典并保持键序完全一致。

## v0.49.0 — 2027-01-02

**类型**：feat · Git 状态条位置可配置（输入框 / 底部统计栏同行 / 底部最下方单独一行）+ 弹层统一为官方磨砂透明材质

- **状态条位置与底部排版两个独立设置**：在「设置」→「Git 工具窗口」→「面板放置」里，原有「Git 状态条」开关保留为总开关，下方新增两个下拉（row Config volatile 字段，实时写入实时生效，无需刷新）：
  - `composerStatusPlacement`（显示位置）：`'input'`（默认，输入框工具条，保持原有位置与行为）或 `'bottom'`（底部状态栏，即会话统计「N 轮 N 步 · tok/s」「N tok · 缓存命中 N%」与上下文百分比所在位置）。
  - `composerStatusBottomLayout`（底部排版，默认 `'line'`）：仅在 `composerStatusPlacement === 'bottom'` 时启用（在输入框时置灰展示以便发现选项）。`'line'` = **单独开一行（最底下，默认）**，独占会话统计下方最底部一整行，不与统计行抢位置；`'inline'` = **拼接到统计同一行**，跟在上下文百分比后面同一水平线排列。
- **底部挂载方式（真实 DOM 验证后定案）**：
  - 组件始终以 `conversation.input.left` 槽作为稳定的 React 挂载锚点（隐藏 `span[data-dig-status-anchor]`），位置切到底部时通过 `ReactDOM.createPortal` 把状态条卡片挂进当前输入框所属 `[data-composer-seat]` 下的 dock 区域：`'bottom-inline'` 挂进 `[data-composer-dock]` 内（`display:contents` 宿主容器，不新增多余布局盒），`'bottom-line'` 插在 `[data-composer-dock]` **之后**的同级独立行（`.dig-cs-dock-line-host`）。
  - **为什么不用 `conversation.composer.dock` 槽**：宿主 `InputBar` 仅在 `variant === 'composer'` 时渲染该槽，空白会话起草页（hero）不渲染——只挂该槽会让新建会话在发第一条消息前丢失仓库/分支条。`input.left` 始终挂载，配合 Portal 让底部位置在起草页和正式会话都一致生效，且**完全不修改宿主 `.dock` 的 `flex-wrap` 等 CSS**（隔离真机断言 `flexWrap === 'nowrap'` 且互不挤压）。
  - 卸载或切回 `'input'` 时清理函数移除 Portal 宿主容器（`[data-dig-status-dock-host]`），实测切回后零残留 DOM 容器、零 pageerror。
  - 底部胶囊尺寸对齐宿主统计胶囊（22px 行高、`1px 8px` 内边距、`secondary - 1px` 字号）。
- **弹出卡片材质与宿主官方磨砂透明完全同步**：
  - 根因：`.dig-cs-menu` 原先写着 `background-color: var(--dsh-any-op-menu-cordis, var(--dsw-static-neutral-bluish-850,#2c2c2e))` 且**完全没有 `backdrop-filter`**。未安装 `dsh-any-background` 时壁纸变量缺省，回退成不透明 `#2c2c2e` 死灰卡片（用户截图对比：宿主的「会话统计」/官方菜单是磨砂半透明，我们的仓库/分支下拉是不透明块）。
  - 修复：仓库弹层、分支弹层、`ModelRoutePicker`（AI 提交信息模型）弹层统一改为与官方 `MenuSurface` 及本插件 `.dig-menu` 一致的材质配方——卡片带 `data-menu-material="translucent"`、`isolation:isolate`、`background:transparent`，材质画在独立 `::before` 层（`z-index:-1`、`border-radius:inherit`、`background:var(--dsw-specific-menu,...)`、`backdrop-filter:var(--dsw-menu-backdrop-filter,...)`、`pointer-events:none`），去掉 `data-cordis-panel` 与所有 `--dsh-any-*` / 不透明色覆盖。该标识也被 `dsh-any-background` 原生识别（菜单层令牌与模糊变量在 `[data-menu-material]` 上覆盖），有无壁纸插件两种环境材质都与宿主官方菜单一致。
  - `.dig-cs-menu` 改为纵向 flex + `overflow:hidden`（滚动放在内部 `.dig-pick-list` / `.dig-cs-menu-scroll` 中），磨砂层不随内容滚动跑偏；搜索输入框与列表项保持透明不叠白底。
  - 实测（隔离 `DSH_HOME` + 发布版 `@deepseek-ai/dsh@0.4.1-alpha.2` + 本地模拟模型跑通真实回合生成真实统计胶囊，Playwright + Chrome）：三种位置弹层的 `::before` computed `backgroundColor: rgba(48, 49, 54, 0.64)` 与 `backdropFilter: blur(40px) saturate(1.5)` 均与宿主「会话统计」弹层及官方 `MenuSurface` **逐项完全相等**；三种位置切换实时持久化到 profile `cordis.patch.yml`，全程 0 pageerror；`ModelRoutePicker` 弹层同为磨砂透明。
- **多语言**：`settings.composer.title`/`hint` 更新为状态条通用表述，新增 8 个 `settings.composer.*` 键，全部同步进 21 本全量词典（ZH、EN 与 19 门 `LOCALES`，插入位置一致保证键序对齐）。
- **测试**：`npm test` 223/223 全绿（更新 `.dig-cs-menu` 材质断言为官方 theme-owned 材质契约，新增状态条位置/底部排版端到端接线单测）；`scripts/ssr-check.mjs` 4 项通过；隔离实例三种位置、默认值、设置写入持久化、Portal 挂载与清理、材质对比均实测通过。

## v0.48.4 — 2027-01-01

**类型**：feat · Git 报错人性化解析 + 推荐处理建议与一键操作，提示随界面当前语言实时切换

- **需求与根因**：用户实测 v0.48.3 的原生 Toast 后指出两点：(1) 直接把 `git pull --no-rebase failed: fatal: unable to access ...` 这类命令行原文弹出来不够人性化，要求分辨常见 git 报错（拉取/合并/推送/冲突/认证/网络等）给出人话原因与推荐处理办法（如先拉取再推）；(2) 提示必须跟随 DSH 当前界面语言，不能全是中文或写死一种语言。另核对发现两个缺口：① DSH 原生内置 8 门界面语言（`zh`/`en`/`ja`/`es`/`fr`/`de`/`ru`/`pt`，见 `@deepseek-ai/dsh-client-locale`），而本插件原有 21 本全量词典里没有 `es`（西语会回退英文）；② 宿主 `merge()`/`rebase()`/`cherryPick()`/`revert()`/`stashApply()` 遇到冲突时**不抛异常**，而是返回 `{ conflicted: true, output }`，客户端此前没检查该字段，导致合并/变基冲突时**完全不弹报错提示**（甚至先弹「正在变基…」）。
- **分类解析器（纯函数、与语言解耦，`src/client.js` 纯通知块内）**：
  - 新增 `classifyGitError(message, code, options)`，结合宿主错误码（`push-rejected`/`pull-conflict`/`pull-diverged`/`pull-dirty`/`git-timeout`/`git-missing`/`not-a-repo`/`undo-*` 等）与 git stderr 模式（`! [rejected]`/`non-fast-forward`、`protected branch`/`GH006`/`pre-receive hook declined`、`CONFLICT`/`could not apply`、`would be overwritten`、`unmerged files`、`upstream branch`/`tracking information`、`index.lock`、`Authentication failed`/`publickey`、`Repository not found`/`404`、`could not connect`/`could not resolve host`/`timed out` 等）把报错分成 **22 类**：`network`（网络不通/连接拒绝/DNS）、`gitTimeout`（超时）、`auth`（凭证/SSH 认证失败）、`repoNotFound`（仓库不存在或无权限）、`pushRejected`（非快进推送被拒）、`pushProtected`（保护分支/服务器钩子拒绝）、`pullDiverged`（快进拉取分叉）、`mergeConflict`（合并/应用冲突）、`rebaseConflict`（变基冲突）、`dirtyOverwrite`（未提交修改将被覆盖）、`untrackedOverwrite`（未跟踪文件将被覆盖）、`unmergedInProgress`（上次合并/变基未收尾）、`noUpstreamPush`/`noUpstreamPull`（未设上游）、`refNotFound`（分支/标签/提交找不到）、`notRepo`（目录非仓库）、`indexLock`（锁文件占用）、`permissionLocal`（本地文件占用/无写权限）、`commitEmpty`（无可提交更改）、`gitMissing`（Git 未安装/不在 PATH）、`undoFailed`（无法安全撤回）、`generic`（未归类兜底）。
  - 从报错中提取上下文放进结构化 `failure` 描述符：`op`（操作类型）、`remoteHost`（`https://`/`user@host:` 中的 host[:port]，**剥除 `user:pass@` 内嵌凭证**并清洗控制字符）、`files`/`fileCount`（从 `Merge conflict in ...` 和 `would be overwritten:` 缩进行提取具体文件，最多显示 2 个并给出总文件数）、`reason`（`failed:` 后首条有效行、去掉 `fatal:`/`error:` 前缀、≤96 字符，仅用于 `generic` 兜底文案）。除 `generic` 外其余 21 类文案**全部是纯母语人话句子**（原因 + 建议，不混英文 stderr）。
- **处理建议与可点动作按钮**：
  - 通知里只存 `failure` 数据 + `actionIds` + `handlers`（`pushGitFailureNotice`），文案在 `GitNativeNoticeHost` 渲染时通过 `formatGitFailureText(failure, t)` 查词典拼接——**不在弹通知时预翻译存死字符串**。
  - 动作按类型给出、走 `GIT_FAILURE_ACTION_LABEL_KEYS` 查词典标签（复用 `more.pullRebase`/`toolbar.fetch`/`all.retry`，新增 `toast.act.pullThenPush`/`toast.act.pullMerge`/`toast.act.copyDetail`）：`pushRejected` →「先拉取再推送」（经 `syncAfterFailureRef` 先 `pull merge` 成功后再 `push(confirm)`）+「复制详情」；`pullDiverged` →「拉取（合并）」/「拉取(变基)」；`refNotFound`/`noUpstreamPull` →「抓取(Fetch)」+「复制详情」；可重试类（`network`/`gitTimeout`/`auth`/`indexLock`/`permissionLocal`）→「重试」+「复制详情」。**「重试」仅在原方法为 `pull`/`push`/`fetch` 时提供**（`guard` 透传 `meta.method`/`meta.payload` 给 `reportFailure`），删除分支/重置/丢弃等操作永不出现重试按钮，杜绝一键重放破坏性操作；所有动作经 `failureActionHandlersRef` 调最新 `run`，带 `confirm: true` 原样传给宿主不绕守卫。
  - `copyDetail`（复制详情）：点一下先关弹窗，再把完整未截断的原始 git 输出写进剪贴板，并弹出简短的成功提示（`toast.copiedDetail`）。官方 `Toast` 无 hover 暂停，带按钮通知的停留时长延长到 **12–22s**（普通提示 7–15s），方便读完建议再点。
- **多语言跟随界面实时切换**：
- **西语按钮防英文回退**：`es` 不在插件 19 门 `LOCALES` 内，`all.retry`/`toolbar.fetch`/`more.pullRebase` 这 3 个复用动作键若只靠回退会显示英文（真机实测西语 Toast 出现英文 `Retry`），已在 `LOCALE_ES_TOAST` 内补西语覆盖（`Reintentar` / `Obtener` / `Traer (rebase)`），`toastTranslatorOf` 优先命中。
  - `shell.overlay` 槽注册加 `locale: LOCALE_NS`，并由 `apply` 传入 `ctx` + `toastTranslatorOf(ctx)`：`GitNativeNoticeHost` 内部按 `LocaleLive` 同一模式 `useEffect` 订阅 `ctx.get('locale').subscribe` 自触发重渲染（仅 `locale: LOCALE_NS` 不会重绘我们自有的组件——首轮隔离真机实测发现已打开 Toast 未随切语言更新后补上），每次渲染经 `activeLocaleOf(ctx)`（`locale.getSnapshot().active` 实时值）选词典，且重渲染不改 `key` 不重置官方 `Toast` 计时器。切换界面语言后弹出的报错立即用新语言，无需刷新页面。
  - 新增 45 个 `toast.*` 文案键写入全部 **21 本全量词典**（ZH/EN + 19 门 `LOCALES`，每本 487 键保持一致）。同时按用户要求以 DSH 原生支持语言为准：为 DSH 原生内置但本插件全量词典原本缺失的西班牙语 `es` 单独提供 **45 键补充词典 `LOCALE_ES_TOAST`**（经 `toastTranslatorOf` 对 `es`/`es-*` 主标签优先查它、其余键回退原有 `t()`），既不破坏 21 本全量词典键集相等的不变量，又让 **DSH 原生 8 门语言全部有完整母语报错提示**。
- **顺带修复冲突静默**：`run` 检查 `result.conflicted === true`（宿主 merge/rebase/cherry-pick/revert/stashApply 返回的非抛异常冲突）并走 `reportFailure`（`rebase` 传 `forceKind: 'rebaseConflict'`，其余传 `forceKind: 'mergeConflict'`），刷新面板后弹出带文件名与处理建议的原生提示；`result.pushError`（提交成功但推送失败）传 `{ method: 'push', localCommit: true }`，弹窗开头明确提示「本地提交已保存，只是后续推送失败」，防止用户误以为没提交而重复提交。composer/概览卡等非 Panel 直接抛错位也统一改走 `pushGitFailureNotice`。
- **验证**：`npm test` 222/222 全过（smoke 113 项，含 26 组真实 stderr 样本→22 类分类、凭证剥离、非重试方法无 retry、22 门词典（21 全量 + `es` toast 补丁）键集/零残留占位符/非英语门零中文/非英文门不回退英文，以及 `GitNativeNoticeHost` 订阅 `locale.subscribe` 切片断言）；`scripts/ssr-check.mjs` 4/4 OK；`scripts/layout-probe.mjs`（补中英双语按钮标签兼容）在隔离实例 13 档宽度 1600→380px `LP_EXIT=0`、0 `pageerror`。隔离 DSH 0.4.1-alpha.1 + Playwright 真机实测：拉取连不上远程弹人话 Toast（原因+建议，无 `fatal:`/命令行）；**同一已打开官方 `Toast` DOM 节点**切到中→英原地重绘为新语言且按钮同步变 `Retry`/`Copy details`（未重建、计时器不重置）；DSH 原生 8 门语言（中文/English/日本語/Español/Français/Deutsch/Русский/Português）逐一切换并触发拉取失败，8/8 全部渲染母语文案与母语按钮（西语 `Reintentar`/`Copiar detalles`，法语 `Réessayer`/`Copier les détails` 等，无英文回退）；「复制详情」把完整原始 stderr 写入剪贴板并弹「已复制完整报错详情」确认；本地 bare 远程领先一提交时推送被拒弹「推送被拒绝…建议先把远程更改拉下来合并再推送」，点「先拉取再推送」一键完成拉取合并并推送（本地 `HEAD` 与远程分支指向同一 sha、未推提交为 0）；非抛异常合并冲突（宿主返回 `conflicted: true`）弹出点明冲突文件名与 `<<<<<<<` 标记的人话 Toast；全程面板内错误横幅 0 处、`pageerror` 0 次。

## v0.48.3 — 2027-01-01

**类型**：feat / fix · 操作报错改用 DSH 原生 Toast 弹窗，不再在面板内插红字横幅

- **需求与根因**：用户反馈点拉取等操作失败（如远程仓库不可达）时，面板里会直接插入一段红字横幅（`.dig-banner`），要求改走 DSH 原生提示渠道（小弹窗），不要直接在插件界面报错，并希望发版。调研确认：DSH（含当前 `0.4.1-alpha.1` 及支持下限 `0.2.2-rc.5`）**没有**全局 toast/notification 服务，也不存在支持「左下/右下角或自定义位置、来源插件字段」的通知 API；官方插件发应用级弹窗的原生通道是 **`shell.overlay` list 槽**（由 ui-layout AppFrame 在所有列之外渲染）+ **`@deepseek-ai/dsh-client-ui-primitives` 的 `Toast` 原子组件**（与官方 `PluginRefreshToast` / `RowToast` / `chat.quota-notice` 同一先例）。`Toast` 固定在视口顶部居中（`top:40px; left:50%`，`createPortal` 到 `document.body`，`role="alert"`），`anchor` 只影响水平锚点，不支持左下/右下角；`tone:'success'` 为成功样式，失败通过 `icon` 传警告图标表达（沿用本插件内部 `Icon` 的 `warning` 路径，不引入官方退役图标集）。
- **实现（全部在客户端半 `src/client.js`）**：
  - 新增纯通知存储（`nativeNotices`、`pushNativeNotice`、`dismissNativeNotice`、`nativeNoticeHoldMsOf`：6000–12000ms 按文案长度自适应）与 `GitNativeNoticeHost`（优先渲染官方 `UIPrimitives.Toast`；宿主未导出 `Toast` 时降级为窗口层 fixed 顶部居中 `.dig-native-notice` 兜底条，`role="alert"` 样式同样读 `--dsw-alias-toast-*` token）。`apply` 内经软注入 `slots` 以 `slots.inject('shell.overlay', …)` + `id: 'dsh-ide-git:notices'` 注册进根层 overlay，随 effect 释放注销。
  - Panel 统一失败入口 `reportFailure(message, code)` + `guard(work, preserveError)`：删除 `error` / `errorCode` state 与 `.dig-banner` 渲染；`push-rejected` / `pull-diverged` / `pull-conflict` / `pull-dirty` 仍按 `code` 映射 `error.*` 本地化说明；`push-rejected` / `pull-diverged` 在 Toast 上附 `more.sync` 按钮（onClick 先关当前通知，再经 `syncAfterFailureRef` 调用最新一轮的「先 pull(merge) 后 push(confirm)」序列，不持有过期闭包）。中性提示仍保留 `note`（`.dig-note-banner` 非错误样式）。
  - 清理其余内嵌红字：composer pill 的红 `×`（`.dig-cs-error` 及其 TTL）、`WorktreeDialog` 的 `.dig-wt-error`、`RepoCard` 的 `writeError` 一律改走 `pushNativeNotice`；相关工作区/分支/仓库扫描/`openGitOutput` 失败同样收口到 `reportFailure`。保留两处**非报错横幅**内联位：「全部仓库」概览卡读取失败的原因 + `all.retry` 重试（不变量 22 要求）与工作区 diff 浮窗内容区的 `diffError`（替代原面板级 state，只在打开该 diff 时提示）。删除 `.dig-banner` / `.dig-cs-error` / `.dig-wt-error` 样式，新增 `.dig-native-notice` 兜底样式（所有 token 带 fallback）。
  - 不变量同步：`package.json` 的 `dsh.client.inject` 原本已声明 `@deepseek-ai/dsh-client-ui-primitives`，客户端原本已对其实施 guarded `require`，无需新增依赖或改 manifest；未改宿主半、无需重启宿主。
- **测试与跨平台修复**：`tests/smoke.mjs` 更新 `shell.overlay` 槽位断言，新增 `reportFailure`+`guard` 真实切片测试（code→hint、Sync action 经 ref 触发、preserveError 不重复报、原始消息回退、成功后不弹、源码无内嵌错误类名/state）、通知存储（序号、等级、hold、过期 seq 不误删当前通知）与 `GitNativeNoticeHost`（渲染官方 Toast 的 text/icon/tone/holdMs/actions 映射）测试。另修复 `tests/api.test.mjs` 的 `concurrent cold scans share one walk` 在 Windows 上的失败：原用 `#!/bin/sh` 脚本当 `DSH_IDE_GIT_BIN`（Windows CreateProcess 执行 `.sh` 抛 `EFTYPE` 导致误报 `git-missing`），改为利用宿主 `gitLog` 直接统计单次扫描与并发扫描的 git 子进程调用次数（断言并发次数不超过单次、且确实发生了 git 调用）。
- **验证（Windows 11，隔离 `DSH_HOME` = 临时目录，发布版 CLI `@deepseek-ai/dsh@0.4.1-alpha.1` Web，127.0.0.1:3198，`npm pack` 本地 tarball 安装，无 dsh-better-sidebar 走原生通道）**：`npm test` **220/220 通过**（0 fail / 0 skip）；`ssr-check.mjs` **4/4 OK**（临时 react@19.3.1/react-dom 提供渲染环境）；`layout-probe.mjs` **LP_EXIT=0**（13 档视口 1600→380px，0 pageerror）。Playwright（Chrome headless）真机实测：在绑定真实 Git 仓库（`feature/demo` 上游 `origin/feature/demo`、origin 指向不可达 `https://127.0.0.1:1/nonexistent.git`）的会话中打开主对话区 Git 标签，面板加载出真实分支与提交（branches=3、commits=2），点击 Pull（`[data-action="pull"]`）后，窗口顶部出现官方 `Toast`（`role="alert"`、`position:fixed`、`top:40px`、深色 `--dsw-alias-toast-bg`、警告三角图标），内容为 `git pull --no-rebase failed: fatal: unable to access 'https://127.0.0.1:1/nonexistent.git/': Failed to connect to 127.0.0.1:1 after 0 ms: Could not connect to server`；面板内 `.dig-banner / .dig-cs-error / .dig-wt-error` 数量为 **0**，全程 0 未捕获 pageerror（截图复核确认）。
- **限制**：仅实机验证 Windows + Web `0.4.1-alpha.1` 原生右侧栏/对话区通道；未装 dsh-better-sidebar 通道实测（Toast 挂在根级 `shell.overlay` 与座位无关）；桌面 Electron 与 0.2.2/0.3.0 旧代宿主未逐代重跑浏览器（API 面按 `Toast` 导出与 `shell.overlay` 槽全代存在 + 缺失兜底保障）。

## v0.48.2 — 2026-12-31

**类型**:fix（[#62](https://github.com/KannaKuron/dsh-ide-git/issues/62)：首次发布分支与推送错误提示）

- 首次发布明确传入远程和分支并建立上游；“发布分支”和工具栏推送共用确认框，指定远程与批量推送显示目标。
- 推送、拉取失败后仍刷新仓库，但保留原错误和操作提示；批量推送遇错停止。提交并推送支持首次发布，推送失败会明确提示本地提交已成功。
- 回归测试关闭 `push.autoSetupRemote`，用真实裸仓库核对命令参数、远端提交与上游关系，并覆盖失败刷新和提交部分成功。

## v0.48.1 — 2026-12-30

**类型**:perf（[PR #61](https://github.com/KannaKuron/dsh-ide-git/pull/61)：拖动分界线时减少分支树重复渲染）

- **改动**：`src/client.js` 的 `BranchTree` 用 `React.memo` 包裹；Panel 的 `deleteBranchEntries` 改为 `useCallback(..., [])`（闭包只使用入参与 `setDialog`），作为 `onDeleteEntries` 传给树时引用稳定。展开分支多时，拖动面板分界线只更新几何布局，不再逐行协调整棵分支树。
- **作者基准**（DSH 0.4.0-rc.2 Web、432 条展开分支，5 轮交替对照中位数）：rAF 间隔 P95 20.9→7.1ms（−66%），脚本执行时间 2271→689ms（−70%），超过 33.3ms 的间隔占比 1.03%→0%。
- **验证**：合并后 `node --check src/client.js`、`npm test` 214/214 通过（0 fail / 0 skip），`node scripts/ssr-check.mjs` 4/4，CI smoke 通过；未做真机 UI 复测（仅渲染缓存优化，交互路径不变）。

## v0.48.0 — 2026-12-30

**类型**:feat + fix（[PR #59](https://github.com/KannaKuron/dsh-ide-git/pull/59) by @BearBin1215；修复 [issue #60](https://github.com/KannaKuron/dsh-ide-git/issues/60) 与 [issue #56](https://github.com/KannaKuron/dsh-ide-git/issues/56)）

- **PR #59（已合并于 `2eba4e9`，作者 @BearBin1215，`src/client.js` +9/−3）**：删除分支 / 标签等确认框的危险按钮悬浮时，通用 `.dig-btn:hover` 的半透明底色覆盖了实心危险底色，导致白色标签难以辨认；现在危险 / 主按钮使用前景色 token 与不透明的危险色混合，并补上危险按钮悬浮底色，同时提高亮色调动作条状态图标（success / warn）的对比度。
- **Issue #60 根因与修复**：PR #55 把 `.dig-commit-author` 改成 `flex:0 1 auto;width:96px;min-width:52px`，带长分支徽标的行会单独把作者列压到 52px，图谱起点逐行漂移；同时 `.dig-commit-subject{flex:1 1 140px}` 与尾部 `.dig-commit-fill{flex:1 1 0}` 都扩张，剩余空间被二者平分，标题截断时右侧仍留空白。现在作者列固定 `flex:none;width:96px`（日期列同样固定），删除 `.dig-commit-fill` 元素与样式；标题改为 `flex:1 1 0;min-width:60px` 吸收全部剩余宽度，长分支徽标改为 `flex:0 1 auto;min-width:0` 在窄行先让步，保持标题至少 60px 可见，只有文本真正放不下时才省略。
- **Issue #56 实现**：宿主 `src/host/git.js` 新增 `untrackedStatsOf()`（并导出 `UNTRACKED_STATS_LIMITS`），直接读取工作区文件统计未跟踪文件的新增行（`deletions: 0`），用 git 的二进制启发式（前 8000 字节含 NUL 记 `binary: true`、0 行）；跳过符号链接、非普通文件、子模块 / 目录与超过上限的路径；上限为 1000 个文件、单文件 1 MiB、单次合计 8 MiB（并发 16），单文件读取失败静默跳过、不报错。`src/host/read.js` 的完整 `summary` 与 `stats` 都输出未跟踪统计，`stats` 新增 `untracked` 组；`src/client.js` 的 `applyStats` 合并 `untracked`、`composerStatsLinesOf` 汇总 `unstaged` / `staged` / `untracked` 三组，旧宿主缺少 `untracked` 字段时保持兼容。同一文件暂存前后新增行数一致（未跟踪 +4 → 已暂存 +4）。
- **文档与版本**：`README.md` / `README_EN.md` 同步提交列表对齐 / 标题宽度与未跟踪行数统计口径；`AGENTS.md` 增补不变量 26（统计口径与上限）；`package.json`、`dsh.plugin.json` 版本升至 0.48.0（仓库无 `package-lock.json`）。
- **测试**：`npm test` **214/214** 通过（0 fail / 0 skip；新增 4 项回归）；`node scripts/ssr-check.mjs` 4/4；`node --check src/client.js` / `src/index.js` / `src/host/git.js` / `src/host/read.js` / `scripts/layout-probe.mjs` 与 `git diff --check` 通过。`tests/api.test.mjs` 新增未跟踪统计集成用例（无尾换行、空文件、中文空格 / 制表 / 换行路径、二进制、超过 1 MiB 文件、嵌套目录与嵌套仓库、符号链接 / 悬空链接 / 不可读文件（POSIX）、`stats: false` 延迟、暂存迁移）与 `untrackedStatsOf` 上限单元用例；`tests/smoke.mjs` 新增提交行 CSS / 列序回归与客户端 `applyStats`、三组行数汇总断言；`scripts/layout-probe.mjs` 每档宽度断言所有提交行图谱起点一致、作者列宽一致、无 `.dig-commit-fill`、可见标题右侧无空白，并把 744px / 446px 加入宽度扫描。
- **真机验证（macOS，隔离 `DSH_HOME=/private/tmp/dsh-048-ide-git-home`，发布版 CLI `@deepseek-ai/dsh@0.4.1-alpha.1` Web，127.0.0.1:39617，本地 `npm pack` 的 dsh-ide-git 0.48.0 安装；最终 `src/client.js` 同步到实例 `node_modules` 副本（与提交树逐字节一致）后复跑探针；未安装 dsh-better-sidebar）**：
  - `layout-probe` 全过：演示仓库扩展为 16 条分支（含多条超长分支名）、18 条提交（含超长标题）、11 个变更行；13 档视口 1600→380px（含 744 / 446）布局稳定且 0 pageerror；每档 `graphSpread=0`、作者列宽恒为 96px（`authorSpread=0`）、可见标题右侧空白 `subjectGapMax=0`、无 `.dig-commit-fill`。744px 下超长标题被省略时标题宽 282px 且右缘贴齐行尾（gap 0）；446px 下带长分支徽标的行标题保持最小 60px、右缘 gap 0（长徽标先收窄）。
  - `conversation-probe` 全过：`conversation.view` Git 标签渲染真实仓库数据、沉浸布局 ancestors=4 / seat 924px / gap=0、打开提交详情保持 columns、`/remote` 回退发出 31 次请求、0 未捕获错误；settings surface 不可达的两项开关按探针规则跳过。
  - Issue #56 隔离实例 API 验证（`/api/dsh-ide-git/summary` 与 `/stats` 针对演示仓库）：`summary(stats:false)` 返回 `statsDeferred:true` 且未跟踪行数为 0；完整 `summary` 与 `stats` 对 `untracked-lines.txt` 返回 `[path, 4, 0, false]`；`untracked-binary.bin` 为 `binary:true, additions:0`；`untracked-empty.txt` 为 0；1.5 MB 的 `untracked-huge.txt`（超过单文件 1 MiB）跳过且 `additions:0, binary:false`；`untracked-link.txt` 符号链接跳过；经插件 `stage` 接口暂存后该行进入 `staged`（`additions:4`）且从未跟踪消失，`unstage` 后恢复为未跟踪，全程无报错。
- **验证限制**：仅在 macOS 上验证 0.4.1-alpha.1 发布版 Web 隔离实例；Windows / Linux 未实机运行（路径拼接使用 `node:path`，POSIX 符号链接与权限用例在 Windows 按平台跳过）；桌面端 Electron、0.2.2 / 0.3.0 旧代宿主、dsh-better-sidebar 底座通道与真实远程 P2P 未重新验证；未在 UI 中逐键点击暂存 / 取消暂存（通过实例 API 验证，客户端合并逻辑由单元测试覆盖）；446px 下同一行有 3 个以上长分支徽标时徽标会被压缩到省略、标题停留在 60px 下限。


## v0.47.0 — 2026-12-30

**类型**:chore（适配 dsh 0.4.1-alpha.1：契约复核零代码改动、文档基线更新）

- **适配事实**：以 dsh 0.4.1-alpha.1（`origin/master` `c66d095128`）为宿主复核本插件 v0.46.3。`engines.dsh`、`@deepseek-ai/dsh` peerDependency 与 `dsh.plugin.json` 的 `engines.dsh` 保持 `>=0.2.2-rc.1`；`src/` 无改动。
- **契约复核**：`ui-deliverables` 的 `FileDiff.tsx` / `FileDiff.module.css` / 客户端入口导出自 `0.4.0-rc.1` 未变，仍未 re-export `FileDiff` / `hunkRows` / `splitRows` / `renderedHunks`，LineDiff 保留；`ui-primitives` 仅新增 `DisclosureAccessoryProvider`、`PermissionIconAutoReviewOff*` 与 `RiskConfirmationRemember` 类型，插件使用的 `FileTypeIcon` / `Menu` / `PathLabel` / `Tooltip` / `languageForPath` / `useCodeHighlighter` 仍在入口；`ui-sidebar-right` 仅 CSS 与内部拆分判断调整，`sidebarRightTabs` / `sidebarRight` / `sidebar.right.pane.tab` 契约未变；`ui-conversation` 的 `conversation.view` 槽位与 `input` hub 引用 API 未变；`connection.fetch.register`、`webServer.register`、`configForms`、`modelDirectories`、`workspaces.list/environments` 读取面均未变。
- **升级指引逐项评估**：`cordis-fiber-liveness` / `cordis-fiber-signal` / `cordis-fiber-error` / `cordis-bail-result`：插件只调用 `nativeFiber.dispose()`（已用 `Promise.resolve(...).catch` 收口），不使用 `fiber.uid` / `fiber.state` / `assertLive` / `assertActive` / `fiber.signal` / `isBailed`，`slash/input-insert-text` 仅作为 bail 调用方且监听器返回 `true | undefined`；`session-modes`、`sidebar-text-preview`、`inbox-admitting-projection`、`workspace-installation-directory`、`file-creation-mode`、`browser-binary-results`、`local-shell-providers`、`auto-review-response-review`、`deepseek-credential-sources`、`agent-preset-select`、`cua-preset-tools`、`schedule-cleanup`、`pi-ai-1-12-model-catalog`：插件不引用对应 API / 预设 / 槽位（不实现 `IWorkspaces`、不调用 `ctx.fs.writeText/writeBytes` / `ctx.shell` / `workspaceFiles` Remote 二进制 / `deepseekAccount` / 自动权限审查 / Schedule 清理，不读 `pendingSubmissions`、不渲染 `conversation.chat.flow`、不引用预设），无需改动。
- **官方能力评估**：官方仍未把行号 diff（`FileDiff` / `hunkRows` / `splitRows` / `renderedHunks`）开放到 `ui-primitives` 或 `ui-deliverables` 入口；新增的 `DisclosureAccessoryProvider` 仅服务 `DisclosureRow`，本插件不使用该组件，无新增可复用 UI 能力可切换。
- **文档与版本**：`AGENTS.md` / `README.md` / `README_EN.md` 的 0.4 代验证基线更新为 0.4.1-alpha.1，并记录契约复核与指引审计结论；`package.json`、`dsh.plugin.json` 版本升至 0.47.0（仓库无 `package-lock.json`）。
- **测试**：`npm test` **210/210** 通过（0 fail / 0 skip）；`node scripts/ssr-check.mjs` 4/4 通过。
- **真机验证（macOS，隔离 `DSH_HOME=/tmp/dsh-041-ide-git-home`，发布版 CLI `@deepseek-ai/dsh@0.4.1-alpha.1` Web，127.0.0.1:39513，本地 `npm pack` 的 dsh-ide-git 包（初测用与源码等价的 0.46.3 包，最终 0.47.0 包复跑 `layout-probe` 与 `conversation-probe` 全过）；未安装 dsh-better-sidebar）**：`layout-probe` 全过——绑定 `demo-repo`（origin 名 `demo-repo-origin`）、11 条分支、20 条提交、7 个变更行，11 档视口 1600→380px 布局稳定（380px 为 compact），changes 头部无溢出，0 pageerror；`conversation-probe` 全过——`conversation.view` Git 标签渲染真实仓库数据、沉浸布局 ancestors=4 / seat 924px / gap=0、打开提交详情保持 columns、`/remote` 回退发出 31 次请求、0 未捕获错误（settings surface 不可达的两项开关按探针规则跳过）；`settings-card-probe` 全过——17 个动作开关与宿主行 Config / profile patch 一致、刷新与快速连点 / 55ms 并发写入均保持、0 pageerror；`dock-probe`（native）全过——原生右侧栏浮动 / 收回停靠 / 分屏 / 全屏、窄栏 190px compact 与 tree 折叠恢复均正常、0 pageerror（该探针前若刚跑过 `settings-card-probe`，需先重置被其翻转的动作条配置）。
- **验证限制**：本轮只对 0.4.1-alpha.1 发布版 Web 启动隔离实例并安装本地 tarball；`dsh-better-sidebar` 可选底座通道未在 0.4.1-alpha.1 上单独安装验证（原生右侧栏与 `conversation.view` 通道已真机验证）；桌面端 Electron 与 0.2.2 / 0.3.0 旧代宿主未重新起实例回验；未做真实远程 P2P 与壁纸插件联动验证。
## v0.46.3 — 2026-12-29

**类型**:chore（修正 package 内 CHANGELOG 标题）

- **文档**：修正 v0.46.2 条目在 CHANGELOG 中的标题多出一个 `+` 前缀的问题（仅文档，代码无变化）；`npm test` 210/210 通过。

## v0.46.2 — 2026-12-29

**类型**:perf（[PR #58](https://github.com/KannaKuron/dsh-ide-git/pull/58)：缩小沉浸模式的样式重算范围）

- **根因**：沉浸布局原先用宽范围 `:has()` 选择器选中 seat 到滚动容器之间的祖先；输入与虚拟列表滚动时会触发整个 Git 面板子树的样式重算。
- **改动**：`ConversationPanel` 在沉浸开启时用 `useMeasureLayoutEffect` 为 seat 到 `[data-conversation-scroll]` 之间的每个祖先添加 `data-dig-immersive-layout="1"`（`WeakMap` 按祖先引用计数租约，卸载或关闭时只恢复本模块写入的属性值，滚动容器本身不标记）；CSS 改为简单属性选择器 `[data-dig-immersive-layout="1"]{flex:1 1 0!important;min-height:0!important;overflow:hidden!important}`，不再对 Git 树使用后代范围 `:has()`。探针补充标记断言与 `DIG_PROBE_LOCALE`，冒烟测试新增无宽范围 `:has()` 与属性选择器断言。
- **作者基准**（DSH 0.4.0-rc.1，210 分支 / 约 1.26 万次提交，3 轮交替对照中位数）：样式重算输入 957→57ms（−94%）、滚动 504→136ms（−73%）。
- **验证**：`npm test` 210/210、`ssr-check` 4/4；隔离实例（dsh 0.4.0-rc.1 Web）`conversation-probe` 全过（ancestors=4、pinned=4、scrollPinned=false，seat 高 924px 与可视区一致，gap=0）；`layout-probe` 1600→380 共 11 档宽度无回归；自测切换「对话」tab 卸载后标记数 4→0，切回 Git 恢复 4/4，全程零 pageerror。


## v0.46.1 — 2026-12-29

**类型**:fix（[PR #55](https://github.com/KannaKuron/dsh-ide-git/pull/55)，修复 [issue #54](https://github.com/KannaKuron/dsh-ide-git/issues/54)：多屏响应式布局，320 / 375 / 768 / 1024 窄面板）

- **三栏阈值**：沉浸式 `conversation.view` 席位原来无条件使用三栏；当面板自身宽度只有 705–737px 时，固定的树列 200px 与变更列 290px 把历史列压到约 200px，筛选栏横向溢出、提交主题被挤成 0 宽。现在仅当面板宽度 ≥ 960px 才保持三栏，否则回退纵向 `stack`；1440px 宽屏行为不变。
- **堆叠/紧凑高度分配**：`stack` 的树/变更默认比例从 36%/46% 调为 25%/47%，`compact` 从 42%/46% 调为 26%/50%，同步 CSS `max-height` 与 `PANE_DEFAULTS`；`.dig-pane-main` 补 `min-height:0`，紧凑树补 `min-height:0;display:flex;flex-direction:column;overflow:hidden`。375px 下历史区由 28px 恢复到 129px、变更列表完整显示；320px 下历史区由 0 恢复到 52px，主体不再纵向溢出；768/1024px 的变更列表与历史同时可读。
- **筛选栏与提交行**：`.dig-filters` 改为 `flex-wrap:wrap`（去掉横向滚动裁切），路径筛选 `flex:1 1 96px;max-width:140px`；提交作者 `flex:0 1 auto;width:96px;min-width:52px`、主题 `flex:1 1 140px;min-width:0`。1024/768px 下 6 个筛选项完整可见，提交主题恢复显示并以省略号截断。
- **手机顶栏**：窄屏下分支胶囊固定单行 22px、最小宽度 60px、名称不换行并用省略号；320/375px 的 `main` 不再拆成两行或三行，顶栏间距收紧为 4px。
- **更多操作菜单**：`openMenuAt(event, items, anchor)` 支持锚点；`.dig-rail-more` 以按钮矩形的边缘为锚点（竖排贴右，横排贴下），不再跟随事件坐标弹到视口左上角遮挡顶栏。375px 菜单落在按钮下方右对齐，320px 因下方空间不足上翻到面板内顶部。
- **提交详情浮窗**：`.dig-detail-side` 宽度由固定 272px 改为 `clamp(120px, 34%, 272px)`；320/375px 文件侧栏收窄到约 120px，给右侧提交说明与预览留出空间，宽屏仍为 272px。文件行补窄屏文件名优先级：通用 `.dig-row-label{flex:1}` 被 `.dig-row-sub` 的 `max-width:45%` 目录挤到 1px（只见 `src/ex…`，看不到 `csv.js` / `pdf.js`），现由 `.dig-detail-side .dig-row-file .dig-row-label{flex:0 1 auto;min-width:0}` 与 `.dig-row-dir{flex:1 1 0;min-width:0;max-width:none}` 让文件名按自然宽度显示、目录吸收剩余宽度并可在必要时缩到 0。
- **测试**：`tests/smoke.mjs` 的 paneCore 导出补 `PANE_MAIN_MIN_H`，堆叠上限断言同步新比例（460/274，主区保留 150px）。`node tests/smoke.mjs` 104/104 通过，`npm test` 210/210 通过。
- **真机验证**（macOS，隔离 DSH_HOME，dsh 0.4.0-rc.1 Web，127.0.0.1:3099）：1440px 保持三栏；1024/768px 为 stack，筛选栏无横向溢出（clientWidth = scrollWidth），提交主题宽 277/261px，历史区高 129/226px；375/320px 为 compact，历史区高 129/52px，分支选择器 60×22px 单行，更多操作菜单锚定在面板内（320px 上翻），主体无纵向溢出；提交详情浮窗侧栏 121px 时预览区可读（1440/1024 为 273px，768 为 251px）。

## v0.46.0 — 2026-12-28

**类型**:feat（适配 ds-harness-remote 远程模式：Git 面板在远程会话中可用）

- **根因**：ds-harness-remote 只发现并转发官方 Connection Fetch 的 exact 路由（`connection.fetchRoutes` 与 `webServer.exact` 的 owner 目录），而本插件原来只在 `webServer` 注册前缀路由 `/dsh-ide-git/api`；远程模式下它的 `window.fetch` 包装找不到路由 owner，请求落回客户端本机宿主，并把远程会话的 cwd（例如 Windows 的 `C:\…`）交给本机 `path.isAbsolute` 校验，面板因此显示 `cwd must be an absolute path`。
- **宿主半**：每个 `METHODS` 方法经 `ctx.inject(['connection'], …)` 调用官方 `ctx.connection.fetch.register({ path: '/api/dsh-ide-git/<method>', methods: ['POST'], requestBody: 'buffered', fetch })` 注册一条 exact Fetch 路由，与旧前缀路由共用 `dispatch()` 与 JSON 信封；`connection` 保持软依赖（不放进 `export const inject`），缺 connection 的宿主仍靠前缀路由加载。旧 `/dsh-ide-git/api` 前缀路由继续保留给旧客户端与配对代理。
- **客户端半**：`API_BASE` 改为相对 `api/dsh-ide-git`（保持 mount-relative）；`send()` 在首个「不是 JSON 信封且状态不是 403」的应答上一次性切换到 `LEGACY_API_BASE = 'dsh-ide-git/api'` 并保持粘性（用于宿主半尚未重启的旧构建）；403 是远程插件对未授权 / 未安装 / 未更新宿主的拒绝，绝不回退本机，而是报出带宿主机修复指引的错误。
- **测试**：`npm test` **210/210** 通过；`tests/smoke.mjs` 增加 API base、回退条件（非 403）、软注入与竞态断言；`tests/api.test.mjs` 新增 exact Fetch 路由镜像整张方法表、POST / buffered 形状、与旧路由信封一致、坏 JSON 返回 400 的用例；`scripts/conversation-probe.mjs` 与 `scripts/overview-probe.mjs` 的路径匹配改为 `/api/dsh-ide-git/…`，并顺带把对话探针里 v0.45.3 已移除的 composer-overlay 属性断言更新为当前沉浸布局契约。
- **真机验证（macOS，隔离 `DSH_HOME=/tmp/idgit-verify/home`，发布版 dsh 0.4.0-rc.1 Web，127.0.0.1:3099，本地打包的 dsh-ide-git 0.45.3（本改动）+ ds-harness-remote 0.6.13）**：`POST /api/dsh-ide-git/version` 与旧 `POST /dsh-ide-git/api/version` 都返回 `{"ok":true,"data":{"git":"2.56.1","available":true}}`；ds-harness-remote 的 `settings.get.remoteRpcPlugins` 自动列出 `dsh-ide-git` 的 **57** 个 `fetch POST /api/dsh-ide-git/<method>` 端点；`plugin.route.resolve` 对新 key 返回 `dsh-ide-git`、对旧前缀 key 返回 `null`；`scripts/conversation-probe.mjs` 全绿（Git 标签页渲染真实仓库数据、`/remote` 代理回退发出 31 次请求、0 pageerror）。
- **使用要求**：被远程连接的宿主机也必须安装并启用 dsh-ide-git（同版本或更新）并重启，然后在宿主机 **Remote → 第三方插件授权** 勾选 `dsh-ide-git`；远程通道单次响应上限 4 MiB、请求上限 30 秒（ds-harness-remote 自身限制），大文件预览或慢 git 操作会失败。
- **验证限制**：未做真实两机 P2P 远程会话的端到端点击（需要两台设备登录同一 Remote 账号）；远程转发落点由 ds-harness-remote 0.6.13 的 `plugin-route-fetch` / `httpOwners` / `RemoteRpcPolicy` 源码与隔离实例的目录发现、`plugin.route.resolve` 结果确认。未复跑 0.2.2 / 0.3.0 旧代宿主（所用 `connection.fetch.register` 自 dsh 0.1.2 起存在，客户端另有旧路径回退）。
- **发布**：https://github.com/KannaKuron/dsh-ide-git/releases/tag/v0.46.0

## v0.45.3 — 2026-12-26

**类型**:fix（适配 dsh 0.4.0-alpha.2：沉浸模式布局与 diff 预览绝对路径）

- **沉浸模式布局**：0.4.0-alpha.2 移除宿主的 `data-conversation-composer-overlay` 契约后，`conversation.view` 的 Git 席在沉浸模式不再写该属性，改由插件自有 CSS 规则 `[data-conversation-scroll]:has(.dig-conversation-seat[data-immersive="1"]) :has(.dig-conversation-seat):not(.dig-conversation-seat){flex:1 1 0;min-height:0;overflow:hidden}` 恢复视图区限高；面板内部滚动恢复，审批/提问安全阀与原有 composer 隐藏规则保持不变（0.2.2-rc.5 / 0.3.0-rc.1 / 0.4.0-alpha.1 的 scrollBody 直接子元素是 viewArea 与 composerSeat；0.4.0-alpha.2 在两者之间插入了 display: contents 包装层，旧的 `> :not([data-composer-seat])` 规则因此失效，改用 `:has(.dig-conversation-seat):not(.dig-conversation-seat)` 匹配 seat 的所有真实容器）。
- **diff 预览「打开文件」**：0.4.0-alpha.2 的 `workspaceFiles` 强制绝对 `location.path`，`openInFilePreview` 与 `fileDockOf` 的 `openFile` 改用 `absolutePathOf(seed.repoRoot || seed.cwd, seed.path)`；修复相对仓库路径在 `sidebarRight.openResource` 被宿主以 `gateway/bad-request` 拒绝的问题（同时保留 POSIX 与 Windows 路径处理）。
- **文档与测试**：清理注释中的旧 overlay 契约描述；`AGENTS.md` / `README.md` / `README_EN.md` 的 0.4.0 代验证基线更新为 0.4.0-alpha.2；`tests/smoke.mjs` 新增两处回归断言（不再写 composer-overlay 属性、新 CSS 规则存在、打开文件走绝对路径），并对 `absolutePathOf` / `filePreviewAddress` 做行为断言。
- **测试**：`npm test` **209/209** 通过；`node scripts/ssr-check.mjs` 通过。
- **真机验证（macOS，隔离 `DSH_HOME=/tmp/dsh-alpha2-home`，0.4.0-alpha.2 Web，127.0.0.1:41831）**：Git 标签页沉浸模式下 `.dig-conversation-seat` 带 `data-immersive="1"` 且不再写 composer-overlay 属性；seat 高 824px（填满 scrollBody，底边 900 = 视口），`.viewArea` 计算样式为 `flex:1 1 0px; min-height:0; overflow:hidden`，`.dig-history-scroll` 独立滚动（clientH 757 / scrollH 980）。`diffPlacement=sidebar` 下点击变更 `src/ui/list.js` 打开 `.dig-preview-root`，点击「打开文件预览」后右侧栏出现官方文件预览「Git 预览 | list.js | /private/tmp/alpha2-demo-repo/src/ui/list.js | 代码 | javascript」及代码内容，无 POST 4xx；全程 0 pageerror（仅 2 条既有 `dsh-gitbash-shell/api/status` 404）。
- **发布**：https://github.com/KannaKuron/dsh-ide-git/releases/tag/v0.45.3

## v0.45.2 — 2026-12-24

**类型**:fix（提交图谱作者列与详情文件行布局；游离 HEAD 精确标签与标签签出）

- **提交图谱作者列保持单行**：`.dig-commit-author` 增加 `white-space: nowrap`，长作者名以省略号截断，悬停仍通过 `title` 显示全名，避免相邻行重叠。
- **提交详情文件列表固定行高**：`.dig-detail-side .dig-row-file` 增加 `flex: none`；文件较多时每行不再被压扁，列表在 `.dig-detail-files` 内滚动。
- **游离 HEAD 显示精确标签**：宿主 `summary` 在 detached HEAD 时经 `git describe --tags --exact-match <head>` 返回 `headTag`。面板顶栏分支胶囊与输入框经 `checkoutLabel()` 优先显示精确标签，无标签时显示 8 位短哈希；`composerFingerprintOf()` 将 `headTag` 纳入签名。工作树列表在「游离 HEAD」标题下的第三行短哈希后显示标签。旧宿主缺少 `headTag` 时，客户端用 `log` 查询该提交 `refs` 中的 `tag:` 补齐，查询失败保持原有显示。
- **分支树与工具栏签出标签**：标签条目的右键与工具栏「签出」不再因 `tag` 被禁用，也不再拿标签名调用 `checkout`。确认框显示标签名（没有标签名时显示短哈希），确认后按所选标签对象的哈希签出为游离 HEAD，避免误切同名分支。
- **测试**：`npm test` **207/207** 通过；`tests/api.test.mjs` 新增 lightweight tag / annotated tag / 标签后再提交无标签的 `summary.headTag` 用例。`node --check src/client.js` / `src/index.js`、`git diff --check 59e1535 HEAD` 与 `DSH_HOME=/Users/kanna/.dsh node scripts/ssr-check.mjs`（4/4）通过。
- **真机验证（macOS，隔离 `DSH_HOME=/tmp/dsh-ide-git-verify/home`，0.4.0-alpha.1 Web，127.0.0.1:64343，插件为当前合并后仓库的链接）**：`scripts/layout-probe.mjs` 11 档视口（1600→380px）通过，带真实仓库的分支树、提交历史与变更数据，全程 0 `pageerror`。另在临时仓库实测 `git checkout <annotated tag object oid>` 可以签出到标签指向的提交。
- **验证限制**：本轮只对 0.4.0-alpha.1 Web 隔离实例重跑 `layout-probe`，未复跑 0.2.2 / 0.3.0 旧代宿主与桌面 Electron；未在真机上逐项点击验证标签签出对话框，该交互依据合并后的自动化测试与代码审查，`git checkout` 标签对象哈希在临时仓库单独实测。

## v0.45.1 — 2026-12-24

**类型**:fix（Git 面板仓库选择器与输入框统一显示仓库名）

- **仓库选择器显示对齐**：Git 面板顶栏的当前仓库触发器、仓库选择器，以及未绑定仓库时的仓库列表，现在与输入框选择器共用同一套仓库显示映射。主标题优先采用 origin URL 对应的仓库名（无 origin 时回退目录名），目录名仅在两者不同的时候作为小字副行，同一仓库的多个 clone 仍可分辨。Panel 保留分支徽章等元数据；输入框仍只接收 path/name/sub 字段，不新增分支徽章。临时 linked worktree 也补了 origin 字段，能显示仓库名。
- **测试**：`npm test` **206/206** 通过；新增冒烟测试覆盖 origin 名优先、目录名副行、空/无 origin 回退、目录同名不重复、元数据保留、Panel 三处接入、Composer 字段集不回归及临时 worktree 的 origin。`node --check src/client.js`、`node --check tests/smoke.mjs`、`git diff --check` 与 `DSH_HOME=/Users/kanna/.dsh node scripts/ssr-check.mjs`（4/4）通过。
- **真机验证（macOS，隔离 `DSH_HOME=/tmp/idegit-display-home`，0.4.0-alpha.1 Web，127.0.0.1:41875）**：四个仓库的目录名 `Back` / `Web` / `Web-fis` / `Back2` 与 origin 仓库名 `WalkManagerServer` / `WalkManagerWeb` / `pw-lib` / `WalkManagerServer` 不同。Panel 触发器显示 `WalkManagerServer · test`；仓库选择器四行主标题均为 origin 名，副行分别为目录名，分支徽章 `test` / `main` / `dev` / `develop` 保留；输入框选择器保持 origin 名 + 目录副行且无分支徽章。搜索 `Back2` 只匹配对应仓库，点选 `WalkManagerWeb` 后面板切换为 `WalkManagerWeb · main`，全程 0 `pageerror`。
- **验证限制**：本轮只重跑 0.4.0-alpha.1 Web 隔离实例，未重跑旧代宿主与桌面 Electron；本次仅改客户端展示映射，没有新增宿主 API 依赖或改动仓库绑定/路径解析逻辑。

---

## v0.45.0 — 2026-12-24

**类型**:feat（工作区多目录自动联动、打开仓库支持相对路径；选择器外点/再次点击关闭修正）

- **默认环境目录自动联动**：客户端通过可选软注入的官方 `workspaces` 服务读取当前会话所属工作区的 `defaultEnvironmentId`，把对应环境内全部 `kind: 'dir'` 资源加入仓库发现；列表或环境变更时重新计算并重新扫描，缺少环境信息时回退 `WorkspaceView.path`，无服务时保持旧行为。Panel、Composer 与预热共用同一目录集合；首绘缓存以目录集合为签名，变更后旧缓存立即失效。
- **打开其他仓库支持相对路径**：选择器底部现可输入相对当前会话目录的路径或绝对路径。宿主 `openRepo({ path, cwd })` 以会话 cwd 解析相对路径后仍解析到 `git rev-parse --show-toplevel` 顶层；无 cwd 的相对路径返回 400 `cwd is required for a relative path`。`repos.extraPaths` 同样按 cwd 解析，上限由 20 提高到 64；21 门词典的输入提示同步为“相对或绝对路径”。
- **仓库 / 分支选择器点击修复**：选择器改为锚定在触发按钮下方，避免以点击坐标为左上角时菜单盖住仓库胶囊右半；`ContextMenu` 的 document 捕获 `pointerdown` 不再抢先把触发器点击当成外点。现在点击菜单外立即关闭，再次点击同一触发器关闭，点击另一个触发器直接切换，Escape 关闭保持不变。
- **测试**：`npm test` **205/205** 通过；新增默认环境目录选择/去重/回退、目录+手动路径合并、首绘缓存目录签名、相对/绝对与无 cwd 路径解析、选择器触发器放行与锚定断言。`node --check src/client.js` / `src/index.js`、`git diff --check` 与 `scripts/ssr-check.mjs` 通过。
- **真机验证（macOS，隔离 `DSH_HOME=/tmp/dsh-ide-git-home`，0.4.0-alpha.1 Web，127.0.0.1:41873）**：配置含 `main` 与 `second` 两个目录的默认环境后，仓库选择器不刷新即列出两个仓库；用 `../third` 成功打开并选中默认环境之外的仓库，用绝对路径 `/tmp/dsh-ide-git-work/fourth` 也成功打开并选中，按会话记忆同时保留 `third` / `fourth`。菜单锚定在触发器下方后，真实鼠标再次点击仓库胶囊可关闭，点击侧栏空白、标题、面板空白或其他标签也均立即关闭，0 `pageerror`。
- **验证限制**：本轮只对 0.4.0-alpha.1 Web 新跑隔离真机；旧代兼容性依据未改动的公开 API、软注入回退与自动化测试；桌面 Electron 与 `dsh-better-sidebar` 底座通道未在本轮单独真机验证。

---

## v0.44.1 — 2026-12-24

**类型**:fix（适配 DSH 0.4.0-alpha.1 Web 宿主；保留旧代兼容面；窄面板菜单修正）

- **兼容基线不变**：`engines.dsh`、peerDependency 与 `dsh.plugin.json` 的 `engines.dsh` 保持 `>=0.2.2-rc.1`。同一份源码继续覆盖 0.2.2、0.3.0 与 0.4.0-alpha.1；宿主差异走服务与能力探测，不按版本号分支。
- **alpha.1 宿主 API 复核**：`forge-worktree-split` 不影响本插件，Git worktree 操作只调用 git CLI，不依赖 `forgePanel` 的 worktree 方法或 `worktreePrefix`；工作区环境模型下原生面板消费的 `WorkspaceView.path` 仍是默认环境主目录，未调用被移除的 `Workspace.path` / `status()`；未使用 `/client/directories`、`newFilePreview` 或自定义客户端名册；客户端不直接调用 `ctx.on/once`，也没有点号 Cordis 服务键；宿主半的 LLM 调用参数仍与 alpha.1 一致。
- **LineDiff 继续保留**：对照 alpha.1 源码，官方 `FileDiff.tsx` / `FileDiff.module.css` 未变；`ui-primitives` 新增的 `DiffBlock` / `diffTotals` 是工具调用用的统一文本 diff 卡片（无行号、split、Shiki），不替代 `FileDiff`；`ui-deliverables` 客户端入口仍未导出 `FileDiff` / `hunkRows` / `splitRows` / `renderedHunks`。
- **窄面板菜单修正**：`src/client.js` 给 `.dig-menu` 增加 `max-width: 100%`，紧凑面板新增 `.dig-root-narrow .dig-menu { min-width: 0 }`；200px 宽面板中菜单从溢出 4px 修正为与面板等宽，菜单与确认框均落在面板内。
- **真机探针适配 alpha.1**：`conversation-probe` / `dock-probe` / `panes-probe` / `settings-card-probe` / `selection-probe` 的 onboarding 关闭逻辑兼容「继续 / 稍后配置 / 关闭」与 Escape；原生右侧栏 guide-entry 同时匹配 `dsh-ide-git:panel` 与 `dsh-ide-git`；conversation 探针识别新的 hero 文案与无对话 tab 的初始态；settings-card 探针从「插件」→「Git 工具窗口」→「设置」进入官方 `plugins.bundle.config` 页；selection 探针按当前非模态 `.dig-float-dialog` 提交详情、分段目录名与浮窗工作树 diff 断言。
- **文档**：`CHANGELOG.md` 记录本版本；中英文 README 的当前安装要求、兼容性与已知限制同步为 alpha.1 Web 真机验证、桌面端本版未单独验证；`AGENTS.md` 的兼容基线、alpha.1 API 复核与官方 diff 复查结论更新为当前事实。
- **测试**：`npm test` **204/204** 通过，`node --check src/client.js` / `src/index.js`、`scripts/ssr-check.mjs` 4/4 与 `git diff --check` 通过。
- **真机验证（macOS，隔离 `DSH_HOME=/tmp/ide-git-040a1`，alpha.1 CLI，127.0.0.1:49421）**：重新打包并安装最终 `dsh-ide-git-0.44.1.tgz`，profile 内版本为 `0.44.1`，安装后的 `src/client.js` SHA-256 与仓库一致。`conversation-probe` 15 项核心检查全通过（Git 标签、真实分支/历史/变更、沉浸态、`/remote` 代理 31 次请求，0 pageerror）；`dock-probe` native 全部通过；`panes-probe` 全部通过（多档 pane 高度上限、拖拽钳制、窄菜单/对话框、工作树 diff 浮窗，0 pageerror）；`layout-probe` 11 档 1600→380px 通过；`settings-card-probe` 全部通过（17 个动作条开关单次/双击/55ms 连续翻转，视觉、row Config、profile patch 与重载后一致，0 pageerror）；`selection-probe` ALL OK（变更/分支/提交多选、批量暂存、提交详情浮窗、rail 动作重定位、目录树与浮窗 diff，0 pageerror）。
- **验证限制**：本轮只对 0.4.0-alpha.1 Web 新跑真机；0.2.2 / 0.3.0 旧代未重新起实例回验，兼容性依据是未改动的公开 API 与运行时探测；桌面端未单独真机验证，壁纸与 `dsh-better-sidebar` 可选通道未在本轮回验。会话内 settings surface 的沉浸/放置开关仍不可达，按探针既有规则跳过；fenced `/remote` 阶段有预期 403 console error，但 0 pageerror。共享隔离 profile 时 settings-card 探针会改变动作条配置、selection 探针会暂存演示仓库文件，复跑 panes/selection 前需重建演示仓库并保持默认动作条配置。

## v0.44.0 — 2026-12-23

**类型**:feat（提交详情改为可拖动、无遮罩的非模态窗口；底坞只保留本次打开过的标签；适配透明壁纸）

- **无遮罩、不锁下层的中央窗口**：`FloatWindow` 不再用带遮罩和焦点陷阱的模态对话框，改为通过 `ReactDOM.createPortal` 挂载到 `document.body` 的 `.dig-float-layer`（`pointer-events: none`）与 `.dig-float-dialog`（`pointer-events: auto`、`role="dialog"`、`aria-modal="false"`）。窗口外没有遮罩，点击空白不关闭，底层的编辑框与按钮保持可操作；标题栏拖动、保留可见区域的限幅和重开居中不变。提交详情与工作区 diff 共用这一外壳。
- **关闭快捷键**：`Esc` 在 `document` 捕获阶段关闭窗口，存在真正的上层模态框时先让该模态框处理。`Ctrl+W`（macOS `Cmd+W`）打开期间由宿主 `shortcuts.registerFixed` 预留，`observeFixedInput` 收到匹配的 `keydown` 后消费并关闭；遇到上层模态框、终端区域、输入法组合或已处理的按键不拦截。注册只在窗口挂载期间存在，卸载时释放并恢复宿主的 `page.close`；宿主没有该服务时退到 DOM 监听。事件注册的依赖为空，回调通过 ref 取最新值。
- **底部文件坞改为已打开标签**：底部只按首次打开顺序列出本次提交中已经访问过的文件，点击切换当前文件并更新高亮，重复打开不新增；一个都没有时只显示引导文案，没有可点击的空标签。左侧列表始终列出该提交的全部变更文件；关闭详情、切换提交或切换仓库会清空已打开记录，重新打开从空坞开始。
- **透明与磨砂壁纸**：窗口底色读取宿主的 `--dsw-alias-bg-layer-2`，底坞读取 `--dsw-alias-bg-layer-1`；存在 `--dsh-any-blur-card-panels` 且不为零时才叠加对应模糊，无值不额外模糊。窗口不再使用会被 `dsh-any-background` 恢复为不透明的 `aria-modal="true"` / 模态属性，因此壁纸的逐表面透明度可以透进窗口和底坞。
- **文档与截图**：中英文 README 同步更新无遮罩交互、关闭方式、已打开标签坞、壁纸兼容与验证范围；AGENTS 记录非模态层、快捷键让键与生命周期、已访问标签和壁纸 token 契约。重拍 `docs/screenshots/5-commit-detail.png`：同一提交的 6 个变更文件仍在左侧，底坞只保留 `note.txt`、`preview.png`、`raw.bin`、`sample.pdf` 四个已打开标签，当前显示 `preview.png` 的真实 blob 预览；截图脚本注释同步为窗口层。
- **测试**：`npm test` **204/204** 通过。新增冒烟覆盖：portal 非模态层与 Esc、指针穿透与壁纸 token、主修饰键 + W 经官方固定快捷键服务消费并在卸载时恢复 `page.close`、已打开标签按访问顺序累积/去重/清空。`node --check` 与 `git diff --check` 通过。
- **真机验证（macOS arm64，隔离 profile）**：发布版 CLI **0.3.0-rc.4 Web** 通过 **28/28**、**0.2.2-rc.5 Web** 通过 **28/28**，各用独立 `DSH_HOME`、同一份插件包与演示仓库；桌面端 **0.3.0-rc.4 Electron + dsh-any-background 0.5.5** 通过 **32/32**。两代 Web 均通过：中央浮窗无遮罩、层不拦截指针，窗口外能继续点击和输入；拖动与限幅正常；`Esc`、`Ctrl/Cmd+W`、关闭按钮均可关闭，重开回中央；底坞初始为空，打开 `note.txt`、`preview.png`、`raw.bin`、`sample.pdf` 后只累积这四个标签，底坞切回图片不新增标签，左侧 6 个文件始终完整，文本、图片、PDF、音频与二进制提示预览正常。**0.3.0-rc.4 桌面 Electron** 单独以打包客户端 + `dsh-any-background` 0.5.5 真机验证，透明窗口与底坞、可读文字/控件、模糊开关与底层输入均正常。各环境全程 0 `pageerror`。
- **验证限制**：壁纸透明度与磨砂只实测了 `dsh-any-background` 0.5.5，其他壁纸插件未单独验证。宿主缺少固定快捷键服务时的 DOM 回退只有自动化测试覆盖；rc.4 桌面实例实测了真实 `Cmd+W` 与底层输入，rc.5 只做了 Web 端验证。

## v0.43.0 — 2026-12-22

**类型**:feat（提交详情改为可拖动的中央浮窗，提交内文件可预览文本差异与非文本内容）

- **提交详情浮窗**：双击提交行，或在提交右键菜单选「查看变更文件」，会打开官方 `UIPrimitives.Modal`（`headless`）承载的中央浮窗；拖动标题栏可以移动（保留可抓取的窗口部分，标题栏下的按钮仍是普通点击），右上角或 `Esc` 可关闭。点击遮罩不关闭，遮罩把焦点移到 `body` 后 `Esc` 仍有效（`document` 捕获阶段监听）。再打开一个提交时回到居中；历史列表一直挂载，筛选、排序和滚动位置不丢。
- **文件切换与底部文件坞**：窗口左侧列出所有变更文件，底部是一条可横向滚动的文件坞（含「全部变更」）；两处都可切换当前文件，并保持选中高亮。右侧对应当前提交的该文件预览。
- **提交内文件预览**：文本仍用带行号的 `LineDiff`（支持分栏、换行与高亮）；图片（png/jpg/jpeg/gif/webp/bmp/ico/avif/svg）、PDF、音频（mp3/wav/ogg/m4a/flac/aac）与视频（mp4/webm/ogv/mov）使用原生 `img` / `iframe` / `audio` / `video` 控件，`src` 是提交 blob 生成的一次性同源 URL。宿主新增只读 `commitFile({hash, path})`：`requireRef` + `requireRelativePath` 校验后以 `git cat-file blob <hash>:<path>` 读取，单文件上限 4 MiB；不读工作区、不接受仓外路径。缺失、过大或未知二进制会给出具体提示（二进制显示大小）。
- **移除旧的内嵌提交差异**：不再渲染右侧详情抽屉和「历史 / 差异」双页签；变更区下方只保留提交历史。工作区的 diff 仍由「差异打开位置」控制（`inline` 用同一浮窗组件显示 `DiffBody`，`sidebar` / `dock` 可走外部落点）；提交详情内的预览不受该设置影响。
- **修复切换文件时的 PDF 竞态**：选中文件变化后的首帧会短暂保留上一文件的已就绪内容；现在 `content` 绑定 `path`，只信任与当前文件相同的载荷，并给异步请求编号；不匹配时不创建 blob URL。修复了从 PNG/WAV 等二进制切到 PDF 时旧内容配新路径生成 PDF blob、Chromium PDF 查看器接管顶层页面的问题。
- **测试**：`npm test` **201/201** 通过；新增 `commitFile` 的字节还原、4 MiB 截断、缺失 blob 与越界路径用例，以及浮窗挂载、遮罩不关闭、全局 `Esc`、拖动、文件坞切换、MIME 选择与路径绑定/竞态守卫的冒烟断言；`node --check`、`git diff --check` 通过。
- **真机验证（macOS Web 隔离实例）**：发布版 CLI **0.3.0-rc.4** 与 **0.2.2-rc.5** 两代，各自独立 `DSH_HOME` 与临时演示仓库（9 个变更文件），同一份插件包。两代均通过：双击提交后浮窗在 1480×1000 视口居中（1120×760）；标题栏拖动 (+120,+80) 后窗口精确移动；点遮罩不关闭；遮罩点过后按 `Esc` 关闭；重新打开回居中；底坞与左列表均可切到 `assets/preview.png`（`<img>` 640×360）、`manual.pdf`（`iframe` 原生 PDF 页）、`README.md` / `src/app.js`（行号 diff）、`beep.wav`（音频 `duration=0.5`、`readyState=4`，rc.4 实际播放到结束）与 `data.bin`（未知二进制提示 + 大小）。`pdf_only` / `png→pdf` / `readme→pdf` / `png→等待→pdf` / `pdf→png` / `wav→pdf` 六个场景在两代均未再发生顶层导航，全程 0 `pageerror`。
- **验证限制**：本轮桌面 Electron 未单独真机验证。

## v0.42.1 — 2026-12-18

**类型**:fix(issue [#47](https://github.com/KannaKuron/dsh-ide-git/issues/47): 会话的 Git 面板自动跟随链接工作树)

- **会话 cwd 的实时来源**:`sessionCwdOf` 先读 `sessions.list` 快照中 `projectionsBySession[sessionId].values.workingDirectory`,再读 `byId[sessionId].projectionValues.workingDirectory`,最后回退 `entry.cwd`;新增 `useSessionCwd` 订阅 `sessions.list`,接入 `Panel`、输入栏 `Composer`、原生 `NativePanel` 和预热读取。宿主通过 workingDirectory 投影发布 worktree 切换时,分支树 / HEAD / 变更 / 提交无须手动选仓或刷新即切到该工作树。
- **统一的仓库选择**:`repoPickOf` 对面板、预热与 Composer 使用同一顺序:当前 cwd 下有效的已记住选择 → `kind === 'workspace'` 的仓库根(链接工作树的顶层)→ 当前 cwd 的画板根 → 首个发现项。手动选择记录所属 cwd,同一 cwd 内仍优先;cwd 变化后旧手选失效并重新跟随会话,旧版字符串记录也按无效处理。
- **旧 cwd 响应清场**:`repoRoot` 绑定 cwd 并在变化时清空错误与在途数据;`activeBaseRef` 守卫 summary / branches / commits / diff 等异步回包,晚到的旧 cwd 响应不会再画到新工作树上。
- **验证**:`npm test` **197/197**(新增 4 条 #47 冒烟断言:pick 顺序、带 cwd 的手动记忆、cwd 投影回退、cwd 切换的订阅与竞态守卫),`scripts/ssr-check.mjs` 4/4 通过。用发布版 CLI 0.2.2-rc.5 / 0.3.0-rc.1 的两套隔离宿主,经官方 Forge 创建链接 worktree(会话的 `cwd` 仍停原仓库,workingDirectory 投影指向 worktree)验证:面板显示该 worktree 独有的分支、提交、变更;`layout-probe` 11 档视口与 `conversation-probe` 两代全通过、**0 pageerror**。通过 `forgePanel/continueInProject` 把会话切回主仓后,不刷新页面即回到主仓分支与提交,证明实时跟随有效。
- **验证限制**:上述为 macOS Web 两代隔离宿主验证;Electron 桌面未单独真机验证。手动选仓优先级由冒烟断言覆盖,未另做交互式真机验证。
- **链接**:issue [#47](https://github.com/KannaKuron/dsh-ide-git/issues/47)。

## v0.42.0 — 2026-12-13

**类型**:chore(适配 dsh 0.2.2-rc.5 与 0.3.0-rc.1 双宿主;源码无功能改动)

- **双宿主兼容下限**:`engines.dsh`、`@deepseek-ai/dsh` peerDependency 与 `dsh.plugin.json` 的 `engines.dsh` 统一回落为 `>=0.2.2-rc.1`,同一份构建同时放行 0.2.2 线(0.2.2-rc.5)与 0.3.0 线(0.3.0-rc.1);`engines.node` 保持 `>=24.9.0`。
- **rc.1 契约复核**:`sidebarRight` 的 `openTab` / `openResource`、`dsh-resource://` 文件地址语法、`modelDirectories` 的 `directoryFor / store.getSnapshot / store.subscribe / load / select`、`conversation.view` 与 `plugins.bundle.config` 座位在两代一致;本插件不构造 `Session`、不消费 `ctx.emit`,因此 `src/client.js` 与 `src/host/` **零改动**,不需要版本探测分支。`dsh.client.inject` 保持 6 行;rc.1 与 rc.5 对未知 inject / external 名都静默跳过,`slots.inject` 的等待语义不受影响。
- **探针适配 rc.1**:`scripts/layout-probe.mjs` 新增 `dismissOnboarding()`(rc.1 的「开始使用」没有关闭按钮,用 Escape 关闭)与「先选择工作区」分支,`dataChrome()` 现在断言真实数据的 branches / commits / changes;`scripts/conversation-probe.mjs` 新增 `dismissGate()` 与 `closeRailEditor()`,避免新手引导与面板内动作条编辑器遮挡后续点击。
- **验证**:`npm test` **193/193**;两套隔离 `DSH_HOME` + 发布版 CLI(dsh 0.2.2-rc.5 端口 49405 / dsh 0.3.0-rc.1 端口 49404),同一份 tarball 装进各自 web profile。fixture-repo 真数据:11 个分支、16 个提交、7 项变更;1600→380px 共 11 档布局全部通过(stack → 380px compact,rail 恒横排,无溢出);主对话区 Git 标签页 13 项核心检查全部通过(含 `/remote` 回退 remoteHits=31、沉浸态 seatHeight 924、提交详情 columns),两代均 **0 pageerror**。rc.1 插件详情页设置卡渲染出 4 个折叠节(动作条 / 面板放置 / 历史列表 / AI 提交信息),0 错误。
- **验证限制**:本机桌面 App 为 0.2.2-rc.5,0.3.0-rc.1 桌面宿主未单独真机验证;未登录官方 provider,模型选择器 Off 档隐藏仍只有源码级覆盖;会话内 settings surface 的沉浸 / 放置开关在探针里不可达,按诚实跳过处理,插件详情页设置卡已另行验证。
- **发布**:v0.42.0 由 `alpha适配` 合并回 `main` 后随 GitHub Release 发布到 npm。

## v0.41.0 — 2026-12-07

**类型**:feat + breaking(适配 dsh 0.2.3-alpha.4:推理档隐藏规则与单代门槛;仅提交到 `alpha适配` 分支)

- **自绘模型选择器跟随官方隐藏 Off**:官方 `ui-model-selection` 在 alpha.4 引入 `OFF_HIDDEN_PROVIDERS = {'deepseek-account', 'deepseek-official'}`,当前路由属于这两个 provider 时不再列出 `off` 推理档,除非该模型的 provider 默认档本身就是 `off`。面板的 `ModelRoutePicker` 现在用同一判据过滤 `reasoning.efforts`,其余 provider 仍显示完整档位;触发按钮上的已选档位名称与 `directory.select` 的写入路径不变。
- **兼容下限抬到 dsh 0.2.3-alpha.4**:`engines.dsh`、`@deepseek-ai/dsh` peerDependency 与 `dsh.plugin.json` 的 `engines.dsh` 同步改为 `>=0.2.3-alpha.4`,不保留更老宿主分支;下限抬升走 0.x minor,按 breaking 处理。
- **alpha.4 契约复核**:`modelDirectories` 的 `directoryFor / store.getSnapshot / subscribe / load / select` 形态未变;`session-controller` 的 `sessions.list` 与 `session.requestHeader()` 仍存在;本插件不构造 `Session`、不使用 `ctx.emit`、不使用被移除的 `session.modelCatalog` / `openWorkspacePath` 等接口。`ui-conversation` 的 `conversation.view`、`plugins.bundle.config`、`conversation.input.left` 座位契约未变。
- **文档**:中英文 README 的安装要求与兼容性段、`AGENTS.md` 的单代基线全部改到 `>=0.2.3-alpha.4`。
- **测试**:冒烟新增 `OFF_HIDDEN_PROVIDERS` / `hidesOff` / off 过滤与 `offeredEfforts` 接线四条断言;版本门槛断言同步 alpha.4。`npm test` **193/193**,`node --check` 与 `git diff --check` 通过;SSR 自检 4/4。
- **真机验证(web,alpha.4)**:用发布版 dsh 0.2.3-alpha.4 CLI 与独立 `DSH_HOME` 起 127.0.0.1:3098 实例;插件页显示 `Git 工具窗口 v0.41.0` 且 README 门槛为 alpha.4;原生右侧栏 Guide 的 `Git` 胶囊可打开面板,`.dig-root` 渲染真实仓库 `squash-fixture`(分支树 / 历史 / 变更 0)且全流程 0 pageerror。隔离实例未登录 DeepSeek 官方 provider,因此 Off 档位的实际隐藏只做了源码级测试,未做真机下拉验证。桌面端沿用同一渲染器,本版未单独真机验证。

## v0.40.0 — 2026-11-29

**类型**:chore + breaking(适配 dsh 0.2.3-alpha.3;仅提交到 `alpha适配` 分支)

- **兼容下限抬到 dsh 0.2.3-alpha.3**:`engines.dsh`、`@deepseek-ai/dsh` peerDependency 与 `dsh.plugin.json` 的 `engines.dsh` 同步改为 `>=0.2.3-alpha.3`,不保留更老宿主分支。下限抬升走 0.x minor,按 breaking 处理。
- **ui-primitives 改为动态客户端包(alpha.3)**:alpha.3 的 `packages/client/web/src/seed.ts` 只剩八个平台单例,`ui-primitives` 变成 `immediately: true` 的动态包。`dsh.client.inject` 补声明 `@deepseek-ai/dsh-client-ui-primitives`,保证本包 factory 物化前该行已到达;标准 web-app roster 已含此行,自定义 roster 需要在 `ui-renderer` 前加行。`src/client.js` 的 require 仍是 guarded,缺包时图标 / 差异块继续降级。
- **沉浸态宽度手柄改用后代选择器**:alpha.3 的 `conversation.hero.frame` 槽可能把滚动区包进 `[data-slot-children]`,原来的 `[data-conversation-scroll] ~ [data-width-handle]` 会失效,全出血 Git 面板上仍会露出并拖动宽度手柄。改为从 `[data-conversation-content]` 向下匹配 `[data-width-handle]`,不依赖兄弟关系。
- **conversation view 明确不声明 `accepts`**:alpha.3 的 focus 只有 `tool-call` / `request`,`openView` 只打开声明了对应 kind 的 view。Git 面板不渲染时间线,声明 focus 会把用户拽到一个看不到所点内容的 Git 标签,因此保持不声明并在注册处写明理由。
- **文档**:中英文 README 的安装要求与兼容性段、`AGENTS.md` 的单代基线全部改到 `>=0.2.3-alpha.3`;`docs/research/host-api-notes.md` 的 seed / inject 结论按 alpha.3 改写(ui-primitives 必须 inject)。
- **验证**:`npm test` **180/180**;SSR 自检 4/4;`node --check` 与 `git diff --check` 通过。隔离实例(dsh 0.2.3-alpha.3,端口 3101,web profile)真机:插件页显示 Git 工具窗口 v0.40.0;设置卡 4 个 fold(动作条 / 面板放置 / 历史列表 / AI 提交信息)全部展开;会话标签环在「对话 / 轨迹」旁出现 Git 标签,面板加载真实 `squash-fixture` 仓库(HEAD / 本地 / 远程 / 标签树、提交列表、变更 0 与提交框正常);composer 的仓库 / 分支胶囊显示 `squash-fixture` / `main`;Git 视图沉浸态下 `.dig-conversation-seat[data-immersive="1"]` 存在,两个 `[data-width-handle]` 的 computed `display` 均为 `none`;全程 0 pageerror(仅 3 条 macOS 非 win32 的 Git Bash status 404,属预期)。
- **范围**:只提交到 `alpha适配` 分支;本轮不合并 `main`、不发 npm。

## v0.39.0 — 2026-11-28

**类型**:chore + breaking(适配 dsh 0.2.3-alpha.2;仅提交到 `alpha适配` 分支)

- **兼容下限抬到 dsh 0.2.3-alpha.1**:`engines.dsh`、`@deepseek-ai/dsh` peerDependency 与 `dsh.plugin.json` 的 `engines.dsh` 同步改为 `>=0.2.3-alpha.1`,不保留更老宿主分支。下限抬升走 0.x minor,按 breaking 处理。
- **alpha.2 契约复核**:宿主侧仍只使用 `webServer.register({ kind: 'prefix' })` 与可选 `llm` / `sessions`;客户端侧使用的 `conversation.view`、`conversation.input.left`、`plugins.bundle.config`、`sessions.list` 与 `configForms` 在 alpha.2 中契约未变,本轮无功能代码改动。
- **文档**:中英文 README 的安装要求与兼容性段、`AGENTS.md` 的单代基线全部改到 `>=0.2.3-alpha.1`。
- **验证**:`npm test` **178/178**;SSR 自检 4/4;`node --check` 与 `git diff --check` 通过。隔离实例(dsh 0.2.3-alpha.2,端口 3098,web profile)真机:插件页显示 v0.39.0,设置卡 `status=ready`,动作条 / 面板放置 / 历史列表 / AI 提交信息 4 个 fold 全部展开,差异位置与日期格式下拉可读;会话顶部 Git 标签打开真实 `squash-fixture` 仓库,HEAD / 本地 / 远程 / 标签树、提交列表、变更 0 与提交框正常;「全部仓库」概览显示「1 个仓库 · 0 处改动」;composer 的仓库 / 分支胶囊显示 `squash-fixture` / `main`,菜单分别列出仓库与 `main` / `alpha` / `gamma`;全程 0 pageerror(仅 3 条 macOS 非 win32 的 Git Bash status 404,属预期)。
- **范围**:只提交到 `alpha适配` 分支;本轮不合并 `main`、不发 npm。

## v0.38.5 — 2026-12-07

**类型**:fix([issue #45](https://github.com/KannaKuron/dsh-ide-git/issues/45):变更列表隐藏 macOS 的未跟踪 `.DS_Store`)

- **只过滤未跟踪的 Finder 元数据**:`src/host/git.js` 的 `classify` 在 `??` 分支比较 `path.basename(entry.path) === '.DS_Store'` 后跳过;根目录与子目录的未跟踪 `.DS_Store` 都不再出现在「未跟踪」中,`changes` / `summary` 两个入口同时生效。
- **已跟踪文件不误伤**:只跳过 `??`。已跟踪的 `.DS_Store` 修改仍按普通 `modified` 行显示,`notes.DS_Store` 这类名字相近的文件也保留。
- **不扩大到其它系统文件**:本次只处理 `.DS_Store`;`._*` / `Thumbs.db` / `desktop.ini` 未纳入,避免替用户隐藏可能存在的项目文件。
- **测试**:新增真实仓库用例,覆盖根/子目录未跟踪 `.DS_Store`、名称相近的 `notes.DS_Store`、跟踪后修改仍显示,以及 `summary` 与 `changes` 结果一致;`npm test` **191/191**,SSR 4/4,`node --check` 与 `git diff --check` 通过。

**链接**:[issue #45](https://github.com/KannaKuron/dsh-ide-git/issues/45)

## v0.38.4 — 2026-12-03

**类型**:fix(issue [#43](https://github.com/KannaKuron/dsh-ide-git/issues/43) / [#44](https://github.com/KannaKuron/dsh-ide-git/issues/44))

- **提交详情改为抽屉(issue #43)**:单击提交行仍只选中；双击或右键「查看变更文件」在历史列表右侧打开面板内详情抽屉。`HistoryList` 不再被详情视图替换，过滤、排序与滚动位置在打开/关闭抽屉后保持不变；返回按钮与 Escape 都走 `closeDetail`，同时取消在途的 diff 请求。抽屉不引入视口固定定位，遵循面板内浮层不变量。
- **右键入口(issue #43)**:提交右键原本叫「提交详情」的入口改名为「查看变更文件」，新增 `action.viewFiles` 文案；21 门词典同步。
- **最近可撤回图标(issue #44)**:顶栏「最近可撤回的操作」改用时钟图标 `recent`，与左侧动作条的「刷新」圆环区分；`undo` 箭头保持不变。
- **文档**:README 中英文补充单击/双击与右键入口，说明抽屉保留过滤、排序和滚动位置。
- **回归测试**:新增抽屉覆盖层、Escape 关闭、右键标签与顶栏时钟断言。`npm test` **190/190**；`node --check` 与 `git diff --check` 通过；SSR 自检 4/4。
- **真机验证**:隔离实例(dsh 0.2.2-rc.5 + dsh-better-sidebar 0.33.0，端口 3099)在右侧栏打开 Git 面板；范围切到「全部分支」、列表滚到 240px 后右键提交行，菜单首项为「查看变更文件」，点击后抽屉显示提交与 `theme.js` 文件，列表仍在 DOM 且滚动位置/过滤标签保持；Escape 关闭后状态不变。顶栏时钟路径与刷新路径已不同形；全程 0 pageerror。
- **链接**:[issue #43](https://github.com/KannaKuron/dsh-ide-git/issues/43)、[issue #44](https://github.com/KannaKuron/dsh-ide-git/issues/44)

## v0.38.3 — 2026-12-02

**类型**:fix(合并 [PR #42](https://github.com/KannaKuron/dsh-ide-git/pull/42) by @BearBin1215，并补两处后续修复)

- **变更列表性能**:拆分列表结构计算与行渲染，只为可视区及预渲染范围创建 React 元素；缓存排序、目录树与行偏移；框选改用行偏移索引按范围定位，选区未变化时复用原状态；补全行组件的缓存比较条件，让原先失效的 `memo` 恢复作用。
- **样式修复**:选择仓库/选择分支的下拉搜索框外边框不再被裁切；分支列表去掉宽度叠加内边距造成的横向溢出与多余滚动条。
- **交互修复**:提交历史面板拖动到最低高度后不再继续缓慢移动(每次刷新 1px)；与分支列表同源，都是 `box-sizing` 问题。
- **键盘选择归属(后续修复)**:分支树的 `Ctrl+A` / `Escape` 原先只改本地高亮、不上报选择归属；配合 PR 的 `clearPicksExcept` 提前返回，会出现「树高亮 + 变更行选中」并存。现在两种键盘手势都标记为用户操作并上报，下一个列表的点击会正确清空对方；拖拽多帧仍不会反复清场。
- **行级缓存(后续修复)**:`ChangesPanel` 把父层每次渲染新建的 `onDiff/onStage/onUnstage/onDiscard/onChangeMenu` 包成身份稳定的 `useCallback`，内部从 `latestPropsRef` 读最新闭包；`ChangeRow` 的 `memo` 不再被回调身份变化抵消，同时不会调用到旧状态。
- **回归测试**:新增「分支树键盘选择上报归属」用例；稳定回调用例改为断言跨渲染身份不变、且调用时命中最新父回调。`npm test` **187/187**；`node --check` 与 `git diff --check` 通过；SSR 自检 4/4。
- **真机验证**:隔离实例(dsh 0.2.2-rc.5 + dsh-better-sidebar 0.33.0，端口 3099)实测 `layout-probe` 1600→380 共 11 档 `bleed = 0`；点变更行 → 聚焦分支树 `Ctrl+A`(树选中 11 行、变更选中归零)→ 再点另一变更行(树归零、变更选中 1)，全程 0 pageerror。
- **链接**:[PR #42](https://github.com/KannaKuron/dsh-ide-git/pull/42)

## v0.38.2 — 2026-11-30

**类型**:fix([PR #41](https://github.com/KannaKuron/dsh-ide-git/pull/41) by @BearBin1215:全部仓库按钮被固定宽度挤压)

- **根因**:顶栏的「全部仓库 / 当前仓库」切换按钮同时带 `dig-icon-btn`、`dig-icon-btn-small`、`dig-viewmode` 三个类。`.dig-icon-btn-small` 把宽度固定为 20px,而 `.dig-viewmode` 是单类选择器,同权重下被后写的 20px 覆盖;文本被压进 20px,图标与文字重叠。
- **修法**:宽度声明改为 `.dig-icon-btn.dig-viewmode{...}`(两个 class),只提高选择器特异性;布局、颜色、交互与其他按钮均未变。
- **回归测试**:既有 smoke 断言新增一行,锁定该组合选择器,防止后续又退回单类 `.dig-viewmode` 而被 `.dig-icon-btn-small` 覆盖。
- **验证**:`npm test` **178/178**;`node --check` 与 `git diff --check` 通过;SSR 自检 4/4。纯 CSS 修复,未另起浏览器实例做像素级复验。
- **链接**:[PR #41](https://github.com/KannaKuron/dsh-ide-git/pull/41)、[issue #37](https://github.com/KannaKuron/dsh-ide-git/issues/37)
- **并入**:本条目来自 `main` 分支的 v0.38.2 发布线,已随本轮合并进入 `alpha适配`;alpha 分支版本仍为 v0.40.0。

## v0.38.1 — 2026-11-27

**类型**:chore(全部仓库概览读取优化,PR #40 by @BearBin1215)

- 全部仓库概览改用只读 `changes` 接口,每张卡从 9 个 git 子进程降到 1 次 `status`,省去卡片未使用的分支、上游、HEAD、stash、worktree 与进行中操作查询。PR 实测单卡 111ms→36ms,9 卡 668ms→190ms,总子进程 81→9。
- `changes` 是独立只读方法,不在写队列里;显式传入 `repoRoot` 时不再执行 `rev-parse`,直接校验并使用调用方给的绝对路径。单仓视图的 `summary` / `stats` 行为完全不变,概览卡片只读 `summary.changes`,不会额外补一次 `stats`。
- 补充变更分类、路径校验、错误响应和 Git 调用次数测试,以及概览卡片的交互回归探针(`scripts/overview-probe.mjs`);覆盖一次 `status`、与 `summary(stats:false)` 等价、混合/重命名/二进制/冲突/特殊路径、513 个未跟踪文件、detached HEAD、unborn、显式 root 优先级、信任围栏与超时。
- **测试修复(合并时发现)**:macOS 的 `/var` → `/private/var` 符号链接会让新用例的 `repoRoot` 字面断言失败;测试改用 `realpathSync` 比较两侧规范化路径,同时保留「显式 root 保留调用方拼写」的产品语义。
- **验证**:`npm test` **178/178**;SSR 自检 4/4;`node --check` 与 `git diff --check` 通过。隔离实例(dsh 0.2.2-rc.5,端口 3099)实测两个真实仓库共 5 处改动:概览显示「2 个仓库 · 5 处改动」,alpha / beta 两张卡的暂存、更改、未跟踪分组与计数正确;两卡各自只发一条 `changes` 请求;380px 窄栏单列、无横向溢出;layout-probe 1600→380 共 11 档 `bleed = 0`,overview-probe 14 项 PASS,全程 0 pageerror。
- **链接**:[PR #40](https://github.com/KannaKuron/dsh-ide-git/pull/40)

## v0.38.0 — 2026-11-27

**类型**:feat(issue #39 的分支操作文案;方案与补丁 by @EdsionGuan)

- **分支菜单直接写出两端分支名(issue #39)**:在 master 上右键 test 时,菜单原先只写「将当前分支变基到此」「合并到当前分支」,读者得自己判断哪个分支会动。现在分别显示「将当前 master 变基到 test」「合并 test 到当前 master 分支」;当前分支未知(游离 HEAD 或分支快照过期)时回退旧文案,不会留下没填的占位符。方向不变:test 是来源 / 基准,master 被移动 / 接收。
- **合并对话框的按钮也写两端**:合并按钮显示「合并 test 到当前 master 分支」,标题仍是短标题「合并 test」,正文说明当前分支;游离 HEAD 时按钮回退「合并到当前分支」,不硬写一个可能不存在的分支名。
- **变基有开始提示**:从分支右键菜单或动作条的分支选择器发起变基时,弹出「正在把当前 master 分支变基到 test…」的提示条;操作失败时宿主原本的错误提示照常出现,不会被这条开始提示吞掉。
- **文案**:新增 3 个键(`action.mergeBranchInto` / `action.rebaseBranchOnto` / `toast.rebaseStarted`),ZH / EN 与 19 个 `LOCALES` 共 21 门同步;中英文 README 的分支右键说明同步改成双端命名。
- **验证**:`npm test` **167/167**(新增 issue #39 的菜单双端命名、合并弹窗短标题与游离 HEAD 回退、rebase 提示断言);SSR 自检 4/4;`node --check` 与 `git diff --check` 通过。隔离实例(dsh 0.2.2-rc.5 + dsh-better-sidebar 0.33.0,端口 3099)实测:1600px 菜单显示「将当前 master 变基到 test」「合并 test 到当前 master 分支」;380px 窄栏菜单在 371px 内换行、不横向溢出;合并弹窗标题与按钮分工正确;点变基后出现「正在把当前 master 分支变基到 test…」;layout-probe 1600 → 380 共 11 档 `bleed = 0`,全程 0 pageerror。
- **链接**:[issue #39](https://github.com/KannaKuron/dsh-ide-git/issues/39)

## v0.37.1 — 2026-11-27

**类型**:chore(宿主性能优化,PR #38 by @BearBin1215)

- **分支的领先/落后状态改为一次获取**:`branches()` 不再为每个配置了上游的本地分支分别执行 `git rev-list`,改为复用已有的 `for-each-ref`。在 40 个配置了上游的本地分支上实测,这次请求从 4.2–4.5 s 降到 0.45–0.52 s；`summary()` 不受影响,其它返回字段与顺序不变。
- **回归测试**:新增用例覆盖未分叉、仅领先、仅落后、分叉与上游消失(`[gone]`),并断言本次请求只调用一次 `for-each-ref`,不再调用 `rev-list`。
- **验证**:合并后 `npm test` **166/166**;SSR 自检 4/4;`node --check` 与 `git diff --check` 通过;隔离实例(dsh 0.2.2-rc.5,端口 3099)实测五个分支状态:`feature/ahead` 显示 ↑1、`feature/behind` 显示 ↓1、`feature/diverged` 同时显示 ↑1 与 ↓1、`feature/gone` 与 `feature/sync` 无角标,远程分支行无角标,全程 0 pageerror。

## v0.37.0 — 2026-11-27

**类型**:feat(issue #37 的「全部仓库」总览)

- **顶栏多一个视图开关(issue #37)**:面板顶栏最左边新增一个按钮,在**当前仓库 / 全部仓库**之间切换,模式存在 `localStorage` 的 `dsh-ide-git.view.v1`(每浏览器一份,跨会话记得)。**默认仍是当前仓库**,单仓用户的界面与行为一点没变;切回单仓时会重读当前绑定的仓库(概览期间单仓那几块不刷新)。全部模式下左右两条动作条隐藏,顶栏显示「{N} 个仓库 · {M} 处改动」;打开某张卡即离开概览并绑定到那个仓(记住的模式被这次选择覆盖)。
- **一仓一卡,卡级状态各管各的**:每张卡直接复用面板自己的 `ChangesPanel`(`hideHeader`),变更分组 / 折叠目录 / 选中集合 / 右键锚点 / 卡内 diff / 确认框都是卡片自己的 `useState`,互不串味;提交框照旧带 AI 写提交信息、修补上次提交、提交、提交并推送(推送沿用面板同一条 `confirm: true` 契约)。每张卡的请求都带自己的 `{ cwd: repo.path, repoRoot: repo.path }`,所以**不依赖也不改变会话绑定的仓库**——没有绑定仓库的多仓工作区照样能用。
- **读取有并发上限,写后只刷本卡**:summary 并发最多 2 条(`ALL_SUMMARY_CONCURRENCY`),同路径在途/排队去重,整表刷新用 generation 计数丢弃旧应答;卡片里的写操作成功后只重新入队该仓自己,不动别家。干净仓(改动数 0)折叠成一行「没有未提交的变更 + 打开仓库」;**读取失败**的卡在卡内给出原因与「重试」按钮,不会伪装成空仓。
- **卡内丢弃保留撤回入口(不变量 15)**:概览里的丢弃仍是覆盖工作区的破坏性操作,确认后宿主给的 undo 句柄走**面板级 ToastStack** 弹提示条;点「撤回」时用**该卡自己的 base**(不是面板当前绑定的仓库)执行 `undoApply`,成功后收起这条提示并刷新本卡。宿主返回 `undoBlocked` 时照实提示「未保留撤回」。
- **布局与窄栏**:卡片网格是 `repeat(auto-fill, minmax(340px, 1fr))`,窄栏(< 400px)退成单列,视图按钮在该宽度只剩图标(文案藏起,标题仍可读);卡片自身 `position: relative`,不引入固定定位,浮层继续挂 `.dig-root`。layout-probe 1600 → 380 共 11 档全部 `bleed = 0`、无 pageerror。
- **文案**:新增 5 个键(`all.show` / `all.back` / `all.summary` / `all.retry` / `all.open`),ZH / EN 与 19 个 `LOCALES` 共 21 门同步;中英文 README 的「它解决什么 / Features」与能力表补上这一条,AGENTS.md 增加不变量 22。
- **验证**:`npm test` **165/165**(新增概览卡的逐仓 base、卡级丢弃撤回与干净仓折叠断言);SSR 自检 4/4;`node --check` 与 `git diff --check` 通过。隔离实例(dsh 0.2.2-rc.5 + dsh-better-sidebar 0.33.0,端口 3099)实测:右侧栏与底部工作台都出多卡、模式持久化、卡内暂存/取消暂存/丢弃并撤回/右键菜单/卡内 diff/错误卡重试、380px 单列,全程 0 pageerror。
- **链接**:[issue #37](https://github.com/KannaKuron/dsh-ide-git/issues/37)

## v0.36.0 — 2026-11-21

**类型**:feat(issue #28 的三向差异放置与「在右侧栏打开文件」)+ fix(issue #33 的加载语义 / issue #36 的 AI 路由可见性)

- **差异打开位置改成三选一(issue #28)**:原来是「在面板内预览差异」一个布尔量,它同时回答了两个问题——开不开、开在哪。现在设置卡里是一行下拉:**Git 面板内 / 右侧栏 / 底部工作台**,只决定位置。双击变更行或提交详情里的文件时,选「Git 面板内」照旧内嵌;选另外两项则直接落到对应座席(右侧栏走 `betterSidebar.openTab({ target: 'right' })` 或原生预览座位,收起时自动展开;底部工作台只在底座真的挂了 `onOpenDiff` 座席时才走)。老文档里的布尔值仍被识别:早先关掉内嵌等价于「右侧栏」,不会被静默重置成内嵌;宿主行 Config 新增 `diffPlacement` 字符串字段(`inline` / `sidebar` / `dock`,`volatile`),旧的 `inlineDiff` 保留只作迁移读取。
- **右键「在右侧栏打开文件」(issue #28)**:变更行与提交详情文件行的右键菜单新增一项,走 `betterSidebar.openFile(scope, path, title)`(baseName 作标题,同路径复用同一个编辑器 Tab)。路径是仓库相对路径,渲染时按 repoRoot 解析成绝对路径;当前环境没有能开文件的右侧栏时该项置灰,title 写明原因,点击后失败也会在面板内提示而不是静默。
- **内嵌 diff 的「打开文件预览」不再静默**:没有原生 `sidebarRight.openResource` 时回落到 `betterSidebar.openFile`;两者都没有则按钮禁用并带说明(原来服务缺失时是 no-op,点了没反应)。顺带修掉 file-address 的文法问题:按官方 `workspace-path` 的 `encodeSegment`(`encodeURIComponent` 后把 `%3A` 还原成 `:`)编码,Windows 盘符路径不再被转义坏。
- **AI 写提交信息失败时能看出用的是哪条路由(issue #36)**:提交框的模型胶囊写的是**会话路由**,而 AI 写提交信息在设置卡固定了 `commitModel` 时走的是**固定路由**,两者此前完全不连通——用户换了几个会话模型(包括官方),请求仍旧打到同一处并报 `401 invalid_api_key`,看上去像「换了模型还是坏的」。现在宿主的六种失败(`llm-no-finish` / `llm-error` / `llm-aborted` / 两种 `llm-unfinished` / `empty-output`)都会在文案前带上实际使用的 `provider/model (source)`,`source` 是 `session` / `setting` / `fallback` 之一,provider 原文一字不改地保留在后面。
- **一键改回跟随会话(issue #36)**:失败时若检测到设置卡钉了别的路由,面板会在提示后面加一句「本次用的是设置卡里固定的 {model}」并给一个「改回跟随会话」链接——点了直接清空 `commitModel`(`ConfigFormController.set`),再点一次 AI 按钮即可。窄栏(compact)原先完全没有失败提示行,现在两种布局共用同一行提示。
- **加载中不再被当成「没有」(issue #33)**:大工程多仓库工作区里,扫描已经回来但 `summary` 还没到时,变更区与历史区原先都直接判定为空并渲染「没有未提交的变更」「这个仓库还没有提交」——观感就是「卡住了还说我没改东西」。现在两者都区分「还没到」与「真的空」:未到时显示「正在读取...」,历史侧新增 `commitsLoaded` 状态(补种缓存页也算已加载,切仓库时复位)。
- **请求兜底超时(issue #33)**:客户端的 `request()` 加了 `AbortController` 兜底,`REQUEST_TIMEOUT_MS = 200000`——故意高于宿主自己的预算(普通 git spawn 30s,clone / push / pull 180s),这些是真答案必须送达;这条只兜住宿主彻底不回的情况,超时给出 `timeout` 码与明确文案,而不是永远转圈。远端通道回退那段逻辑一字未改。
- **冷扫在途去重(issue #33)**:`scanRepos` 原来只有 15 秒结果缓存、没有在途合并,客户端 `repos` effect 与预热可能同时触发两次冷扫。现在同一 cwd 的并发冷调用共享同一次遍历(`repoScanInflight`),答案仍是各自独立的深拷贝;缓存语义(`cached` 标记、15 秒 TTL、写方法不失效)完全不变。
- **文案与文档**:新增 11 个键(`settings.diff.placement` / `placementHint` / `placeInline` / `placeSidebar` / `placeDock`、`action.openInSidebar`、`diff.openFile.unavailable` / `failed`、`changes.aiFixed` / `aiFollow` / `aiFollowed`),ZH / EN 与 19 个 `LOCALES` 共 21 门同步;废弃的 `settings.diff.inline` / `inlineHint` 一并删除(设置卡改成三选一后已无引用)。中英文 README 的 diff 窗与文件右键两节随之重写。
- **验证**:`npm test` **164/164**(新增 issue #28 的放置与底座降级断言、issue #33 的并发冷扫用例、issue #36 的路由命名用例);SSR 自检 4/4;`node --check` 与 `git diff --check` 通过。
- **链接**:[issue #28](https://github.com/KannaKuron/dsh-ide-git/issues/28) · [issue #33](https://github.com/KannaKuron/dsh-ide-git/issues/33) · [issue #36](https://github.com/KannaKuron/dsh-ide-git/issues/36)

## v0.35.0 — 2026-11-18

**类型**:feat(变更面板的目录级操作与 .gitignore 右键)

- **文件/文件夹加入 .gitignore**:变更树单行、目录头、diff 路径段均可把当前路径加入仓库根 `.gitignore`;只对未跟踪内容开放(tracked 改动不受 .gitignore 影响)。生成锚定到仓库根的 `/path` / `/path/`,转义 `\ * ? [ ] 空白 ! #`,已存在时不重复追加;保留原文件的 CRLF/LF 换行。宿主新增 `gitignoreAdd`,校验相对路径、拒绝绝对路径/反斜杠/控制字符/`..`,并登记进 `WRITE_METHODS`。
- **目录头右键**:文件夹头按整棵子树执行暂存 / 取消暂存 / 丢弃更改 / 复制路径,有未跟踪内容时加“添加到 .gitignore”;根目录同样可操作整树。冲突文件不参与文件夹批量丢弃(与“放弃所有更改”一致),但仍可正常暂存。
- **diff 路径逐级操作**:diff 头部的完整路径按 `/` 拆成可悬停的分段;悬停高亮下划线,右键任一级目录可丢弃该目录下全部更改、加入 .gitignore 或复制路径;末段文件可丢弃单文件、未跟踪时加入 .gitignore。提交历史的 diff 只保留复制,避免误改工作区。
- **文案与文档**:新增 7 个菜单 / toast 键,ZH / EN 与 19 个 `LOCALES` 共 21 门同步;中英文 README 补充目录右键、路径分段与 .gitignore 操作说明。
- **验证**:`npm test` **161/161**,SSR 自检 4/4,`node --check` 与 `git diff --check` 通过;隔离实例(dsh 0.2.2-rc.1,端口 3099)覆盖文件/目录右键、目录级丢弃、路径分段 hover/右键与 tracked 行无 gitignore;layout-probe 1600→380 共 11 档无溢出,380 为 compact。

## v0.34.4 — 2026-11-18

**类型**:fix(issue #35 的提交保留与全部丢弃;刷新/处理中闪烁)

- **提交失败不再吞掉提交信息**:`ChangesPanel.submit` 等待 `onCommit` 的结果,只有 commit 成功后才清空输入框与 amend 勾选;失败保留原文,请求在途时用户新输入的内容也不会被覆盖。
- **“放弃所有更改”涵盖暂存区**:同时收集 staged 与 unstaged 的 tracked 路径(去重)和 untracked 文件,已暂存修改/新增/删除不再漏掉;仍按原设计跳过冲突文件。确认框改用通用的文件数文案并单独提示未跟踪文件会彻底删除;宿主照常返回撤销句柄。
- **刷新/处理中闪烁**:`refresh` 不再依赖由 branches 派生的 `remoteReady` 状态,挂载时不会因身份变化再跑一次完整加载;`guard` 改为并发计数,最后一个操作结束才关闭忙碌徽标;busy 时刷新按钮也禁用。
- **测试**:`npm test` **159/159**(新增提交失败保留、在途输入不被覆盖、全部丢弃包含暂存且跳过冲突的断言);SSR 自检 4/4;`node --check` 通过。
- **链接**:[issue #35](https://github.com/KannaKuron/dsh-ide-git/issues/35)

## v0.34.3 — 2026-11-13

**类型**:feat(原生右侧栏的 Git 页签补上图标)

- **和原生页签对齐**:原生右侧栏的「文件」页签在标题前有一枚图标,本插件的「Git」页签只有文字。现在通过官方的 `sidebar.right.pane.tab.title` 槽,给原生座位的 Git 页签注册标题组件——标题前渲染 `commit` 图标(16px)再接页签名;预览页签同样补上 `diff` 图标。装了 dsh-better-sidebar 时原有图标不变,本次只补原生回退座位。
- **不挤压图标**:图标包在 `.dig-tab-title-icon` 里(`inline-flex` + `flex:none`),跟随官方 `titleIcon` 的做法,长仓库名/长标题不会把图标压扁;标题文案仍从 `useTabInfo()` 读取,缺失时回退到插件翻译。
- **测试**:`npm test` **157/157**;新增原生与预览标题组件的 SSR 渲染断言(图标 + 文案)及标题槽注册计数;SSR 自检通过。

## v0.34.2 — 2026-11-13

**类型**:fix(丢弃重命名变更时同时还原源路径,仅大小写重命名不误删文件)

- **重命名的两半是一个变更**:暂存的重命名在变更面板里只有目标路径一行;丢弃这一行原先只还原目标,源路径的删除仍留在索引里,行消失了但改动没退。宿主 `discard` 现在先用 `renameTargetsOf` 读 `git status --porcelain=v1 -z --untracked-files=all`,把命中目标或源路径的 rename 展开成两侧路径,再统一 `restoreTracked`;撤销快照也覆盖两侧。
- **仅大小写重命名**:`CASE.txt -> case.txt` 在大小写不敏感的文件系统上是同一个 inode。`restoreTracked` 在删除 HEAD 中没有的索引条目之前,用 `sameFile`(比较 dev + ino,ino 为 0 视为不可判定)跳过与已还原文件相同的路径,避免刚恢复的源文件被当成目标删掉。
- **测试**:`npm test` **156/156**;新增独立临时仓库用例覆盖仅大小写与普通 staged rename,断言丢弃后 status 干净、源文件内容恢复、目标不存在;`node --check src/host/write.js`、SSR 自检 4/4。

## v0.34.1 — 2026-11-13

**类型**:fix(变更列表的丢弃对所有分组都真正生效:暂存、已暂存新增、冲突文件)

- **右键丢弃不再有看不到的边界**:上一版只解除了未跟踪文件的禁用,继续核查发现宿主的丢弃实现对「已暂存」和「冲突」分组实际无效——普通 `git checkout --` 只把 index 的内容写回工作区,文件仍是已暂存;未合并路径更会直接报 `path ... is unmerged`。现在右键菜单对 tracked / staged / conflicted / untracked 一律可点,不再出现「能回退却不给点」。
- **宿主丢弃改为回到 HEAD**:`src/host/write.js` 新增 `restoreTracked`:先用 `git ls-tree HEAD` 找出真正存在于 HEAD 的路径,对它们执行 `git checkout HEAD --`,同时重置 index 与工作区(冲突路径也一并解决);HEAD 中没有条目的路径(已暂存的新文件、add/add 或修改/删除冲突)则用 `git rm --cached -f` 摘掉索引项并删除工作区文件。既不在 HEAD、也不在索引里的路径不会被误删。
- **撤销仍然保留**:丢弃前照旧 `snapshotForUndo`,能快照就返回 undo,快照不了就明确返回 `undoBlocked`,不会给一个点了会失败的撤销句柄。
- **测试**:`npm test` **155/155**;新增独立临时仓库用例覆盖已暂存修改、已暂存新增、UU 冲突三类路径,并断言 index 与工作区都回到干净状态;`node --check src/host/write.js`、SSR 自检 4/4。

## v0.34.0 — 2026-11-13

**类型**:feat(输入框变化统计可点击,直接打开 Git 面板的差异)+ fix(未跟踪文件右键不能丢弃;better-sidebar 座位误判)

- **变化统计即「显示差异」**:输入框工具条 Git 胶囊里的 `±N` / `+N −N` 从纯展示改成按钮——点它就是一次「显示差异」:打开 Git 面板(有 dsh-better-sidebar 时用它的右栏 Git 页签,没有时走原生 `sidebarRight`),把面板切到该仓库并直接给出第一个未提交文件的差异(与左栏动作条的「显示差异」同一条接受路径)。胶囊与面板的仓库/分支联动沿用原有 store。
- **跨座位交接**:胶囊在宿主输入框、面板在侧栏页签,是两个独立 React 树。点击把 `{ sessionId, repoRoot }` 停在模块级请求里并唤醒已挂载的面板;面板在自己的下一次可见窗口消费:仓库不同先用 `pickRepo` 搬过去,等该仓库的 summary 到位再跑 `showWorkingDiff()`。请求 10 秒未被消费即丢弃,不会在很久以后突然把面板弹出来;别的会话不会吃掉这条请求。
- **没有右侧栏时**:按钮禁用,悬停说明「当前环境没有可用的右侧栏」(复用 `diff.sidebar.unavailable`),不装作可点。
- **右键丢弃不再把未跟踪文件挡在外面**:变更树的单行右键菜单此前对 `untracked` 组硬编码 `disabled`,而未跟踪文件本就可丢弃——宿主用 `git clean -f -d` 删除、删除前先快照,确认框也已有专用文案,toast 还能撤回。现在单行与多选右键都直接可点,不再出现「正常情况能回退却灰着」;多选计数仍按 tracked + untracked 给出。
- **better-sidebar 座位先确认真能打开**:座位判定不再只看 `openTab` 是否存在,而是同时要求 `targetedOpen` 能力、页签已注册(`getTab`)且未被用户禁用(`isTabEnabled`)。任一条件不满足就回退原生 `sidebarRight`;打开失败不再返回成功,也不再留下一条不会被消费的 reveal 请求。
- **测试**:`npm test` `154/154`(新增「座位能真正打开才可信」的六种分支、右键丢弃不再 disabled 与未跟踪确认文案断言);`node --check src/client.js`;SSR 自检 4/4。
- 相关:PR [#34](https://github.com/KannaKuron/dsh-ide-git/pull/34)。

## v0.33.0 — 2026-11-12

**类型**:chore(适配 dsh 0.2.2-rc.2 的复核)

- **Menu 锚点**:官方 `Menu` 删除了 `getAnchorRect`,改用 `anchorRef`(元素锚点)与 `anchorPoint`(坐标锚点)。仓库/分支选择器继续走保留的 `anchor` 节点路径,右键菜单是自绘实现,两处均无需改代码。
- **其余契约**:`ui-workspace` 删除的 `openWorkspaceMenu` / `openSessionMenu` 注入本插件未使用;`contextMenus.open` 新增的可选 `{button}` 向后兼容;`sidebarRight` 的 `openTab` / `openResource` / `float` / `dock`、composer 槽与右侧栏 `direction` / `isFloating` 字段均未变化。
- **验证**:`npm test` **152/152**;源码逐项复核无行为回归。

## v0.32.0 — 2026-11-10

**类型**:feat(issue #33 调查配套:慢加载诊断与进度条)

- **加载诊断**:客户端加载超过 2 秒时,面板顶部出现诊断条,显示已等待时间与分段进度(fetch / summary / stats / branches / log;仓库扫描为 repos)。每段有等待 / 进行中 / 完成 / 跳过 / 失败状态,进度条按已完成段推进;加载完成后自动消失。后台 12 秒轮询不显示,正常刷新不打扰。
- **卡在哪**:加载期间每秒调用新增的只读宿主方法 `diagnostics`,返回进行中的 git 子命令、cwd 与已运行时长;诊断条优先显示「git status 已运行 N 秒」,没有活动 git 时显示「宿主无响应」,并把当前阶段名拼在末尾。诊断请求 2.5 秒未返回也视为宿主无响应,晚到响应不覆盖超时提示。
- **复制诊断**:诊断条提供「复制诊断」,复制 JSON(时间、kind、已等待、各阶段状态、活动 git、宿主诊断、cwd / repoRoot),方便贴到 issue;不包含完整 argv、提交信息或远程 URL。
- **宿主**:`src/host/git.js` 记录 `activeGit`(只在 spawn 成功后登记,timeout / error / close 三条路径清理);`src/host/http.js` 新增只读方法 `diagnostics`(方法表 53→54),未加入 `WRITE_METHODS`。
- **文案**:21 门词典新增 13 个 `load.*` 键,诊断条与复制按钮全部本地化。
- **验证**:`npm test` 152/152(新增 diagnostics 路由、活动调用生命周期、诊断条阈值 / 所有权 / 超时 / 复制与 21 门键集断言);`node --check` 三文件;隔离 Web(dsh 0.2.2-rc.1)慢 status 4 秒时 2.3 秒出现诊断条、进度 50%、显示「git status 已运行 2.0s」,4 秒后消失;真实 git 无诊断条;诊断路由被人为延迟 10 秒时显示「宿主无响应」;复制 JSON 含 phases 与 cwd;零 pageerror。macOS 无法覆盖 Windows 慢 `git.exe`,作为环境差异保留。
- 相关:issue [#33](https://github.com/KannaKuron/dsh-ide-git/issues/33)。

## v0.31.0 — 2026-11-09

**类型**:feat(issue #29 手动仓库定位;未合并分支删除二次确认)+ fix(issue #30 / #31 / #32)

- **手动指定仓库(issue #29)**:仓库选择器新增「手动 / 打开其他仓库…」入口——输入绝对路径后由宿主 `openRepo` 用 `git rev-parse --show-toplevel` 校验并解析到仓库顶层,作为 `kind: 'manual'` 行加入当前列表并选中;不是仓库时返回 409 `not-a-repo`。手动路径按会话记在 `dsh-ide-git.manualRepos.v1`(去重、最多 8 条),`repos` 请求通过 `extraPaths` 带回;扫描已发现的同一路径保留原来的 workspace / nested 行,不重复。单仓库工作区也保留入口,不再因为只有一行而藏掉菜单。
- **子目录会话绑定仓库顶层(issue #30)**:`isRepo` 只表示 cwd 在工作树内,不等于 cwd 就是仓库根。会话 cwd 位于仓库子目录时,面板、预热和输入框胶囊三处现在都从 `repos` 的 `kind: 'workspace'` 行取顶层作为仓库根,不再把子目录当根;差异路径相对顶层生成,未跟踪文件和已跟踪文件都能出 patch,「显示差异」不再空白。
- **非 ASCII 路径的补丁头(issue #31)**:宿主 `runGit` 默认注入 `GIT_CONFIG_COUNT=1` / `core.quotePath=false`(调用方已自行设置 `GIT_CONFIG_COUNT` 时不覆盖),非 ASCII 文件名不再被 C 转义成八进制;客户端 `splitPatchFiles` 仍保留 `unquotePatchPath` 兜底,解码 `\345\216\237` 这类八进制字节、`\t` 等 C 转义与 `\"` / `\\`,再剥 `a/` `b/` 前缀。这样即使宿主是旧 git 或调用方覆盖了配置,右侧栏也不会拿转义串去请求一个不存在的路径。
- **合并提交的差异(issue #32)**:`diff` 的 hash 分支改为 `git show -m --first-parent …`。没有 `-m` 时 git 对合并提交只打印头、不输出 patch,差异窗因此打不开;`--first-parent` 与 `commitDetail` 的 numstat 口径一致,普通单父提交上 `-m` 不改变输出。
- **未合并分支删除二次确认**:普通删除不再只靠 `git branch -d` 失败后报错。宿主先按 git 的口径预检(有 upstream 比 upstream,否则比 `HEAD`),仍有未合并/未推送提交时返回 409 `branch-unmerged` 且不删除任何分支;客户端捕获该 code 后弹出第二个确认框,明确告知删除后只能从撤回浮窗恢复,确认后带 `force: true` 删除并照常保留 undo toast。批量删除同样先整体预检,不会删掉已合并的再失败;第一次拒绝不会落到全局错误横幅。首次确认文案同步改为「若还有未合并提交会再确认一次」,21 门词典新增 `delete.unmerged`。
- **测试**:`npm test` 150/150(0 fail / 0 skip)。新增 issue #30 子目录仓库行、#29 `openRepo` / `extraPaths` 去重、#31 非 ASCII 补丁头与 `unquotePatchPath`、#32 merge diff、未合并分支单删/批删二次确认的用例;`node --check` 覆盖改动文件。
- 相关:issue [#29](https://github.com/KannaKuron/dsh-ide-git/issues/29)、[#30](https://github.com/KannaKuron/dsh-ide-git/issues/30)、[#31](https://github.com/KannaKuron/dsh-ide-git/issues/31)、[#32](https://github.com/KannaKuron/dsh-ide-git/issues/32)。

## v0.30.0 — 2026-11-06

**类型**:feat(issue #28:内嵌 diff 增加「在右侧栏打开」)

- **同一份差异的第二视图**:内嵌 diff 头部、路径右侧、关闭左侧新增「在右侧栏打开」按钮(24px 图标按钮,自绘右栏图标)。点击后右侧栏出现同一份差异,内嵌面板保持打开;可随时在两侧之间切换,不是替换、不是 toggle,也不会清掉当前文件。
- **右侧栏复用页**:better-sidebar 优先走 `target: 'right'` 的 diff tab;右侧栏收起时会自动展开。原生 `sidebarRight` 预览作为回退;两侧都不可用时按钮禁用并在悬停/无障碍名称里说明原因,差异仍在加载时同样禁用。打开失败会在面板内显示提示,不会静默。
- **标题不跟随旧文件**:better-sidebar 的原生 diff 页按会话单实例复用,标题只在首次创建时捕获;因此使用通用标题「差异」(`diff.codeLabel`),内容随目标更新,不再出现「标题是 list.js、内容是 toolbar.js」。commit 文件优先原生 hash+path(避免整个提交),worktree 文件优先 better-sidebar 的 diff 面;同一目标重复点击只复用右栏页,不堆 tab。
- **多文件补丁路径同步**:`LineDiff` 上报当前文件,外层头部与按钮都跟随 `diffPath`;内嵌 diff 的 worktree 上下文补上 `untracked`,未跟踪文件也能精确打开。右侧栏自己的 diff tab 不再显示该按钮,避免递归。
- **文案**:21 门词典新增 `diff.sidebar.open` / `unavailable` / `loading` / `failed`;中英文与所有 `LOCALES` 同步。
- **文档**:中英文 README 的 diff 窗行说明按钮与禁用原因;AGENTS.md 新增不变量 18(按钮位置、路径来源、通用标题、两侧优先级、四键同步)。
- **验证**:`npm test` 143/143(0 fail / 0 skip;含 issue #28 的 helper/路由/路径/禁用/词典断言);`node --check src/client.js src/host/config.js`;`scripts/ssr-check.mjs` 四项 OK。隔离实例(dsh-better-sidebar 0.30.1,dsh 0.2.2-rc.1)真机:打开 list.js/toolbar.js 的差异,右栏出现「差异」Tab,内嵌保留,标题不串文件,重复点击不重复开 tab,收起右栏后再点会重新展开,零 pageerror。
- 相关:issue [#28](https://github.com/KannaKuron/dsh-ide-git/issues/28)。

## v0.29.0 — 2026-11-05

**类型**:feat(合并 PR #27:提交列表日期列相对/绝对时间切换)+ fix(收尾)

- **日期格式(issue #26 / PR #27,作者 @Serendipity-55428)**:提交列表的日期列默认仍显示相对时间(如 `4h`),可在插件设置 →「历史列表」切换到绝对时间;同年显示 `MM-DD HH:mm`,跨年显示 `YYYY/MM/DD HH:mm`。列里只显示一种形态,悬停的 `title` 给出另一种,所以切到绝对时间也不会丢掉「多久以前」。
- **行 Config**:新增 `dateFormat` 字符串字段(默认 `relative`,可写 `absolute`),直接 `.volatile()`;设置卡通过现有的 `selectRow` 写入,21 门词典同步 `settings.date.label/relative/absolute`。
- **收尾**:日期行从「面板放置」节移出,放进独立的「历史列表」节(21 门新增 `settings.history.title`),节标题与行语义一致;修正波兰语 absolute 为 `Absolutny`、俄语改为「Относительное время / Абсолютное время」,中文括号统一为 ASCII。
- **非法时间戳**:`commitDateText()` 返回空串时,单元格保持空白且不再生成 ` · ` 拼接的 tooltip;正常时间戳的绝对/相对互补提示不变。
- **文档**:两份 README 的提交列表行与设置面说明补上日期格式;AGENTS.md 新增不变量 17(格式化入口、非法值、21 门文案同步)。
- **验证**:`npm test` 142/142(0 fail / 0 skip;新增 PR 自带的 102 行日期测试与 1 条非法时间戳断言);`node --check src/client.js src/host/config.js`; `scripts/ssr-check.mjs` 四项 OK。相关:issue [#26](https://github.com/KannaKuron/dsh-ide-git/issues/26)、PR [#27](https://github.com/KannaKuron/dsh-ide-git/pull/27)。

## v0.28.0 — 2026-11-05

**类型**:breaking(兼容下限抬到 dsh >=0.2.2-rc.1)+ feat(动作条排序持久化)

- **单代基线**:`engines.node` 改为 `>=24.9.0`;`engines.dsh` 与 `@deepseek-ai/dsh` peer 同步改为 `>=0.2.2-rc.1`(peer 仍 optional、无上界);`dsh.plugin.json` 同步。兼容门禁以 `engines.dsh` 为准,不再保留 `>=0.1.6-alpha.2` 的旧声明。
- **设置面单代**:`src/host/config.js` 删除 `live()` 探测,17 个动作布尔、`commitModel` / `commitReasoning` / `commitPrompt`、`conversationTab` / `immersive` / `composerStatus` / `inlineDiff` 全部直接 `.volatile()`;新增 `railOrder` 字符串字段(默认空串=代码顺序)。`dsh.client.inject` 补声明 `@deepseek-ai/dsh-client-ui-settings`。
- **动作条排序真正持久化**:此前 `writeRailConfig` 只写动作布尔、忽略 `order`,面板里拖动或上下移只改当次 state,重启即丢。现在读写都走 `railOrderOf()` / `railOrderText()`:丢弃未知/重复 id、按 `RAIL_IDS` 补全,代码顺序写成空串;旧 `localStorage` 文档由 `migrateRailConfig()` 一次性迁入(含排序),写路径不再回退到它。
- **设置卡与入口**:插件详情页的 `plugins.bundle.config` 卡改成始终平铺的页面卡(rc.1 只以 `view:'page'` 渲染,不再有 li 折叠壳);删掉不存在的 `props.scope` 探测,统一读模块级 `railForm`;补 `loading` 与 `unavailable` 两种状态和 21 门文案。齿轮始终打开面板内编辑器(排序与显隐都在那里),不再按 `railSettingsTarget` 跳插件页;删除废弃的 `rail.openSettings` 文案与 `pluginNavigation` 读取。
- **其它清理**:删除重复的 `return commitCatalogFlight`;21 门词典同步新的排序/加载说明。`src/index.js` 的 `typeof ctx.inject` 守卫保留——它是测试用最小 ctx 的防御,不是旧宿主版本分支。
- **验证**:`npm test` 132/132 pass,0 fail;`node --check src/client.js src/host/config.js` 通过;`scripts/ssr-check.mjs` 四项 OK。隔离实例真机验证(动作条拖动/上下移重启后保持、插件页卡显隐与加载态、齿轮打开面板编辑器)待发布前完成。

## v0.27.4 — 2026-11-04

**类型**:feat(issue #25:历史范围 + 合并模式 + 中止合并)

- **历史范围(issue #25)**:历史筛选栏新增「范围」选择器——当前分支(默认,行为不变)、全部分支、以及任意本地/远程分支。选「全部分支」时宿主把日志起点换成 `git log --branches --remotes`,指向具体分支时直接把该 ref 交给 `git log`;范围来自分支树列表,不再只从已加载提交的 refs 里收集,所以一个与当前分支无关、或领先于当前分支的分支,它的提交现在能真正出现在历史里。切换范围会清掉双击分支产生的合并锚点;范围是视图起点,不参与「一键清除」的文本过滤。
- **合并模式(issue #25)**:分支行动作与分支右键的「合并到当前分支」现在都先打开合并对话框,可选 **默认 / `--no-ff` / `--squash` / `--no-ff --no-commit`**,并在选项下方说明各自后果。`--no-commit` 必须与 `--no-ff` 搭配,否则 git 在可快进时会拒绝;宿主 `merge` 新增 `noCommit` 旗标。
- **中止合并**:新增宿主方法 `mergeAbort`(`git merge --abort`)与「更多操作 → 提交 → 中止合并」菜单项。`--no-ff --no-commit` 会留下 `MERGE_HEAD` 与已暂存改动,没有这个入口用户只能回终端退出;无合并进行中时路由返回 409,菜单项只在操作状态为 merge 时可用。
- **文案**:21 门词典同步新增范围、合并标题/说明/四种模式与提示、中止合并共 14 个键;模式标签直接显示 git 旗标,`{branch}` 占位符在提示里替换为实际分支名。
- **验证**:`npm test` 132/132(0 fail / 0 skip,新增历史范围、四模式映射、`mergeAbort` 的路由/写队列/菜单断言,以及 api 层的全分支日志、`--no-commit` 留 `MERGE_HEAD` 后中止、`--squash`、`--no-ff` 双父提交);`node --check` 全部通过;`node scripts/ssr-check.mjs` 四项全 OK;`node scripts/layout-probe.mjs` 在 1600→380px 共 11 档宽度全部通过、无 pageerror。隔离实例真机:dsh 0.2.2-rc.1 + 测试仓库(alpha 与 main 分叉),「全部分支」能看到 alpha only change;四种合并模式逐一执行,--no-commit 留下「合并进行中」与已暂存文件、中止后恢复干净,--no-ff 生成双父合并提交,--squash 只留暂存改动;console 无报错。
- 相关:issue [#25](https://github.com/KannaKuron/dsh-ide-git/issues/25);README 中英文的功能与筛选表同步更新。

## v0.27.3 — 2026-11-04

**类型**:chore(复核并声明 dsh 0.2.2-rc.1 兼容;零代码改动)

- **宿主面复核**:0.2.2-rc.1 的 `ui-sidebar-right` 只新增可选 `direction` / `isFloating` 与菜单字段,本插件使用的 `openTab` / `openResource` / `float` / `dock` 契约未变;`ui-workspace` 内置菜单迁到官方 `contextMenus` 与本插件无关。
- **composer 复核**:rc.1 的 `ui-conversation` 新增「固定浮层应 portal 到 body」的说明;本插件的仓库/分支选择器使用 `.dig-cs-root` 内的 absolute 菜单,不是 fixed 浮层。隔离实例中菜单完整展开、未被 composer 裁剪。
- **真机**:dsh 0.2.2-rc.1 隔离实例里 Git 面板、仓库/分支 SearchPicker、分支树、composer 两个 pill 的搜索与签出均正常;v0.27.2 的透明输入适配不受影响;无控制台错误。
- 测试:129 项全绿。

## v0.27.2 — 2026-11-04

**类型**:fix(搜索选择器的输入框跟随 dsh-any-background 真正透明)

- **背景**:用户使用背景插件时,输入框工具条的仓库/分支搜索浮层里,搜索框仍是一块实白,而 Git 面板的「提交信息」输入框能正常透出壁纸。v0.27.1 的灰罩只在 `html.dab-input-frost`(插件开启输入磨砂)时生效;用户的真实主题是 input 透明度 0.37、input blur 0,根本没有这个 class,所以灰罩从未出现,搜索框仍是白的。
- **根因**:v0.27.1 为了避免 issue #15 的浅色菜单白底,在 `.dig-cs-menu` 上重新声明了 `--dsw-alias-bg-layer-1/2`。这两个自定义属性会继承给菜单里的搜索条和输入框,把插件的透明输入层又钉回静态实色;面板提交框不在这个菜单里,所以一直正常。
- **改动**:删掉 `.dig-cs-menu` 上的 layer 变量钉死,菜单表面只在自身规则里用静态 token 作为 `background-color` 回退(浅色 `--dsw-static-neutral-bluish-00`、深色 `--dsw-static-neutral-bluish-850`,issue #15 的兜底仍在);`.dig-pick-search` 与新增的 `.dig-pick-input` 都改为 `background:transparent`。输入框工具条的浮层把插件填充变量 `--dsh-any-op-menu-cordis` 再叠一层:0.37 的单层在繁忙壁纸上太虚,叠成约 0.60 后与面板选择器的菜单材质一致,但仍是半透明;这层不依赖 `dab-input-frost`,插件不存在时渐变透明、官方不透明回退不受影响。两层都不新增 `backdrop-filter`,模糊仍由 `[data-cordis-panel]` 提供。
- **验证**:`npm test` 129/129(0 fail / 0 skip);`node --check src/client.js`;`node scripts/ssr-check.mjs` 四项全 OK。隔离实例(全局 dsh 0.2.1-rc.2 + dsh-any-background 0.4.3,复制真实主题:input 0.37 / blur 0 / dark / 壁纸)真机确认:输入框 computed `background-color: rgba(0,0,0,0)`,菜单 `rgba(135,135,135,0.37)` + 同色渐变(合成约 0.60),html 无 `dab-input-frost`,console 无报错;面板的 `.dig-menu::before` 为 `rgba(135,135,135,0.6)`,两处表面一致。截图 `/tmp/idegit-glass-03-first.png`、`/tmp/idegit-glass-panel-picker.png`。

## v0.27.1 — 2026-11-04

**类型**:fix(透明输入状态下的搜索选择器仍能看出是一块可输入的面)

- **背景**:用户截图反馈,输入框工具条的仓库/分支搜索浮层叠在聊天内容上时几乎全透明,背后的正文清晰透出,搜索框像悬空的输入光标,不容易看出这是一个可以输入的下拉面板。
- **改动**:基础规则只保留 dsh-any-background 的输入层填充变量 `--dsh-any-op-menu-cordis`(缺省回退 `--dsw-alias-bg-layer-2`),不再无条件叠加灰罩;新增 `.dab-input-frost .dig-cs-menu.dig-cs-picker` 作用域,只在插件确实开启输入磨砂(html 带 `dab-input-frost`)时叠一层 20% 的 `--dsw-alias-label-secondary` 中性灰。没有该插件、插件改名标记,或用户把透明度设为 0 时,菜单回到官方的不透明/原样材质,不覆盖用户设置。两层都不新增 `backdrop-filter`——`[data-cordis-panel]` 已经提供模糊。
- **验证**:`npm test` 129/129(0 fail / 0 skip);`node --check src/client.js`;`node scripts/ssr-check.mjs` 四项全 OK。隔离实例(全局 dsh 0.2.1-rc.2 + dsh-any-background 0.4.3)真机确认:html 为 `dab-input-frost` 时菜单 computed `background-color: rgba(248,249,250,0.58)` + `background-image: linear-gradient(... 0.2 ...)`,搜索框与分支行清晰可读;临时移除该 class 后 `background-image` 回到 `none`,证明灰罩只在透明输入状态生效。亮色截图 /tmp/idegit-css-scoped-open.png;深色只做了 token 推演,未作为验收依据。

## v0.27.0 — 2026-11-04

**类型**:feat(可搜索的仓库/分支切换器 + 分支名折叠成树;合并 PR #24)

- **feat 仓库/分支切换器支持输入搜索**:面板顶部的仓库胶囊、分支胶囊,以及输入框工具条上的两个胶囊,现在共用同一个 `SearchPicker`。仓库按名称、绝对路径、克隆目录名或当前分支过滤,并标出每个克隆的当前分支;分支按 `/` 折成文件夹树,`fix/login`、`fix/api/timeout` 这类前缀不再挤成一排。输入即过滤,命中的目录自动展开;过滤器为空时目录可手动折叠;方向键循环、Enter 选择、Escape 关闭,输入框自动聚焦。
- **feat 面板与输入框同一套行为**:面板的切换器走官方 `ContextMenu` 的 `body` 座位(锚点、边界夹取、点外关闭都复用原逻辑),输入框胶囊用同一个组件;两边都复用宿主已有的仓库扫描与 `branches.local`,没有新增宿主 API。
- **fix 切换分支后仓库标签跟随 live HEAD**:面板顶部原先直接用仓库扫描缓存里的 `branch`,签出后仍显示旧分支(如 `dsh-agent-lang · main`)。现在当前仓库的扫描行会被 `branches.branch` 覆盖,标签与分支树、状态行同时更新。
- **fix 关闭差异后作废在途请求与去重窗口**(PR #24 审阅):关掉 diff、返回历史、切换仓库或工作树视图时统一走 `resetDiff()`,同时递增 `diffSeq` 并清空 `diffLast`;已在途的旧响应不会再回写已关闭的面板,关闭后 400ms 内重开同一文件也不会被去重逻辑吞掉。
- **合并 PR #24**(作者 wwei-github):窄栏点击变更文件立即在「差异」页签显示内容,紧凑/堆叠两种纵向布局都改成「变更在上、历史/差异页签在下」,页签切换不卸载历史列表,保留滚动位置与提交详情展开状态;重复 diff 请求与双击竞态由 `diffSeq` + `diffLast` 收口。PR 自带版本号为 0.26.3,本轮连同搜索树一起以 0.27.0 发布。
- **同时更新**:两份 README 的输入框状态条与切换器说明、新增「仓库/分支切换器」功能行;新增 21 门词典键 `repo.filter` / `picker.empty`;`tests/smoke.mjs` 增加搜索/树折叠、`resetDiff`、仓库标签跟随 HEAD 的断言。
- **验证**:`npm test` 129/129(0 fail / 0 skip);`node --check src/client.js`;`node scripts/ssr-check.mjs` 四项全 OK。真机用隔离实例 + 7 个临时仓库(含 `docs/readme`、`feature/ui-grid`、`fix/api/timeout`、`fix/sidebar/focus` 等斜杠分支)验证:面板仓库过滤、分支树展开/折叠、方向键与 Escape、面板切换分支、输入框胶囊过滤与签出均正常,console 无报错。

## v0.26.3 — 2026-11-04

**类型**:fix(代码审查 v0.25.0–v0.26.2:重复 diff 请求与页签卸载)

- **重复请求与竞态**:v0.25.1 让变更行的单击就打开 diff,但行上仍绑着 `onDoubleClick` → 一次双击发三次 `diff` 请求,而 `openDiff` 没有请求序号:`setPatch(data.patch)` 谁最后回来算谁,慢响应会把 文件 A 的 patch 画到 文件 B 的标题下。现在 `openDiff` 记 `diffSeq` 序号,只有最新一次请求能写 `patch` / `error` / `patchLoading`;另加 `diffLast`(key + 时间戳,400ms 窗口)吞掉双击/连点产生的连发。
- **页签切换会卸载历史列表**:v0.26.0/0.26.1 的页签窗是「三元式换元素」,切到差异就把 `historyPane`(以及 `CommitDetail`)从树上摘掉 → 滚动位置、虚拟列表窗口、详情展开状态全丢。现在两种纵向布局都渲染两个常驻窗格(`.dig-tab-pane`),非激活的那个只加 `.dig-tab-pane-hidden`(`display:none`);Chromium 实测 `display:none` 来回切换后 `scrollTop` 保留(300 → 0(读) → 300)。隐藏的 diff 高 0,被 `measurePanes` 的 `live > 0` 过滤,几何不受污染。
- **未跟踪文件点开是空白(已知问题,本轮未改)**:`showDiff` 构造宿主 payload 时没带 `untracked`,未跟踪文件会走普通 `git diff -- <path>`(无索引条目 → 空 patch),差异页签置灰;宿主 `diff` 对 `untracked: true` 有 `--no-index /dev/null <file>` 分支。这是 v0.13.x 起就有的问题,不属于本轮的回归,按指示不动。
- **验证**:`npm test` 127/127(新增 1 条 v0.26.3 测试:序号守卫 ×2、双击去重;既有的页签断言改到常驻窗格的新形状);`node --check` 通过;`/tmp/scroll-probe.mjs`(headless_shell + 裸 CDP)确认隐藏窗格保滚动。
- 审查未改的小瑕疵:页签条只有 `data-active`,没有 `role="tablist"` / `aria-selected`;diff 失败后没有重试入口;`paneGeometry` 在分支树折叠时仍按 2 条分隔条扣高度(v0.24 之前就有)。

## v0.26.2 — 2026-11-04

**类型**:fix(变更头的数字回到「变更」字样后面)

- **背景**:变更区标题行的计数徽标用的是共享的 `.dig-count`(带 `margin-left:auto`),于是 `变更` 在左、数字被推到行中间偏右(分支/文件夹分组行里这个右对齐是想要的,变更头不是)。用户反馈「变更后面的数字不要放中间,放到变更后面」。
- **改动**:新增作用域覆盖 `.dig-changes-head .dig-count{margin-left:0}`,变更头里的数字紧贴标题;分支树、文件夹分组行不受影响(它们不在 `.dig-changes-head` 里)。
- **验证**:`npm test` 126/126(新增 1 条测试:共享规则仍在、变更头覆盖存在、徽标绑的就是 `total`);纯 CSS 改动,需重启 App 后目测。

## v0.26.1 — 2026-11-04

**类型**:fix(堆叠布局的「历史 / 差异」也做成页签)

- **背景**:v0.26.0 只把紧凑 chrome(宽 < 400px)改成页签;右侧栏最常用的「窄而高」堆叠布局(`stack`,400–600px)仍是历史列表 + 底部 diff 分屏——点变更文件时 diff 从下面挤出来,历史被压走。用户反馈「改错了」指的就是这块:提交框下面的区域应该就是「提交历史 / 差异对比」两个页签。
- **布局**:`stack` 与 `compact` 现在共用同一个页签条构造器 `splitTabs(withCount, withTree)`(`.dig-split-tabs`)。页签「历史 | 差异」;没有 patch 时「差异」置灰并用 `title` 说明原因;点变更文件自动切到「差异」,关掉 diff 自动落回「历史」。紧凑 chrome 额外把「变更 N」计数与树开关放在这条里(它的变更头是隐藏的),堆叠 chrome 只放页签。
- **面板几何**:`PANE_CHROME_KEYS.stack` 由 `['tree','changes','diff']` 改为 `['tree','changes']`,删掉 `stack:diff` 限制;diff 不再是一个独立窗格,而是填满页签主体(`.dig-diff-pane-fill`)。三栏 chrome 保持原样:中间栏仍是历史在上、diff 在下,分隔条可拖。
- **同时更新**:两份 README 的布局表/功能表、`scripts/dock-probe.mjs` 的探针选择器(`.dig-compact-tabs` → `.dig-split-tabs`)、smoke 测试里「堆叠 chrome 有独立 diff 窗格」的断言改为页签断言。
- **验证**:`npm test` 125/125(改 3 条、增 3 条断言:堆叠 chrome 的页签、pane key、diff 只剩三栏一份);`node --check src/client.js`。纯布局改动,headless 量不到真机像素,需要重启 App 后目测。

## v0.26.0 — 2026-11-04

**类型**:feat(窄栏改成「变更在上、历史/差异页签在下」)

- **背景**:v0.25.1 让窄栏点变更文件立即出 diff,但那一版是「整块替换」——diff 一出来,变更列表就没了,历史也被顶走,想回去还得再点一次分段开关。
- **布局**:紧凑 chrome(宽 < 400px)改成上下两段。上段是变更列表(`.dig-pane-changes-stack`,分隔条可拖、双击复位,比例与其它面板同存 `dsh-ide-git.panes.v1`);下段是 `.dig-compact-tabs` 页签条 + 内容:「历史」/「差异」两个页签,页签条左侧保留原来的「变更 {n}」计数(变更头在这个 chrome 里是隐藏的)。没有 diff 时「差异」页签置灰(`title` 给出原因);点变更文件自动切到「差异」;关掉 diff(头部 ×)自动落回「历史」。
- **面板几何**:`PANE_CHROME_KEYS.compact` 由 `['tree','diff']` 改成 `['tree','changes']`,`PANE_LIMITS` / `PANE_DEFAULTS` 新增 `compact:changes` 并删掉 `compact:diff`,body 分隔条计数 1 → 2。旧存储里的 `compact:*` diff 比例会被 `normalizePanes()` 丢弃,不影响其它 chrome 的尺寸。
- **同时更新**:客户端顶部那段「chrome 说明」注释、`scripts/dock-probe.mjs` 里定位树开关的选择器(`.dig-compact-bar` → `.dig-compact-tabs`)、两份 README 的布局表与功能表。
- **验证**:`npm test` 125/125(改了 2 条旧断言,新增 4 条:差异/历史页签存在、变更列表置顶、pane key 集合);`node --check src/client.js`。纯布局改动,headless 量不到真机像素,需要重启 App 后目测。

## v0.25.2 — 2026-11-04

**类型**:fix(窄栏历史的时间列与上方输入框没对齐)

- **fix 提交行左侧补内边距**:`.dig-commit` 的左内边距一直是 0,时间列与图谱 lane 顶着面板左缘;而上方的筛选条(文本/分支/作者/日期 `.dig-filters`)和窄栏的分段条都是 `4px 6px` 内边距——输入框左缘在 6px,提交行在 0,肉眼就是「时间没和输入框对齐」。现在提交行左内边距取同一个 6px(`padding:1px 8px 1px 6px`),时间列、图谱 lane 与输入框左缘齐平,三种 chrome(compact / stack / columns)一起生效。
- **验证**:`npm test` 125/125;`node --check src/client.js`。纯样式改动,headless 无法测量真实像素,真机效果以重启后肉眼为准。

## v0.25.1 — 2026-11-04

**类型**:fix + feat(右侧栏点变更文件看不到差异)

- **fix 右栏「变更」页终于有 diff 面板**:用户报告「点击变更文件没有立即展示差异」。根因是窄栏(compact)chrome 的「变更」分段只渲染变更列表——`view === 'changes'` 那一支根本没有 diff 面板,于是 patch 已经取回、状态已经更新,屏幕上却没有任何东西。现在窄栏在 `patch !== '' || patchLoading === true` 时把列表换成填满主体的 diff 面板(`.dig-diff-pane-fill`,不受 55% 分栏高度限制),头部保留文件路径与关闭按钮,关掉即回到列表;分段条仍可切到「历史」。
- **feat 单击变更文件即打开差异**:按用户要求,变更列表的**纯单击**从「只选中」改为「选中 + 打开该文件 diff」——窄栏里列表会把整块内容换掉,只高亮一行看起来像「点了没反应」。Ctrl/Cmd/Shift 点击维持原状(只做多选,批量暂存/丢弃不受影响),忽略组(`ignored`)的行不触发 diff。
- **fix 内嵌 diff 头部显示文件名**:`showDiff` 的内嵌分支此前没写 `selectedPath`,工作区 diff 的头部路径一直是空的;现在打开时一并写入,关闭时按原逻辑清空。
- **验证**:`npm test` 125/125(新增一条冒烟测试锁定「单击开 diff / 窄栏渲染填充式 diff 面板 / 分栏仍消费存储尺寸 / 头部写路径」);`node --check src/client.js`。窄栏渲染由 SSR 自检覆盖不到(需要真数据),本轮未起隔离实例截图。

## v0.25.0 — 2026-11-04

**类型**:feat(图标悬停显示操作名)

- **feat 自绘悬停提示**:动作条(竖排 / 横排)、顶部工具条、提交框、工作树、预览座位、输入框状态胶囊里的图标按钮,鼠标停留 120ms 就在指针旁弹出操作名。**竖排动作条(左侧 24px 图标列)的提示卡放在图标右侧**并跟随该行垂直居中——放在下方会盖住下面几个图标,放在左侧又会跑到面板/窗口之外;贴窗口右缘放不下时翻到图标左侧。其余座位(横排动作条、工具条、胶囊、预览)放在按钮下方,下方不够翻到上方,水平夹进取景框;长文案折行(上限 280px)。置灰的动作照样显示,并带上原因(`隐藏 · 当前状态不可用`)。
- **feat 提示卡挂在 `document.body`**:底部工作台声明了 `contain: layout style`,面板内 `position: fixed` 后代的包含块会变成面板(不变量 13);所以卡片是 body 级单例,坐标取自锚点的视口矩形,面板怎么裁都裁不到它。只对**带 `title` 的 `button` / `[role="button"]`** 生效,因此 LineDiff 里那类只有 `aria-label`、走官方 seed Tooltip 的按钮不会叠出两层气泡。
- **feat 不打断操作**:指针在按钮内移动不闪;扫过一排图标只在停留后显示;按住鼠标(拖拽排序、框选、拖分隔条)、滚轮、滚动、缩放、失焦、pointerleave 立即收起;触摸不触发;显示瞬间摘掉原生 `title` 压掉浏览器气泡,收起时还原(若 React 期间重渲染出新 title 则不覆盖)。
- **fix** diff 头部关闭按钮此前只有图标、没有 `title`,补上(复用 `toast.close`,21 门词典无需新增键)。
- **验证**:`npm test` 124/124;`node --check src/client.js`;headless Chromium 载入真实 `src/client.js`(伪造 `__ModuleLoader__` 与 ctx,面板套在 `contain: layout style` 容器里)跑 28 项断言全绿——显示与文案、竖排 rail 图标:卡片在图标右侧 6px 且与该行垂直居中、贴窗口右缘时改放图标左侧、非 rail 按钮仍在下方 +6px、贴底边时向上翻、贴右边缘水平夹取、包含块内仍按视口定位、原生 title 被摘与还原、按钮内移动不闪、禁用按钮带原因、空 title / 无 title 文字按钮不显示、面板外不显示、scroll 收起并还原、拖拽跨按钮不出卡、释放后恢复、dispose 清场,console 零报错。维护者复验:`scripts/ssr-check.mjs` 四项全 OK——最小 document stub 下悬停提示安装器直接 no-op(缺少 body / getElementById / addEventListener 时不抛错);未起隔离实例做真机截图验证(提示层已由上述探针覆盖)。

## v0.24.0 — 2026-11-04

**类型**:feat(拉取/推送分叉可恢复 + 宿主持久拆分)

- **feat 右键「拉取」执行真正的 pull**:当前分支有 upstream 时直接 `git pull --no-rebase`(merge),不再只是 `fetch --prune`;非当前分支保持安全的 refspec fetch;无 upstream 仍只 fetch。
- **feat 默认 pull 改为 merge**:远程与本地分叉但文件不冲突时自动合并并保留双方提交;「拉取(变基)」仍走 rebase,显式 `ff-only` 保留。
- **feat 失败给出可操作提示**:push non-fast-forward / pull diverged / pull conflict / pull dirty 分别映射为 `push-rejected` / `pull-diverged` / `pull-conflict` / `pull-dirty`;横幅先说明怎么解决,`push-rejected` 与 `pull-diverged` 还提供「同步」按钮(先 pull merge、再 push)。21 门词典同步。
- **refactor 宿主半拆分为 `src/host/`**:`src/index.js` 从 2385 行缩为 36 行入口,config / core / git / undo / read / write / repos / commit-message / http 各司其职;`package.json` 的 `files[]` 纳入 `src/host`,冒烟测试改为拼接入口与模块并允许自身相对 import。
- **验证**:`npm test` 124/124;全部宿主模块 `node --check`;`npm pack --dry-run` 包含 9 个 host 模块;集成用例覆盖分叉 merge、落后远端 push 拒绝、同文件冲突与显式 ff-only 分叉。

## v0.23.0 — 2026-11-01

**类型**:feat(内嵌 diff 预览保留分栏 + 兼容下限回落到 0.1.6-alpha.2,#21 / #22)

- **feat 内嵌 diff 预览默认优先**(#22):装了 dsh-better-sidebar 或原生预览座位时,点击文件此前会把 diff 交给外部 tab,面板自带的「左右分栏 / 自动换行」也就跟着消失了。现在默认在 Git 面板内打开(LineDiff 的 split / wrap 两个开关都在),设置卡「面板放置」新增第四个开关「在面板内预览差异」;关掉才恢复 0.22.0 的外部交接链(底座 onOpenDiff → better-sidebar 定向 right → 原生预览座位)。21 门词典同步。
- **feat 兼容下限回落到 `>=0.1.6-alpha.2`**(#21):0.22.0 为了 alpha.2 的模型徽章把门禁抬到了 0.2.2-alpha.2,导致还在 0.2.1-rc.5 的用户无法安装、也就看不到工作树视图。现在宿主字段改为能力探测:模型徽章有数据才显示(没有保持旧外观),工作树视图只调用本地 `git worktree`、不依赖新宿主 API,行配置不可用的旧宿主设置卡显示不可用、内嵌预览保持默认。`engines.dsh`、`dsh.plugin.json` 与 peer 三处同步回落。
- **验证**:123 项测试全绿(内嵌预览开关的字段声明、外部交接门禁、placement 行契约、21 门词典键集);`node --check` 双半通过;`scripts/ssr-check.mjs` 通过;隔离 0.2.2-alpha.2 实例真机验证:设置卡「面板放置」出现第四个开关、默认勾选;双击文件后 diff 落在面板内,LineDiff 顶部有分栏 / 换行两个工具——单侧 diff 保持 unified(与官方 `FileDiff` 的 `split && !oneSided` 一致),双侧文件(`src/client.js`)可切到左右两栏、各 450 行、无 slot error;临时把 row Config 的 `inlineDiff` 注入为 `false` 后,双击文件不再打开内嵌 pane,而是落到右侧栏「Git 预览」,恢复默认后再次落在面板内。该临时实例的宿主配置为只读(设置页提示「当前宿主把配置设为只读」),所以开关的点击写回路径由测试覆盖、未在本实例验证;未在 0.2.1-rc.5 真机复验(本机无该版本实例),宿主能力探测路径由测试覆盖。

## v0.22.0 — 2026-10-30

**类型**:feat(适配 DSH 0.2.2-alpha.2:Git 面板内的工作树视图 + 模型目录徽章)

- **feat 动作条新增「工作树」视图**:沿用现有 Git 面板,不另开第二个标签页;列出主工作树与全部链接工作树——当前 / 主工作树 / 已锁定 / 可清理标记、分支(游离 HEAD 单独标注)、短 HEAD、完整路径。支持新建(新分支或挂载已有分支,新分支可指定起点)、在面板中打开(把面板仓库切到该工作树)、复制路径、移除(必须有确认;有未提交改动时再弹一次强制移除确认;当前 / 主工作树 / 已锁定 / 可清理记录不可移除并说明原因)、清理失效记录(prune)。与官方实验性「变更请求」面板并存,不嵌入官方组件、不在工作树里新建 DSH 会话。
- **feat 模型选择器显示模型徽章**:AI 写提交信息旁的模型下拉现在渲染服务商目录里的 listing 徽章(如「推荐」「新」),位置与官方 ModelSelect 一致——触发钮在模型名前、菜单行在模型名后;按当前界面语言解析徽章文案(完整 tag → 主语言 → 英文),tone 映射 neutral / info / success / warning,未知 tone 回退 neutral;没有徽章的模型外观与旧版一致。
- **chore 兼容下限抬到 `>=0.2.2-alpha.2`**:`engines.dsh`、`dsh.plugin.json` 与 `@deepseek-ai/dsh` peer 三处同步;本版跟随 alpha.2 的会话行尾座位与模型徽章字段。
- **验证**:123 项测试全绿(新增:工作树新建 / 挂载 / 路径含空格 / 路径已存在 / 非法分支 / confirm / 当前 / 主工作树 / 锁定 / 脏工作区强制移除 / prune;模型徽章本地化与两处渲染;词典键集 21 门)。`scripts/ssr-check.mjs` 通过;布局探针在 1600→380 共 11 档宽度全部无裁切、无 pageerror;隔离 0.2.2-alpha.2 实例(mock 模型)真机验证:Git 标签页正常渲染,工作树新建 / 打开 / 复制路径 / 脏工作区二次确认移除 / 清理失效记录全部通过,顶栏仓库菜单能列出链接工作树并切回主工作树;mock 目录没有徽章数据,模型下拉保持无徽章外观、无回归。

## v0.21.2 — 2026-10-29

**类型**:fix(分支树与变更视图的顺手度:分支名让位、菜单前置、选中保色、跨座位即时刷新、视图模式记住)

- **fix 分支名不再被上游目标挤掉**(用户反馈):本地 / HEAD 分支行右侧那截「→ origin/…」行内小字已移除——它固定占着最多 180px,长分支名因此很早就被省略号切掉。现在分支名独占整行剩余宽度,超长才省略;绑定关系仍保留在行的悬停提示里(「分支名 → 上游」),需要时一看就有。远程 / 标签行不受影响(它们本来就不显示这截)。
- **fix 本地分支右键菜单更顺手**:「拉取」「推送」从「删除」之后提到第二、第三位(紧跟「签出」)——这两个才算高频操作,之前要滚过重命名 / 删除才点到。远程 / 标签行保持原顺序(它们的菜单是 ref 操作,不是工作区操作)。
- **fix「更新(Fetch)」改叫「拉取」**:21 门词典同步,不再夹带英文括注。
- **fix 当前签出的 HEAD 行选中后不再洗白**(用户反馈):HEAD 行本身是琥珀色,而通用的选中规则会把文字重置成主文字色(浅色主题近黑、深色主题纯白),于是「选中哪条」和「哪条是当前分支」互相盖掉。现在选中的 HEAD 行保持琥珀色,选中框只框不染色;深色主题下选中底色也从 58/42 的 charcoal 混合改为半透明黑(rgba(0,0,0,.55))——不再在背景图上泛出一圈亮框,壁纸照样透出来,黄字对比也足够。
- **fix 换分支 / 换仓库后各座位即时同步**(用户反馈):输入框 Git 状态条与 Git 面板是两棵 React 树,此前一边切了分支,另一边要等 30 秒轮询才更新。现在通知带上来路:面板里每次写动作成功(签出、提交、暂存、拉取……)都会广播,输入框立刻拉新 summary;输入框切分支同样即时推面板;做出动作的一侧跳过自己的回显,不会重复刷新。
- **fix「按目录」视图模式会被记住**(用户反馈):变更视图的「平铺 / 按目录」此前只是组件内 state,切仓库、切会话或重开面板就回落平铺。现在它有独立的 localStorage home(键 `dsh-ide-git.groupBy.v1`),挂载时读回;面板与「⋯」菜单共用同一个持久化写入器,无论从哪点都记得住。
- **说明**:菜单项里的「拉取」执行的是 `git fetch --prune`(只取远程更新、不合并到工作区);要合并仍走工具条 / 更多菜单里的「拉取(Pull)」。
- **验证**:120 项测试全绿(新增:行内 upstream 元素与样式清零、悬停 title 仍带上游、label 保持省略、本地菜单前置顺序、远程 / 标签尾部顺序不变、zh 文案与 21 门计数;HEAD 选中保色与深色主题半透明黑选中框、通知来源与双向跳过、面板跟随条件;视图模式的 localStorage 键、惰性初始化与共享写入器)。

## v0.21.1 — 2026-10-29

**类型**:fix(局域网 HTTP 直连:Git 面板误报 HTTP 405 / 403,#20)

- **fix 非回环纯 HTTP 页面不再被自己的宿主拒绝**([#20](https://github.com/KannaKuron/dsh-ide-git/issues/20) by @jihaiqiang):信任判据此前只认浏览器发送的 Sec-Fetch-Site;但局域网 IP + 纯 HTTP 属于非安全上下文,Chrome/Edge/Firefox 在那里**完全不发** Sec-Fetch-* 头,页面自己的同源请求被判 403。客户端按设计回退 `/remote` 配对代理,未安装 remote-web-ui 时该路径落到 SPA 静态 fallback(405 + 空体),于是面板最终显示误导性的「HTTP 405」而不是真实原因。
- **fix 同源 Origin / Referer 兜底**:Sec-Fetch 判据之后新增同源比较——`Origin` / `Referer` 是浏览器自己写下的 forbidden header,页面脚本无法伪造;跨站页面发来的永远是攻击者自己的 origin,比对 `Host` 仍然能挡住 CSRF。Host 未带端口时同时接受 http(80)/ https(443)两个协议默认端口。403 的 message 也从裸「forbidden」改成可操作说明(非回环请求必须同源打开,或经配对代理)。
- **fix `/remote` 回退只采纳 JSON 应答**:此前只要代理返回的不是 401/403 就切到远程通道,405 空体因此被当成代理成功、盖掉原始拒绝;现在先用 clone 探测能否解析出 JSON 对象,空体 / HTML fallback 一律丢弃并保留原始 403 语义。
- **说明**:边界没有放宽——没有同源信号的裸请求、跨站 Origin / Referer、opaque「null」origin、端口不同的 origin 依旧全部 403;回环地址的信任规则不变。
- **验证**:120 项测试全绿(新增防回归:LAN 同源 Origin 通过、同源 Referer 通过、隐式端口按 http/https 归一、跨站 origin/referer/null origin/端口不符全部 403;answersJson 只认 JSON 对象、空体与 HTML fallback 不翻转 sticky 通道,旧的「非 auth 应答即切换」断言随之收紧)。真机局域网实例:curl 三态实测——无 Origin 403(新文案)、同源 Origin 200、跨站 Origin 403,`/remote` 仍 405 空体但客户端不再采纳;Chrome 从 `http://192.168.100.100:3099` 页面内直接调用插件 API 返回 200(Git 数据正常),说明浏览器真实发出的同源信号被判据接受。

## v0.21.0 — 2026-10-27

**类型**:feat(AI 提交信息:面板内模型/思考选择 + 全新会话自动兜底,#19)

- **feat「AI 写提交信息」旁新增模型选择器**([#19](https://github.com/KannaKuron/dsh-ide-git/issues/19) by @huangmiuXyz):按钮右侧新增入口,点开是与输入框一致的两级菜单——「模型」按服务商分组列出全部可用模型,「思考」列出当前模型的推理档位(模型没有服务商默认档时给「跟随默认」项)。选择写入的就是**会话本身的模型路由**:输入框、`/model` 命令与面板三处永远一致,不会出现「面板选了 A、输入框还是 B」;悬停触发钮可看完整的「服务商/模型 · 档位」。
- **feat 全新会话不再报 no-route**:此前没在会话里选过模型时,AI 写提交信息直接失败(`[no-route] this session has no model route yet`);现在宿主自动落到本机可用的第一个服务商×模型,响应以 `fallback` 标记来路,按钮在新会话开箱即用。宿主一个可用模型都没有时,仍以 `no-models` 拒绝并说明下一步。设置卡里显式配置的模型/思考保持最高优先,不受兜底影响。
- **说明**:模型目录来自官方 model-directories 服务(与输入框同一数据源),不是插件私有的第二套目录;宿主过旧或会话尚未初始化模型绑定时选择器自动隐藏,不影响 AI 写提交信息本身(走兜底)。
- **验证**:120 项测试全绿(新增防回归:host 兜底动词、`no-models` 拒绝与旧 no-route 文案清零;picker 双渲染变体挂载、目录解析、订阅、select 通道、两级菜单与「跟随默认」行、捕获态外点关闭、触发钮/菜单/错误样式;六新键 × 21 门词典);真机隔离实例全链路验证——目录经 `ctx.inject(['modelDirectories'])` 软注入(cordis 拒绝未声明的属性直读,渲染期直读会炸掉整个会话视图 slot),快照/订阅走 `directory.store`;两级菜单选模型/档位即时生效且输入框同源,新会话 AI 写提交信息带 fallback 路由真实发出(不再 no-route)。

## v0.20.0 — 2026-10-24

**类型**:feat(上游管理:绑定 / 解除 / 从远程建本地跟踪分支,#18)

- **feat 分支右键直接管理上游**([#18](https://github.com/KannaKuron/dsh-ide-git/issues/18) by @ActionX):本地分支右键新增「设置上游…」——二级菜单列出全部远程分支、当前绑定项带选中标记,选谁就绑谁(git branch --set-upstream-to);绑定了上游的分支同时出现「取消上游」(git branch --unset-upstream)。此前改上游只能靠「发布分支」或命令行。
- **feat 树里一眼看到绑定关系**:本地分支行的分支名右侧新增淡色小字「→ origin/main」,不用悬停提示就能看清每条分支跟的是谁;超长自动省略,不影响右侧的 ↑↓ 徽章。
- **feat 从远程分支一键建本地跟踪分支**:远程分支右键的「从该分支新建分支」升级为「创建本地分支…」——对话框预填去远程前缀的名字,确认后 checkout -b --track 一步建好并绑定上游,不再需要「先建分支再发布」两步。
- **feat ⋯菜单管理当前分支上游**:「分支」子菜单在「发布分支」后新增「设置当前分支上游…」「取消当前分支上游」,不选中任何分支也能改当前分支的绑定;未绑定/无远程分支时相应项置灰并说明原因。
- **说明**:issue 第 4 条(管理 push.default / branch.<name>.merge / remote.pushDefault 等全局配置)不做——这些是用户级 git 配置,插件只操作仓库本身,不碰用户配置层;左侧竖排工具条不加按钮——上游管理是低频配置操作,且必然伴随二级选择,与分支右键完全同构,一级动作位留给高频操作。
- **验证**:119 项测试全绿(新增防回归:host 两个 git 动词与 checkout --track 接线、branch-upstream 属写方法白名单;client 行菜单三项、more 菜单两项与置灰条件、点击时才构建远程子菜单、当前绑定高亮、对话框预填与 --track、树行内 upstream 小字与限宽样式;六新键 × 21 门词典)。

## v0.19.13 — 2026-10-23

**类型**:feat(输入框状态条:仓库名/分支名加长显示,超长悬停滚动)

- **feat 名称显示上限 150px → 260px**:输入框 Git 状态条里的仓库名与分支名此前超过 150px 就截断省略,长分支名(如 `feature/商城后台迭代-2.x`)几乎看不到尾部;现在上限放宽到 260px,大多数分支名完整直出。
- **feat 超长部分悬停滚动查看**:仍放不下的名字,鼠标悬停上去即从左到右无缝滚动展示全文,移开即停回开头;不悬停时保持静止省略号。滚动速度按文本宽度计算(恒定像素速度),刚超一点的名字不会慢吞吞爬完;短名字完全不走滚动逻辑(渲染后实测溢出才切换结构),外观与行为和旧版一致。滚动文本右缘带渐隐淡出,提示下方还有内容;仓库与分支两个标签同享该行为。
- **验证**:118 项测试全绿(新增防回归:260px 上限、两个标签均走滚动组件、溢出按真实 DOM 测量、被替换/卸载的节点不再重测、webfont 落地后复测一次、滚动动画只存在于 :hover 规则、关键帧位移半程保证无缝循环、速度常量与时长按宽度折算、渐隐遮罩与接缝间距配套)。

## v0.19.12 — 2026-10-21

**类型**:feat(输入框 Git 状态条徽章:文件增删 + 行数综合显示)

- **feat 徽章综合显示「文件数 + 行数」**:状态条未提交徽章从单纯一个「±N(文件数)」升级为「±3 +2 −1 +128 −24」——±3 仍是变更文件总数;其后的绿色小字「+2」与红色小字「−1」分别统计**新增 / 删除的文件个数**(按 git 状态字母:新增含未跟踪文件,重命名与冲突计入修改、不计入增删);行徽章「+128 −24」是未提交改动的**行数增删合计**(绿/红,与文件小字拉开一档字号)。全部为 0 的段自动隐藏:纯修改文件时外观与旧版完全一致。
- **feat 悬停标题拼成一句话**:「未提交变更数 · 新增 2 · 删除 1 个文件 · +128 −24 行」,行数还没拉到时自动省略尾段。文案覆盖全部 21 门语言。
- **feat 行数按需懒拉,常驻开销几乎为零**:大脏工作区上 numstat 是最贵的一步(v0.19.0 专门为此做过两阶段设计),所以 30 秒轻轮询保持原样(不含行数),行数只在「变更集路径/状态变化、HEAD 变化」或 90 秒慢地板到点时才拉一次宿主现成的只读 stats 接口;干净树直接置零、完全不碰 numstat;拉取失败静默,下轮再试;行数带仓库标记,切换仓库后旧数字不会串仓显示。
- **验证**:117 项测试全绿(新增防回归:文件增删/行数合计/指纹三个纯函数单测——A 与未跟踪计新增、D 计删除、二态路径不重复计数、二进制行零贡献、顺序无关指纹对路径/状态/HEAD 敏感;接线断言:±chip 内嵌小字、行徽章带仓库根标记、懒拉指纹条件、干净树零调用、21 门双新键)。

## v0.19.11 — 2026-10-21

**类型**:fix(变更树目录链每级铺完整路径,改为 JetBrains 式链压缩)

- **fix 目录行不再逐级重复完整路径**:按目录分组时,单链目录(一路只有一个子目录、自己没有文件)会在**每一层**合并成一个节点(如 `java/cn/com/pxwk/base`),只在分支点(如同时有 java 与 resources 的 `src/main`)才分层——此前压缩只发生在顶层,第二层起每级都把从仓库根开始的完整路径铺成一行,深包结构下根本没法看(用户截图:`walk-manager-modules/walk-base/src/main/java/cn/com/pxwk/base/controller` 叠了七层)。
- **fix 目录行标签改为「相对父节点」的链段**:压缩节点只显示它在父节点之下新增的段,与 IDE 提交树(提交窗口)的显示惯例一致;展开/折叠记忆键仍用完整路径,折叠状态不受改名影响;「全部折叠」遍历与渲染同源(同一 compressed 树),折叠落点与显示完全一致。
- **验证**:116 项测试全绿(新增防回归:树压缩纯函数单测——顶层链断在分支点、孙层自压缩(domain/vo)、count 走整棵子树、折叠 id 枚举与渲染同树;渲染器相对标签/递归传父链长度接线断言)。

## v0.19.10 — 2026-10-20

**类型**:fix(#17 浮动 Git 面板白屏并报 React #185)

- **fix 修复 Git 面板在浮动窗格(独立窗口)里整片空白**([#17](https://github.com/KannaKuron/dsh-ide-git/issues/17) by @huangmiuXyz):面板布局依赖三个「每次渲染都重测一遍」的测量逻辑(窗格尺寸/沉浸会话判定/浮动归属),正常情况下测量值不变就原地不动;但在桌面端把 Git 拖成独立浮动窗口的瞬间,窗口创建过程中的几何与测量互相追赶,测量结果每轮都不同,状态更新嵌套刷新,触发 React 的最大更新深度保护(报错 Minified React error #185),宿主随即把这个槽位整个卸载,于是整片空白。现在这三个测量点都装了「嵌套熔断」:40 毫秒内同帧连续刷新超过 6 次即判定为循环并暂停测量一轮,合法的连续变化(拖拽分隔条、连续调窗)每 40 毫秒也有充足配额,不受影响——最坏情况只是某一帧的窗格比例冻结一下,不会再白屏。报错者的环境无法在本地完整复现(桌面浮动窗专属),本修复从报错栈定位的链条逐环封死,已通过 115 项回归与真机停靠/浮动验证。

## v0.19.9 — 2026-10-19

**类型**:feat(远程分支按路径折叠,与本地对称)+ fix(#16 追加:分隔条拖拽卡顿)

- **feat 远程分支树按路径分组折叠**:本地分支早已按 feature/、fix/ 前缀折叠,远程分支却一直平铺;现在远程节用同一棵树,单远程仓库还会剥掉 origin/ 前缀,origin/feature/x 直接落在 feature 组里,与本地视觉对称。多远程(remote 名不一致)或混有裸名时保守地保留全名分组;折叠状态按 remote/ 命名空间记忆,与本地互不干扰;框选、Shift 范围与 Ctrl+A 的行序镜像同步走同一棵树。
- **fix 不再显示不可操作的「裸 remote」条目**:git 对 refs/remotes/<remote>/HEAD(指向远程默认分支的符号指针)的 refname:short 会折叠成裸 remote 名,它既不可 checkout 也会让上面的前缀剥离失效;宿主现在把这类 ref 在列出前过滤掉(VS Code 等同样不显示)。
- **fix 拖动面板分隔条「一开始很顺,突然就拖不动了」**([#16](https://github.com/KannaKuron/dsh-ide-git/issues/16) 追加评论 by @huangmiuXyz):pointermove 事件到达频率高于屏幕帧率,而旧实现每收到一个事件就同步量一次布局(getBoundingClientRect 强制 reflow)再写两次状态——事件堆积时布局争用,拖拽表现成黏在鼠标上。现在最新位置先落 ref,每帧用一次 requestAnimationFrame 交给钳制逻辑,松手时先冲刷落下的值再结束手势(手势不会停在旧尺寸上);键盘微调路径保持同步。
- **收敛 切换页签时的布局跳动**:面板首量从 paint 后提前到 paint 前(布局期 effect)——挂载首帧直接呈现实测布局,回退布局与实测布局不再先后各画一帧;低帧率录屏里两次可见布局会被读成一次「高度动画」,这也是 [#16](https://github.com/KannaKuron/dsh-ide-git/issues/16) 附带动图中切换页签时高度渐变的候选来源之一。宿主侧经查无页签切换动画;若升级后仍能观察到,欢迎补充窗口形态(竖排/横排/浮动面板)等信息。
- **验证**:115 项测试全绿(新增:strip 纯函数单测——单远程剥、混合/裸名/空列表不剥;分组渲染与选择镜像接线断言;host 过滤断言);拖拽真机采样——指针 30 步 ×5px 拖动,变更面板宽度 291→442(恰好指针位移)逐帧连续无回弹;挂载首帧高度采样无中间布局;零 pageerror。

## v0.19.8 — 2026-10-19

**类型**:fix(「Git 预览」split + wrap 同开白屏)

- **fix 左右对比与自动换行同时开启后预览整块空白**(修复 [#16](https://github.com/KannaKuron/dsh-ide-git/issues/16) by @huangmiuXyz):换行分支用逐行计数(hunkRows)的行数迭代,却拿配对压缩后(splitRows)的数组去索引——只要 hunk 里有任意一对删除/新增被并排配对(1 删 1 增、4 删 4 增都会),索引必然越界,SplitLine 读到 undefined 抛 TypeError;预览外层没有错误边界,异常冒到宿主把整个「Git 预览」页签卸载成白板,而 split/wrap 偏好存在 localStorage 里,重开页面还是同一个崩法。现在换行分支的行源与渲染走同一个 switch 派生(split 渲染配对行本身,unified 渲染逐行),不再跨数组索引;另给预览正文包了一层模块级 RenderBoundary——今后任何渲染异常都收敛为一行本地化提示与控制台诊断,不再整块无响应。
- **验证**:114 项测试全绿(新增防回归:换行分支行源必须与迭代同源、用真实 hunkRows/splitRows 在 1删1增 上复现旧越界场景、RenderBoundary 存在且包住 LineDiff、21 门词典 preview.boundary 键集对齐);隔离实例真机 split+wrap 叠加渲染见仓库记录。

## v0.19.7 — 2026-10-18

**类型**:fix(两个社区贡献:设置开关写不进去 + 暗色主题弹层白底)

- **fix 「输入框 Git 状态」开关写不进去**(合入 [@jiangchengbei 的 #14](https://github.com/KannaKuron/dsh-ide-git/pull/14)):设置 → Git 工具窗口 → 面板放置,取消勾选「输入框 Git 状态」后提示「设置没写进去,已退回原状态;请重试」,开关弹回。原因是 v0.19.0 只加了客户端开关,没有在宿主 railConfigSchema 里声明 composerStatus,宿主拒绝写入未声明为 volatile 的行配置字段(Config field "composerStatus" is not volatile)。修复与 conversationTab / immersive 同一契约;并新增测试守卫:设置卡片写的每个字段都必须在宿主 schema 声明,防止再犯。
- **fix 面板放置三行开关点文字标签失效**(同 #14):三行开关的取反表达式把取反放在了最后一个操作数上((cond ? a : b) !== true 的写法在 intent 已有值时变成双重取反),点开关本体有效、点文字标签会静默写回原值。现统一收敛到 placementTarget 一个 helper,取反作用在整个值上;测试断言该优先级陷阱不得回归。
- **fix 暗色主题下弹层白底浅字**(修复 [#15](https://github.com/KannaKuron/dsh-ide-git/issues/15) by @SherUnlocked-4869):输入框 Git 胶囊的分支弹层与文件选择动作条在暗色主题下白底浅字、对比度仅 1.13:1。根因是 v0.19.1 为透明主题防击穿把浮层背景别名钉死到了「亮色 static 白」——static 色阶不随主题变,暗色的正确实色本该是官方暗色块的来源(bluish-875/850)。现在亮色保持原状,暗色由 body[data-ds-dark-theme] 覆盖规则改钉暗色实色;透明主题(any-background)的磨砂通道 --dsh-any-op-menu-cordis 优先级不变,壁纸环境观感零变化。实测对比度:亮 18.90:1(不变)、暗 13.34:1(原 1.13:1)、any-bg 半透明通道照常。
- **验证**:113 项测试全绿 + SSR 4 项全过;PR #14 在独立 worktree 实测 113+SSR 全绿后合入;暗色弹层用「官方 design-platform.css + 插件规则」实测对比度验证。
**类型**:fix(diff 正文与提交流水字号跟随宿主字体设置)

- **代码内容面接官方 code delta**:diff 正文 `.dig-diff`、宿主 DiffBlock 容器 `.dig-diff-card`(均 12px 基准)、git 命令输出 `.dig-gitlog-pre`(11px 基准)、变更列表 ± 计数 `.dig-lf-itemCounts/.dig-lf-counts`(12px 基准,等宽 `--ds-font-family-code`)接 `--dsh-code-font-delta`(官方变量 = 代码字号设置值 − 11px)——用户调大「设置 → 字体大小 → 代码」后同步放大。
- **meta 面接 secondary delta**:提交时间 `.dig-gitlog-at`(11px 基准)接 `--dsh-content-font-delta-secondary`(官方派生变量 = 正文设置 − 1px 再钳制),跟随正文字号而非代码字号。
- **其余固定字号不动**(文件树、badge、右键菜单、设置卡 chrome 的 10–13px):与官方 ui-deliverables(ReviewTab/FileDiff/ChangedFiles/PresentRow)固定字号零 delta 的现状一致,保持「IDE 面板固定、内容面跟随」的边界;此前 `.dig-cs-pill`(v0.19.3)已是先例。
- 验证:113 项测试全绿(smoke + api + graph + repos);CSS_TEXT 内 calc 字号引用 5 处(code ×4、secondary ×1)、半像素残留 0;真机双端验证待用户复验(改后默认字号设置下视觉无变化,调大后生效)。

## v0.19.5 — 2026-10-18

**类型**:fix(选中与悬浮高亮按亮暗主题分别给中性灰,透明壁纸上不再发白)

- **fix 选中色发白**:此前选中高亮把行内文字色混进了背景,暗色主题下文字接近白色,混出的高亮在明亮壁纸上整行发白。现在改为混入「主题感知的中性灰」——亮色主题混宿主的浅灰(与官方亮色高亮实色同调),暗色主题混炭灰(与官方暗色高亮实色同调),经宿主的暗色主题开关自动切换;选中在两种主题下都读作「灰色」,不再发白。
- **兼容透明/磨砂主题**:保留透明度下限混合结构——高亮的 58% 仍取自宿主交互色令牌,背景插件(any-background 等)对令牌的改色、透明与磨砂照样生效,壁纸从选中行下透出,同时 42% 不透明灰保底让选中永远可辨。实测:暗色 + 壁纸插件下选中行呈深灰半透明(rgb 75,75,77 / 54%),亮色下呈浅灰半透明,悬浮保持官方同款薄纱。
- **验证**:113 项测试全绿 + SSR 4 项全过;隔离实例(any-background + 用户壁纸配置)真机采样三种环境选中色,亮/暗/壁纸三态均为中性灰且 alpha 跟随主题令牌,零 pageerror。

## v0.19.4 — 2026-10-18

**类型**:fix(三列表选中互斥且不再被"回声"误清 + 空白点击清除扩展到全部列表 + 选中色加深)

- **fix 选中不再被"回声"误清**:此前在提交历史点选一条提交、或在变更列表点选一个文件后,选中会在一瞬后被静默清掉——分支树的选中镜像上报把"被别的列表清空"也当成了自己的手势,反向触发了一次全局清除。现在只有用户真实手势(点行、框选、空白点击)会上报,响应式清空不再层层反弹;点一处选中、其余两处立即让位,且保持稳定不再丢。
- **feat 空白点击清除扩展**:在分支树、提交历史、变更列表任意一列的空白处单击,清除全部三列的选中状态("选中跟着最后一次手势走");点在行上则照常切换选中。
- **fix 选中色加深且永不失明**:选中行背景改为跟随宿主主题交互色并做透明度保底(color-mix 42% 下限)——在装了透明主题(如 any-background)的工作区里选中依然清晰可辨。
- **验证**:113 项测试全绿 + SSR 4 项全过;隔离实例真机:点选分支→提交→变更三向互斥均即时让位且 400ms 后保持、三列空白点击全清、树框选 2 行后点提交互斥正常、选中色实测 alpha 0.48 高于保底线,零 pageerror。

## v0.19.3 — 2026-10-18

**类型**:feat(三个列表统一框选 + 双击分支浏览历史 + 无限滚动 + 「我」过滤)

- **feat 框选覆盖全部三个列表**:提交历史、分支树、变更列表都支持按住左键拖出选框批量选中(此前只有变更列表可以,且起点有偏移、选框右下角跟不上鼠标)。三列表统一为同一套框选手势:起点即指即选、选框精确跟随鼠标、分支树不规则行高也逐行精确命中;拖到列表边缘自动滚动,拖完不会误触单行点击。
- **feat 右键菜单点空白立即关闭**:此前菜单外按下鼠标(尤其在列表空白处)菜单不消失,现在一按就关。
- **feat 双击分支浏览该分支历史**:双击分支树任意分支(包括 HEAD 行)直接把提交历史切到该分支,不再强制 checkout;再双击别的分支随时切走,HEAD 行双击回到当前分支。
- **feat 合并点智能定位**:从分支 A 浏览到分支 B 时,若两分支有过合并关系,历史自动定位到最近一次「B 合并进 A」的合并提交——像 IDEA 一样,双击两个分支就能核对它们最后一次交汇点;没有合并关系则不跳。
- **feat 无限滚动加载历史**:滚动到底(切换升序后是滚动到顶)自动加载下一页提交,不用再点「加载更多」;「加载更多」按钮在升序时移到列表顶部,点击仍然可用;加载进行中滚动不丢事件,合并点定位需要的页会自动续载。
- **feat 历史筛选新增「我」**:作者下拉里出现「我 (用户名)」一项,一键过滤自己的提交。
- **验证**:113 项测试全绿 + SSR 4 项全过;隔离实例真机:三列表拖框选行数精确、双击分支切历史、合并点自动定位到视口内、无限滚动 120→144 行自动续载、升序按钮置顶即续载、右键菜单空白关闭,零 pageerror。

## v0.19.2 — 2026-10-18

**类型**:fix(仓库下拉不再显示完整路径——按目录名重命名过的 clone 也能对上仓库真名)

- **fix 仓库下拉直接显示仓库名**:每一项改为「仓库名为主行(origin 远程 URL 基名,回退目录名)+ 单级目录名小字副行」——同一仓库 clone 了多份(目录名不同)时靠小字目录名区分;目录名与仓库名一致时只有一行,不重复;完整路径移到悬停提示里。
- **说明**:宿主 `repos` 扫描在既有的一次逐仓库本地 git 读取里顺带产出 origin 基名(与分支读取同一批、共用同一份 15 秒缓存),面板首拉即得;旧缓存数据自动回退目录名,无需迁移。
- **验证**:113 项测试全绿(api 测试新增「扫描行携带 origin URL 基名」断言)+ SSR 4 项全过;隔离实例真机:同仓库双 clone 菜单两行同名仓库 + 不同目录小字、clone 后目录改名仍显示 origin 真名、零 pageerror。

## v0.19.1 — 2026-10-18

**类型**:fix(状态条/选择条三组体验修复 + 透明皮肤下的可读性加固——当天真机反馈一批清)

- **fix 输入框状态条切换不闪(重要)**:同工作区切会话状态条会闪一下、跨工作区切换整条消失再重现——现在状态条挂载/切换时**先用面板预热缓存即时落位**(仓库/分支/计数第一帧就有,来自会话切换预热的同一份 keep-warm 缓存,stale-while-revalidate:先渲染缓存、后台静默复核、结果merge写回),组件在两次切换之间常驻不卸载,「秒切只变文字」。真机双向切换 40 次采样零空窗。
- **fix 状态条显示真实仓库名**:此前显示目录名,clone 后改过文件夹名就对不上(Windows 反斜杠路径还切不开)。现在仓库名优先取 `git remote get-url origin` 的 URL 基名(去 `.git` 尾、兼容反斜杠),无 remote 时回退目录名;仓库下拉菜单同样改用基名。
- **fix 选择条不再遮挡列表(重设计)**:勾选变更文件后出现的「已选 N 项」操作条原先是浮在列表顶上的绝对定位,直接压住「变更/未跟踪」组头,透明皮肤下背景还透字。重设计为**列表与提交框之间的浮岛**(文档流内,首次出现只收视口底沿、列表内容不滚动,0.18.3 的双击精度语义保持),配边框/圆角/阴影成为独立卡片;面板形态同样生效。
- **fix 状态条菜单三连**:菜单改为**向上弹出**(不再被屏幕下缘裁掉);路径行颜色从 label-dimmed 提到 label-tertiary(透明皮肤下不再淡到看不清);菜单挂进宿主磨砂通道(data-cordis-panel),背景透明度与输入框同步。
- **fix 透明皮肤(any-background)下的背景击穿**:any-background 会把会话座位上的三个 alias 背景变量重声明成它自己的轨迹层变量——该功能未开启时变量不存在,声明「计算期无效」,而 CSS 变量的 fallback 救不了这种情况,导致选择条/状态条菜单整条背景变透明(文字叠文字)。现在两处浮层在自身规则里用官方 static token 恢复 alias(any-bg 配置了透明度时仍优先跟随它的透明色),任何注入时序下都是不透明实底;状态条面板打开时的缓存种子也补了逐字段判空(此前部分缓存会种出 undefined 击穿面板渲染)。
- **验证**:113 项测试全绿 + SSR 4 项全过;隔离实例 + any-background 真机:菜单向上弹、背景实底白、配置透明度后即时同步、选择条 static 不遮组头、双会话切换 40 采样零空窗、零 pageerror。

## v0.19.0 — 2026-10-18

**类型**:feat(输入框 Git 状态条 + 会话切换预热——两条体验线一起落地)

- **feat 输入框 Git 状态条(重要)**:输入框工具条(「完全权限」右侧的宿主 `conversation.input.left` 槽)新增 Git 状态胶囊——仓库基名 + 当前分支 + 三个着色计数:**±N 未提交变更(琥珀)**、**↓N 可拉取(蓝)**、**↑N 待推送(绿)**,颜色用 dsh 状态 token 随主题。仓库与分支都是下拉:**单仓库工作区仓库钮禁用、只能切分支**(用户原话的语义),多仓库(容器工作区)两边都能切;分支下拉列出本地分支(带 ahead/behind 小计数),被其他 worktree 占用的分支禁用;签出走宿主 `checkout`(confirm: true,守卫不绕过),git 拒绝(如未提交修改冲突)时在胶囊旁以错误角标如实提示。**与 Git 面板双向联动**:胶囊切仓库/分支 → 面板立刻跟随(模块级 store + rememberRepo(sessionId) 持久化,「输入框切了仓库、点开面板就是新仓库」);面板里切仓库 → 胶囊同样跟随。面板没开时胶囊自己 30s 轮询 summary(`stats:false`),不吃面板的 12s 轮询。
- **feat 会话切换预热**:点击工作区会话的那一刻就预加载 Git 首屏数据——订阅 `sessions.list` + 逐会话 `retainInfo`(与宿主 ui-session 判定主视图同款:`retainedBy.mainView > 0`;本地 retain 变化不走 list 通知,单订阅 list 永远收不到切换,这正是要逐会话订阅的原因),防抖 300ms 后按面板首屏同款读序(repos → 选仓库 → summary + branches + log 第一页)写入既有 first-paint 缓存。之后点开 Git 面板直接命中缓存秒开(真机 62–93ms 出全 chrome),挂载刷新照旧静默复核;缓存热的工作区重复切换零请求。只读路由、全程静默、代际守卫丢弃迟到结果;宿主没有 sessions 服务则整段不挂载。
- **feat 设置开关**:设置卡「面板放置」分组新增「输入框 Git 状态」开关,默认开启,实时生效(与对话区标签页开关同一套乐观写 + 实时订阅)。
- **i18n**:新增 10 个文案键 × 21 门语言(ZH/EN + 19 门 LOCALES),冒烟测试键集比对通过。
- **验证**:113 项测试全绿;SSR 自检 4 项全过(修复了一处 hooks 依赖 TDZ——订阅 effect 依赖 pickRepo/refresh,必须声明在其后,不变量 12);干净实例真机:胶囊挂载与尺寸、单/多仓库按钮态、分支菜单、签出成功与 git 拒绝错误角标、仓库切换后胶囊与面板同步落位、预热 4 请求齐发、热缓存短路零请求、零 pageerror。

## v0.18.7 — 2026-10-16

**类型**:fix(面板外的提交现在会自己出现在历史里——12 秒轮询只扫变更列表的盲区)

- **fix 外部提交/切分支不再需要手动刷新**:12 秒自动轮询此前只刷新变更列表(summary),提交历史和分支树完全不参与——在**终端里** commit 或 checkout 之后,面板历史永远停在旧内容,除非手动点刷新(用户:「我提交了新 commit,结果这下面还是显示的旧的,是没钩子触发吗」)。现在宿主 summary 每次都带上 HEAD 哈希与分支名,轮询发现这个签名变了(= 面板外有人动了仓库)就自动补拉分支树与历史第一页;面板内自己的操作(commit / pull / checkout…)本来就全量刷新并同步记录签名,不会多刷一轮。仓库切换会重置签名基线,不把换仓库误判成外部操作。
- **说明(无自动 fetch)**:用户同时问「有没有循环一分钟 fetch 远程」——没有,也不会有:12 秒轮询全部是本地 git 调用(status / rev-parse 级别),网络 fetch 仍然只在手动点刷新按钮或抓取按钮时发生;远端有没有新提交,依旧以手动刷新为准。
- **验证**:端到端探针新增「外部空提交 ≤22 秒自动出现在历史」断言(共 47 项)真机 ALL OK;api 测试补 `summary.head` 字段断言(62 项全绿)。

## v0.18.6 — 2026-10-16

**类型**:fix(「按目录」从平铺并列组头改成真正的目录树——当天真机反馈)

- **fix 变更「按目录」树状化(重要)**:0.18.5 的目录分组只是给每个**完整目录路径**一个组头,`pkg/service` 与 `pkg/service/impl` 各占一行并列组头,共享前缀完全不可见(用户:「你这哪里是树状图,明明是同一个文件夹,但没在同一个树下」)。现在文件按路径段插入**真正的树**,组头递归嵌套、逐层缩进(组头与文件行都随深度内联缩进 12px/层),组内子文件夹在前、文件在后;**无直接文件且只有一个子目录的文件夹压缩成单个组头**(`a/b/c` 一行,VS Code 源控树语义),分叉处才展开层级;仓库根的文件归入本地化的「(根目录)」组头置顶。折叠状态按压缩后的完整路径记;「全部折叠」改用与渲染器同一个树构建器收集节点 id,压缩节点折叠位置与渲染一致。
- **验证**:端到端探针扩到 **46 项断言**(树形四连:单链压缩 `src→src/ui`、分叉保持两层 `docs→docs/guide`、深链合并 `lib/deep/nested` 单头、行缩进 26px/38px 两档;demo 仓库补 `lib/deep/nested/leaf.js` 与 `docs/guide/intro.md` 两个结构样本),干净实例真机 ALL OK;62 项测试全绿。

## v0.18.5 — 2026-10-16

**类型**:feat + fix(动作条感知分支选中、选中高亮、收藏星、目录树四连——真机反馈)

- **feat 动作条按钮感知分支选中(重要)**:分支树没有选中时,顶部动作条维持原行为(作用于**当前签出分支**);一旦选中了分支,拉取 / 抓取 / 推送 / 签出 / 删除 / 收藏六个按钮改为对**选中的分支**批量操作,按钮标题同步显示「拉取选中的 N 个分支」等(此前用户单选 main 点「拉取」毫无反应——按钮只认当前分支)。非当前分支的「拉取」不是 `git pull`(会把远端合进当前分支!),而是新增的宿主 `fetch` refspec 支持(`git fetch origin name:name` 只快进本地分支,非快进会被 git 拒绝,安全);推送多条走一次确认对话框列出全部分支名。
- **fix 选中高亮终于可见**:分支树 / 变更列表 / 提交历史的选中行此前背景色与 hover 完全相同,多选了什么根本看不出来。现在选中行统一加 2px 品牌色左侧描边(inset box-shadow)+ 主文字色。
- **fix 收藏星落实到每个分组**:点击收藏后,该分支在**原分组里也亮起黄色实心星**(此前只有新出现的「收藏」分组,原分组行首还是那颗常绿的空心星,收藏状态完全不可见);本地分组内已收藏分支置顶。星星语义从此单一:黄实星=已收藏,绿星=当前分支。
- **feat 变更「按目录」树状化**:目录分组下的文件行缩进排布(此前与组头完全平齐,读起来像并列清单),行尾不再重复显示目录名,组头补文件夹图标。
- **验证**:端到端探针扩到 **40 项断言**(新增:动作条选中感知 ×2、收藏星双分组亮起与取消 ×2、清选中恢复标签、选中描边、目录嵌套与还原 ×2)在干净实例真机 ALL OK;62 项测试全绿(新增宿主 fetch refspec 用例:非签出分支快进、非快进拒绝、refspec 注入拦截)。

## v0.18.4 — 2026-10-14

**类型**:fix(提交历史「单击仍进详情」——0.18.3 交互模型统一的漏网之鱼,用户桌面真机反馈)

- **fix 提交历史单击不再打开详情(重要)**:0.18.3 的说明写了「提交历史行单击改为只选中」,但 `handleRowClick` 纯单击路径末尾的 `props.onSelect(commit)` 调用**漏删了**——注释改了、代码没改,真机上单击 commit 依旧直接跳进详情页,多选进行中一点就全丢(用户:「怎么 commit 这边还是单击就进去」)。现在真正移除该调用:纯单击 = 单行替换选中(行高亮来自选中集,与变更列表同一模型),**双击**才打开 commit 详情。
- **feat Enter 打开选中 commit**:历史列表聚焦时按 `Enter` 打开唯一选中项的详情——双击的键盘等价物;多选(>1)时 Enter 不动作,意图不明确。
- **验证**:探针新增两条断言——「纯单击 commit 不打开详情(仍停留历史视图)」与「纯单击单行替换选中集」,共 32 项;此前 0.18.3 探针只断言了「双击打开」,没有断言「单击不打开」,正是漏测面。112 项测试全绿 + SSR 自检通过。

## v0.18.3 — 2026-10-13

**类型**:feat + fix(交互模型统一「单击=选中、双击=打开」;紧随 0.18.2,因 npm 同版本不可重发而独立成版)

- **feat 交互模型统一「单击=选中、双击=打开」**:提交历史行单击改为只选中(此前单击直接进详情,多选进行中一点就全丢),**双击**查看 commit 详情;**变更列表行**单击改选中、**双击**打开 diff(此前单击即开 diff,多选中误点会被拽走);**提交详情的文件列表**单击只高亮、**双击**查看该文件 diff。分支树维持原状(单击选中、双击签出)。
- **fix 选择条不再挤压布局**:「已选 N 项」操作条改为**浮层**(absolute 于列表顶部,实底+阴影)——此前它插在文档流里,首次选中就把整个列表下压一行,**双击的第二击落在移位后的组头上,双击必然失效**(事件流实测定位)。
- **验证**:端到端交互探针扩到 **30 项断言**(新增 fresh-Shift ×2、双击 diff/详情 ×2)在干净实例真机 ALL OK;112 项测试全绿。调试注记:同版本号重装时 pnpm 可能跳过文件替换,迭代验证要先比对 `shasum` 再下结论(0.18.2 即因此短暂出现「tag 内容与 npm 包错位」,已用 0.18.3 规整)。

## v0.18.2 — 2026-10-13

**类型**:fix(Shift 锚点缺陷 + 徽章字号,均为用户反馈。注:双击交互与选择条浮层随 0.18.3 发布)

- **fix Shift 首击失效(重要,桌面真机反馈定位)**:三处列表的 `Shift+点击` 范围选择都依赖「先有一次普通点击」记录锚点——**刚打开面板直接按 Shift 点选时锚点为空,静默退化成单选一行**,表现就是「按住 Shift 选择完全没效果」(提交历史还会直接跳进详情页)。修法统一对齐 VS Code 语义:**无锚点时范围从第一项算起**,首击 Shift 也正确多选;变更/分支/历史三处同步。探针补上「fresh-Shift(无锚点首击)」两条回归断言——正是这次漏测的场景。
- **feat 待推送/待拉取徽章加大**:`↑N` / `↓N` 从 10px 提到 **12px** 并加粗(`font-weight:600`),徽章左右内边距 5→6px;分支树徽章与顶栏 track 两处同步。纯样式。

## v0.18.1 — 2026-10-13

**类型**:feat(前后徽章配色,用户反馈)

- **feat 待推送/待拉取徽章配色**:分支树的 `↑N`(待推送)箭头与数字改绿色(`--dsw-alias-state-success-primary`),`↓N`(待拉取)改蓝色(`--dsw-alias-state-business-primary`,跟随主题的官方品牌蓝 alias);顶栏 branch 条的 `↑N ↓N` 同语义同色,两处一致。纯样式:新增四个 class(`dig-badge-ahead` / `dig-badge-behind` / `dig-track-ahead` / `dig-track-behind`),结构与数据零变化。

## v0.18.0 — 2026-10-13

**类型**:feat(issue #13「变更目录无法多选」升级版:全面板多选 + Ctrl+C 复制 + Del 删除)

- **feat 变更列表多选**:`Ctrl/Cmd+点击` 切换选中、`Shift+点击` 以渲染序为锚的范围选择、**列表空白处/行上按住拖动拉框选**(橡皮筋选框复用 #12 的 `windowStart` 像素→索引二分,拖到边缘自动滚动,虚拟化窗口内只有可见行参与重渲);选中集上浮「已选 N 项」操作条(暂存 / 取消暂存 / 丢弃 / 复制路径 / 清除);右键落在选中集内时菜单整体批量(暂存 N 项 / 取消暂存 N 项 / 还原 N 项 / 复制 N 个路径);批量丢弃弹分组确认(tracked 走 `checkout --`、untracked 走 `clean -fd`,与「全部丢弃」同款双路,撤回句柄不变)。
- **feat 分支树多选**:树选择从单值 `picked` 升级为 Set(`local:name` / `remote:name` / `tag:name` 前缀防同名冲突),`Ctrl/Cmd+点击` / `Shift+点击` / `Ctrl+A` / `Esc` 全套;右键选中集出现批量动词(复制 N 个名称 / 删除 N 个本地分支 / 删除 N 个远程分支 / 删除 N 个标签),`Del/Backspace` 走同一个分组确认弹窗(HEAD 分支自动剔除);本地分支菜单补上「复制名称」,远程分支与标签补上此前缺失的「删除」单项菜单(标签删除此前只能走 ⋯ 菜单)。
- **feat 提交历史多选**:`Ctrl/Cmd+点击` / `Shift+点击` 选多个提交(范围按过滤后的可见序),右键菜单批量化为「复制 N 个哈希」与「Cherry-pick N 个提交」(按旧→新排序一次性 `git cherry-pick h1 h2…`);`Ctrl+C` 复制完整哈希(此前只有短哈希入菜单);普通点击行为不变(选中+开详情)。
- **feat 键盘联动**:三个列表容器可聚焦(点击行即聚焦,`focus-visible` 环由选中高亮替代),`Ctrl/Cmd+C` 复制当前列表选中项(变更=路径、分支=名称、提交=完整哈希,带 toast 反馈)、`Del/Backspace` 触发删除类动作(变更=批量丢弃确认、树=分组删除确认;历史无删除语义,刻意不映射)、`Ctrl+A` 全选当前列表(变更列表排除 ignored)、`Esc` 清空;输入框/可编辑区内完全不劫持。macOS 保留 `Ctrl+点击=右键` 的系统惯例,多选修饰键跟随 VS Code 用 `Cmd`(实现上 metaKey/ctrlKey 都认,Windows/Linux 用户 Ctrl 即可)。
- **feat(host 半)**:`branchDelete` / `tagDelete` / `cherryPick` / `branchDeleteRemote` 全部接受数组(`names` / `hashes` / `branches`,单值字段向后兼容,逐项过同一套 `requireRef` 校验);`branchDelete` 批量的 undo 是**一条**句柄恢复全部分支(`branch-delete` 条目扩展 `branches[]`,旧单分支句柄兼容),保护分支(当前分支拒绝、main/master/trunk 需 confirm)逐个检查。
- **词典**:新增 19 键 × 21 门(选择条 / 批量菜单 / 两个确认弹窗 / toast),键集由冒烟测试强制。
- **验证**:`npm test` 112/112(api 新增批量用例:分支/tag 批量删除可逆 + 批量 cherry-pick 管道;smoke 的 send-funnel 守卫正则放宽为「依赖包含」语义);`ssr-check` 4/4;`layout-probe` 布局表与基线一致;**新增 `scripts/selection-probe.mjs`**(25 项断言的端到端交互探针:修饰键选、框选、批量暂存真实生效、Backspace 确认、剪贴板回读、树/历史多选与复制,要求发布版 dsh 的干净隔离实例,自带演示仓库重置与 gateway 建工作区)。

## v0.17.0 — 2026-10-13

**类型**:feat(设置卡可折叠分区,跟随 dsh-gitbash-shell v0.38.4 的同款改造)

- **feat 设置卡按功能域分成三个可折叠分区**:`RailSettingsCard` 的开关面从一整列平铺改为「动作条 / 面板放置 / AI 提交信息」三个折叠卡片,默认全部收起,点标题行展开。只读与写入失败提示保持在折叠区**之外**(它们是状态不是设置,收起不得藏住它们);`settings.rail.hint` 跟随自己描述的动作条分区走。字段名、写入通道、默认值零变化。
- **实现是自绘的,且必须继续自绘**:官方 ui-primitives 的 DisclosureRow 在插件的受限 require 下拿不到(icon 查找返回 null),会静默退化成平铺——dsh-gitbash-shell v0.38.0-0.38.3 真机实证过,故与 v0.38.4 同款手绘(一个 button + 一个条件渲染)。圆角走 `--dsw-radius-*` token(本仓 radius 纪律)。
- **词典**:复用既有孤儿键 `settings.rail.title`(原各门文案「动作条按钮」等,组件中无任何调用点),就地修正为分区标题「动作条」等,21 门逐门对齐,未新增键。
- **验证**:`npm test` 110/110(新增 smoke 用例锁:fold hook 在 early return 之前、aria-expanded、收起不渲染 body、三个分区键、`dig-settings-sub` 平铺小节标题不得回归);`scripts/ssr-check.mjs` 4/4;临时卡片 SSR 九项断言(三头、默认收起、hint 随区、note 在区外、只读/缺失态)全过;`scripts/settings-card-probe.mjs` 的 `openCard()` 适配为先展开全部分区再驱动开关。

## v0.16.4 — 2026-10-11

**类型**:fix(issue #12 变更列表虚拟滚动 + Windows 宿主 untracked diff)

- **fix 变更列表恒定只渲染组头 + 1 行,其余被 pad-bottom 盖住(#12,报告人 kairui007)**:`bf86446` 引入的窗口预算把「行数」当「像素」——`winLimit` 按 `viewH ÷ 行高` 算出行数(≈31),循环却累加条目像素(组头 21px + 首行 24px 即越线),恒定挂载 2 个条目:数据再多也只见 1 行、滚动无效、下方一片空白(pad-bottom 占位把未挂载条目的高度撑出来了)。按 VSCode `ListView.getVisibleRange` 同款重写:窗口两端都是对同一前缀和数组的「像素→索引」二分(终点 = `windowStart(scrollTop + viewH) + 1 + overscan`),行数只作结果、不再作输入。验证:从 `src/client.js` 提取真实代码跑矩阵,1 组头 + 190 行在 viewH 300/648/900/1690 下挂载条数 2/2/3/4 → 19/34/44/77,4 档 × 5 滚动位共 20 场景的可见区覆盖断言全过;旧实现跑同一断言立即失败(数学层面钉死根因)。
- **fix Windows 上未跟踪文件的 diff 预览必报 bad-request(既有 bug,基线即红:api.test 在 Windows 108/109)**:两处叠加——① `repoRootOf` 不归一化分隔符,`rev-parse --show-toplevel` 在 Windows 输出 `C:/…` 而 `path.join` 产出 `C:\…`,围栏 `startsWith(root + path.sep)` 永不匹配 → 仓库内路径一律误拒;② git ≥2.55 对反斜杠路径的 diff header 做引号 + C 转义(`"a\\C:\\…"`),且 a 侧不再写 `/dev/null` 而写实际路径,按路径前缀匹配的 header 重写整块落空。修法:`repoRootOf` 返回统一过 `path.normalize`;git 参数改走正斜杠(header 免转义),重写改按路径匹配。macOS/Linux 恒等无感;Windows 宿主「未跟踪文件预览」从此可用。
- **验证**:`npm test` 109/109(修复前基线 108/109,红者即上条)。

## v0.16.3 — 2026-10-10

**类型**:fix(rail/组头图标 16 → 18px,用户反馈"还是不够大")。settings 齿轮断言同步。

## v0.16.2 — 2026-10-10

**类型**:fix(真机反馈:图标尺寸与 fetch 虚线辨识度)

- **fix rail/组头图标 15 → 16px**(用户反馈"图标没加大多少")。设置齿轮断言同步。
- **fix fetch 虚线糊成一条实线**:上一版手绘三段短杆的缝隙被 round 端帽(每端延伸 0.7px)重新填满,15px 下不可辨。`Icon` 组件 shape 支持 `{ d, w, dash }` 单 path 覆盖;fetch 杆改原生 `stroke-dasharray: 2.4 2.6`(规则重复、缝隙恒定),底部基准线加粗到 w:2——对齐 VS Code 原版的笔画层级。
- **验证**:`npm test` 109/109;ssr-check 4/4。

## v0.16.1 — 2026-10-10

**类型**:fix(真机首日反馈四连)

- **fix 变更组头精简**:分节头原来的四个小按钮(分组切换/全部展开/全部折叠/显示忽略)整体撤除——「⋯」菜单已在,五处入口收敛为一处;四个动作全部迁入菜单(平铺/按目录本就在顶层,展开/折叠/忽略开关进「查看和排序 ▸」子菜单,折叠映射随分组状态禁用)。`foldedDirs` 状态随之提升到面板层,菜单与目录头折叠共享同一份。
- **fix 「⋯」按钮与上方动作条统一规格**:24px 按钮 + 15px 图标(原 20px/13px,用户反馈"和上面那排统一大")。
- **fix 菜单宽度截断**:上一版把菜单卡片挪进 wrapper 时,卡片上的 `min-width:min(200px,calc(100% - 8px))` 的百分比转而参照收缩适应的 wrapper,循环解析导致菜单塌到 ~130px、「拉取，推送」等标签被截。修正:面板盖(`max-width:calc(100% - 8px)`)上移到 wrapper(其包含块才是面板),卡片 `min-width:200px` 定值、宽度随内容撑开。smoke 的菜单尺寸断言同步迁移。
- **fix 子菜单与父菜单之间的空隙**:原实现用估算宽度(220px)做翻转偏移,子卡实际宽度不同(如 180px)时留下 40px 缝。改为**纯 CSS 贴合**——子卡 `left:100%` 或翻转 `right:100%`(JS 只决定方向),无论子卡实际多宽缝隙恒为 0。
- **feat fetch 图标虚线加密**:两段改三段(用户反馈"点点少了,不够多,和右边的拉取区分不出")。
- **验证**:`npm test` 109/109;ssr-check 4/4;隔离实例真机探针 11/11——组头仅剩分节折叠+⋯(24px/15px)、菜单 ≥200px 且**零截断**("拉取，推送"完整可读)、fetch 图标 5 段 path(3 虚线段)、子菜单与父卡缝隙 **0px**、零 pageerror。

## v0.16.0 — 2026-10-10

**类型**:feat(SCM ▸ 完整二级菜单树 + 移位到变更组头)+ feat(刷新融入 fetch + 转圈反馈)+ feat(同步三图标按 VS Code codicon 语义重绘)

- **feat 「⋯」菜单重构为 VS Code SCM 的完整二级树,并从 rail 移到变更组头**。位置修正(用户指正:菜单应在变更所在处,顶部动作条是放错了):rail 删除 `more` 动作,「⋯」按钮落在变更分节头的小按钮排(分组切换/展开/折叠/忽略 旁),`ContextMenu` 重构支持真正的 **hover 展开二级子菜单**——wrapper 双卡片结构(共享 outside-click 与 Escape),子菜单贴父项右缘、面板右侧放不下时向左翻。树结构逐段对齐 microsoft/vscode extensions/git 的 scm/title 贡献(本地 clone 仓库逐项核对,MIT):**提交 ▸**(提交已暂存文件/全部提交/撤销上次提交/中止变基/(修改)×2/(已签收)×2——amend 与 signoff 走既有 commit 参数,撤销上次提交=`reset --soft HEAD~1`,中止变基=新 `rebaseAbort`,全部带 PromptDialog 输入提交信息)、**更改 ▸**(全部暂存/取消暂存/放弃所有更改——tracked `checkout --`+untracked `clean -fd` 双段执行,冲突文件刻意不动)、**拉取，推送 ▸**(同步×2/拉取(变基)/从远程拉取/推送(强制)/推送到远程/抓取/从所有远程抓取)、**分支 ▸**(合并/变基/新建/重命名/删除/删除远程分支/发布分支)、**远程 ▸**(添加/删除)、**存储 ▸**(贮藏三变体含 `--staged`/应用/弹出×最近与选择/删除/删除全部)、**标记 ▸**(创建/删除/删除远程标签/推送标签)、底部**显示 Git 输出**。对应新增宿主方法 7 个:`rebaseAbort`/`remoteAdd`/`remoteRemove`/`branchDeleteRemote`/`tagDeleteRemote`/`pushTags`/`stashClear`(全部按既有围栏:argv 数组、requireRef/requireUrl、WRITE_METHODS、confirm 强制),`push` 增 `--force-with-lease` 参数、`fetch` 增 `--all`、`stashPush` 增 `--staged`。破坏性动作全部 ConfirmDialog 明示目标。
- **feat 手动刷新融入 fetch + 转圈反馈(用户需求:点刷新就想看远程有没有新的)**。刷新按钮现在先 `git fetch --prune` 再拉 summary/branches/log,ahead/behind 一次到位;**只对手动点击生效**——12s 轮询、操作后刷新、mount 都不走网络;fetch 失败静默降级(刷新不变成错误横幅);等待期间 rail 图标旋转(`dig-spin` keyframes)并防重入,允许网络慢慢来。fetch 独立按钮保留(用户撤回删除要求),「⋯」菜单与 rail 双入口。
- **feat fetch/pull/push 三图标按 VS Code codicon 语义重绘(用户反馈:纯颜色区分太抽象)**。三者共用同一底部基准线(本地侧),仅箭头不同:**fetch 杆为虚线段**(只取引用不合并)、**pull 实线杆向下**(远程落进来)、**push 实线杆向上**(本地推出去);形状自足,原有 tone 颜色体系保留(用户要求颜色也保留)。同批:**diff** 图标重绘为 codicon-diff 解剖(文档+右半 +/−,替换原普通文件形)、**新建分支** 从裸 plus 换为 branch+新芽加号(git-branch-create 的 16px 诠释)。其余 rail 图标与 codicon 已同构(refresh/git-branch/trash/tag/star),未动。
- **词典**:21 门语言各新增 48 键(七个子菜单组名、提交变体、拉推变体、远程/存储/标记操作与全部确认文案),冒烟逐门比对通过。
- **验证**:`npm test` **109/109**;ssr-check 4/4(SSR 自检再次抓到 hooks 依赖 TDZ——`remoteReady`/`moreMenu` 引用先于声明,均已按不变量 12 归位);隔离实例真机探针 **24/24**:rail 无 ⋯ 且 fetch 保留、组头 ⋯ 可开菜单、七个顶级子菜单+查看和排序+Git 输出齐备、提交 ▸ 六类变体与存储 ▸ 三类入口 hover 展开、刷新 spin 规则注入且带 fetch 的手动刷新无错、全程零 pageerror。真机环境:隔离 DSH_HOME、仅装本插件(原生右栏座位),dsh 0.1.7-rc.2 web。
- **研究方法更正(用户指正)**:本轮起 microsoft/vscode 以 shallow clone 常驻沙箱(`/Users/kanna/sandbox/vscode`,136M,`extensions/git` 已恢复完整),菜单结构从 `package.json` 贡献点+`package.nls.json` 本地逐项提取,不再单文件 curl。GitLens 等闭源扩展仍只对标行为。

## v0.15.0 — 2026-10-10

**类型**:feat(「...」更多操作菜单,对标 VS Code SCM 标题菜单)+ fix(issue #11 大量变更时面板卡死;顶栏长分支名截断)

- **feat rail 新增「⋯ 更多操作」菜单(对标 VS Code 源控制面板标题栏的 `...`)**。新 rail 动作 `more`(RAIL_SPECS 追加,可配置/可隐藏/可排序,不变量 14 同权),点开面板内平铺分组菜单,共 22 项:`查看方式(平铺/按目录,即原 groupBy 提升)+ 排序(Git 顺序/按路径/按名称/按状态,新增 sortKey 纯客户端排序)` | `拉取/推送/抓取/签出到.../克隆...` | `全部暂存/全部取消暂存` | `新建分支/删除分支` | `贮藏(推入/应用/弹出/删除)` | `标记(新建/删除)` | `显示 Git 输出`。全部条目复用 rail/组头/右键菜单的既有 handler(菜单与它们永不分叉);弹出的「贮藏」与 rail stash 菜单同源。对照 [microsoft/vscode extensions/git scm/title 菜单](https://github.com/microsoft/vscode/blob/main/extensions/git/package.json)(MIT)逐段对齐;VS Code 有而本版未做的(撤销提交/合并/变基子菜单/远程管理/放弃全部更改)后续按需补。
- **feat 新增「克隆...」**:`clone` 方法(`git clone <url> <dir>`,argv 数组、`requireUrl` 校验(拒 `-` 开头/空白/控制字符/超长)、目标必须绝对路径、10 分钟超时、登记 WRITE_METHODS)+ 双输入 CloneDialog(URL+目录一行拿下,两次单输入链会丢第一个值)。
- **feat 新增「显示 Git 输出」**:`runGit` 全路径(含超时分支)写入 200 条环形缓冲(每条 argv/code/耗时/stdout+stderr 首尾截断),`gitLogs` 只读方法取尾部;面板底部抽屉 `.dig-gitlog`(面板内绝对定位,不变量 13)展示,退出码非 0 红标,自动滚到最新,手动刷新。
- **fix issue #11:大量文件变更时 Git 面板卡死**(chiyan171 报告,数千文件时面板卡死无法操作)。三层叠加:① 宿主 `summary()` 十来个 git 子进程全串行,其中两遍 `git diff --numstat`(每变更文件算真实 diff)最贵;② 客户端 `rowsOf` 全量渲染全部 ChangeRow(无 memo);③ 12s 自动刷新把 ①② 变成循环,且 interval 回调不走 `guard`,长扫描期间请求在 repo 锁后排队叠加。修复全部**无损准确**:**两阶段**——`summary` 接受 `stats:false` 跳过两遍 numstat 先回行(`statsDeferred:true`),新 `stats` 方法(两遍 numstat 并行,`[path,+,−,binary]` 行)后补,客户端 `applyStats` 按 path 不可变合并(未变行保持对象引用);**并行化**——branch 链(branch→upstream→ahead/behind)与其余全部 `Promise.all`(总耗时从求和变取最大);**memo**——`ChangeRow` 包 `memo` + 自定义比较(只比 `item/group/t`,回调全是内联箭头默认浅比较永不胜出;repo 切换必伴随全新 summary 数组=全新 item 引用,陈旧闭包风险由此封闭);**刷新闸**——interval 的 in-flight ref,上一轮未完跳过本轮。**不做任何截断/近似**:每行 `+x −y` 最终都是真实数字,只是大仓库时统计比行晚到(VS Code 同类面板的做法是干脆不显示行级统计,本方案保住了它)。`commitMessage` 路径不带 `stats:false`,行为不变。
- **fix 顶栏长分支名显示不全**(用户报告:仓库/分支选择处,分支名长了偶尔显示不全)。根因:`.dig-select-branch` 硬上限 150px + `.dig-repo-name` 200px + 顶栏 `overflow:hidden` 直接裁。修复:上限从按钮挪到 wrap(topbar 直接子项,`max-width:90%` 百分比才解析);分支按钮解除上限、**换行到第二行**显示全名(侧栏 ~400px 宽,600px 的分支名单行物理放不下,两行可以,`overflow-wrap:anywhere`);`title` 悬停兜底显示全名(分支=分支名,多仓库=完整路径)。`flex:0 1 auto` 保证空间不足时仍优雅退化。
- **feat 两个长列表的行虚拟化(issue #11 根治的最后一环)**。历史行(等高 28px)与变更列表(组头 21/目录头 16/文件行 24px 三种定高,由 CSS 钉死)都只挂载视口内 ±6 行的窗口:前缀和索引 + 二分定位首个可见项,上下 spacer 保持滚动条诚实。`useViewportBox`(rAF 节流 scroll + ResizeObserver)通用 hook;变更列表的组/目录/行摊平为 `changeItems`(useMemo)。真机:40 个未跟踪文件只挂载视口内行数、75 commits 只挂 43 行。"加载更多"翻到几百条仍帧率滚动。代价:浏览器原生 Ctrl+F 找不到未挂载的行(面板自带筛选框)。
- **feat 图谱 lane 线 hover 贯穿高亮(GitLens 式)**。悬停任一提交行,该行 lane 写入滚动容器的 `data-hover-lane`,**生成的 CSS 规则**(每 lane 一条,GRAPH_MAX_LANES=7 共 7 条)把其它 lane 的线/边/点淡到 0.18——悬停的分支读作一条贯穿图谱的连续线。纯 CSS 联动(transition 0.15s),**零 React 重渲染**;SVG 线/边/点带 `data-lane`,行 div 带同级属性,mouseover 委托一次 dataset 写入。
- **feat 远程 refs 折叠(GitLens 式去重)**。同一 commit 上远程 ref 的短名(`origin/main` → `main`)与本地/HEAD 徽章同名时,不再独立占徽章:本地徽章的 title 追加 `⇅ origin/main` 行,`+N` 菜单仍完整列出(点击复制)。信息不丢,行只是不再把 "main" 说两遍。
- **feat 提交图谱的 refs 徽章与渲染性能(GitLens 式)**。① HEAD 位置可读:HEAD 徽章显示为 `HEAD → main`(此前只有分支名+空心圆点暗示);② `+N` 溢出徽章从纯计数变为可交互——悬停 title 列出全部隐藏 refs,点击弹面板内菜单(按 kind 着图标/色调,点击复制名字),此前第 4 个及以后的 ref 只能看到一个数字;③ `CommitRow`/`GraphCell` 组件化 + `memo`(row 对象本就出自 `useMemo`,引用稳定——筛选键击只重渲染列表壳,35 行的图谱 SVG 与行不再逐帧重建)。徽章长名截断(`.dig-ref` max-width+ellipsis+title 全名)与 kind 着色(HEAD 绿/本地蓝/远程紫/标签黄)保持不变。
- **词典**:21 门语言(ZH/EN+19 locale)各新增 16 键(more.*/clone.*/prompt.deleteTag/gitLog.*),逐门插入,冒烟逐门比对键集通过。
- **验证**:`npm test` **109/109**(基线 107 + clone/gitLogs 集成 1 + 两阶段 summary/stats 1);ssr-check 4/4;layout-probe 11 档宽度全过零 pageerror;conversation-probe(主对话区座位,10 项断言)all checks passed;新增临时真机探针(原生右侧栏座位):more 菜单 22 项渲染、Git 输出抽屉 200 条记录、79 字符长分支名两行完整显示 + title 全名,ALL CHECKS PASSED。真机环境:隔离 DSH_HOME、仅装本插件(无 better-sidebar,即原生右栏通道),dsh 0.1.7-rc.2 web。

## v0.14.5 — 2026-10-09

**类型**:fix(用户真机报告:「变更面板点未提交的文件,预览空白什么都看不见」;+ 社区 PR)

- **fix 未跟踪(新建)文件的 Git 预览空白**。两层叠加:① `git diff` 对未跟踪文件天然无输出(无 index 记录);② v0.14.4 的外部预览把变更行携带的 `untracked` 标志在 `previewStore.set()` 处丢失,预览页无从自救。修复:宿主半 `diff()` 新增 `untracked` 分支——`git diff --no-index /dev/null <file>` 产出诚实的新文件补丁(退出码 1 视为数据而非失败),`diff --git` / `+++` 头部行重写为仓库相对路径;客户端半补齐 `untracked` 传递四处(seed / payload / seedKey / working-diff 快捷入口)。安全面:`--no-index` 会真读文件,新增绝对路径不得越出仓库的围栏(带 api 测试)。([2c3f4b2](https://github.com/KannaKuron/dsh-ide-git/commit/2c3f4b2))
- **fix 多仓库工作区下「AI 生成提交信息」必失败 not-a-repo**(@pardSun,PR [#10](https://github.com/KannaKuron/dsh-ide-git/pull/10)):工作区根不是仓库、其下并列多个仓库时,`repoRoot`(仓库选择器的选中项)在宿主 `commitMessage()` 与客户端 `aiRun()` 两处漏传,宿主拿工作区根跑 `rev-parse` → 409 `not-a-repo`。修复与其余 30 处调用点同构(`repoRootOf` + `Object.assign({}, base, …)`),守卫不放宽;新增 2 测试(不消耗模型额度)。
- **验证**:`npm test` **107/107**(基线 104 + PR #10 的 2 + untracked 的 1);隔离实例真机(dsh 0.1.7-rc.2 web,原生右栏座位)变更面板三态点击——已修改 `+1−1`、已暂存 `+1−1`、未跟踪「新建的文件 +1」全部正确渲染、路径头干净、零 pageerror;PR #10 部分 review 记录见 PR 页(宿主/客户端两处漏传逐项核实 + 测试有效性独立复现)。

## v0.14.4 — 2026-10-08

**类型**:fix(用户真机报告:「点击 commit 里的文件,Git 预览完全空白」)

- **fix LineDiff 渲染崩溃 → 预览整面板空白(P0)**。根因:`UnifiedLine` 里 `spans.new.get(...)` / `spans.old.get(...)` 移植时丢了官方源码的可选链(FileDiff.tsx 原文 `highlighted?.new?.get(...)`)。平台 `highlightLines` 对**未知语法或尚未加载完的语法返回 undefined**,于是首帧(以及所有纯文本文件,如 `.txt`)以 `spans === undefined` 渲染 → TypeError → 0.2.x 的 slot 系统("slot entry crashed in 'sidebar.right.pane.tab'")把预览面板整个卸载,表现即「Git 预览开了但一片空白」。修复 = 补齐全部 5 处 `.get` 前的 undefined 防护(与官方逐字对齐);语法随后加载完成时 `useCodeHighlighter` 的 grammar store 会自动触发重渲染补上高亮,行为与官方组件一致。
- **fix commit 内点第二个文件预览不跟随**。commit 分支的 seed 只带 hash 不带 path,seedKey 不变 → 面板永远停在 commit 的第一个文件。修复:seed 携带所点文件 path、seedKey 计入 path、预览请求 hash+path 并传(宿主半 `diff` 自 v0.14.0 起即支持 `git show <hash> -- <path>`,无需宿主半改动、不用重启 web)。
- **首例 dsh 0.2.0-rc.2 全链路验证**(用户桌面端已升级 0.2.0-rc.2,此前所有验证均在 0.1.7-rc.2):搭 npm `@deepseek-ai/dsh@0.2.0-rc.2` 隔离实例 + CDP 错误捕获复现上述崩溃(堆栈直指 UnifiedLine),修复后核验——`.txt`(无语法)不崩、`.js` 出 3 处着色 span、新建文件 `@@ -0,0 +1,2 @@` / 删除文件 `@@ -1,1 +0,0 @@` 的 oneSided 单列、commit 内三文件点击切换、全程零 console error;conversation-probe 10 项断言在 0.2.0 上 **all checks passed**(沉浸开关、conversation tab 注册/注销同样兼容)。0.2.0 与 0.1.7 的 seed 契约(highlightLines / Menu / Tooltip / PathLabel / sidebarRightTabs / `sidebar.right.pane.tab`)逐项 diff 同构,本次改动两端通用。
- **验证**:`npm test` **104/104**;`ssr-check` 4 项;0.2.0 隔离实例真机如上。

## v0.14.3 — 2026-10-08

**类型**:feat(Git 预览完整移植官方审视图),用户对 v0.14.2 的第四轮反馈(「按钮不一样、展示不一样」)

- **feat Git 预览整体重写为 ui-deliverables 审视图的忠实移植**。此前逐项拼凑(自绘 wrap 图标、原生 select、单侧高亮)与官方差距大;本版按源码逐文件对照移植:
  - **头部**(ReviewTab.tsx + ReviewTab.module.css):文件选择器 = 官方 **Menu 组件**(seed)+ PathLabel + IconChevronDownOutlineRegular,下拉每项带路径与 ± 统计;**+N −M 统计徽章**(success/error 色,code 字体);工具组 = **split 切换**(IconCompareSplitOutlineRegular,按下时旋转 90°)、**wrap 切换**(IconWrapFillRegular/IconNowrapFillRegular)、**open-file**(IconInspectOutlineRegular,openResource 跳官方文件预览)——图标/组件全部来自官方 seed,Tooltip 包裹。
  - **行体**(FileDiff.tsx + FileDiff.module.css):**unified 双列行号(旧/新)+ ± 标记列**(新文件旧列空,与官方一致);**@@ hunk 头由 hunk 数据重构**;**每 hunk 双侧 Shiki 高亮**(旧侧 = 删+上下文,新侧 = 增+上下文——多行语法结构两侧各自完整);**split 左右分栏**(删块与增块逐行配对;不换行时双列**同步滚动**、换行时单元格式);**单边 diff(纯增/纯删)强制单列**;binary/created/deleted/truncated(5000 行上限)状态行;CSS 逐条对照官方(含 gutter 填充、首列 inset 标记条、wrap 时的 overflow-wrap)。
  - **split/wrap 偏好落 localStorage**(习惯而非 tab 状态,与树折叠同策略)。
  - **词典**:新增 lf.* 10 键(官方文案模板,如「切换为左右对比」)+{count}/−{count})× 21 门。
- **调查结论修正(重要)**:此前记录「FileDiff 不可跨包 require」**有误**——manifest.ts 的解析契约(boot 图行可解析)+ 真机实证(require 成功返回 `{apply, inject}`)证明机制是通的,卡点仅在 ui-deliverables 入口未导出组件。已把实证与「入口 re-export 即可」的收窄请求补充到官方讨论 #9148;官方落地后本块整体退役换官方组件(AGENTS.md 宿主跟随纪律同步更新)。
- **验证**:`npm test` **104/104**(含 rc.2 表面契约的 radius fallback 修正);`ssr-check` 4 项;隔离实例真机核验:探针 all checks passed;预览手动核验——unified 行号新列 1-3/旧列空、hunk 头 `@@ -0,0 +1,3 @@` 重构正确、+3−0 徽章、15 处语法高亮;修改文件 `+5−1` 的 split 双列(左 D 右 A 配对)与 wrap 切换均生效;纯增文件 split 按官方 oneSided 规则正确保持单列。

## v0.14.2 — 2026-10-08

**类型**:feat(Git 预览对齐官方 review 视图,用户对 v0.14.1 的第三次反馈)

- **feat Git 预览的 diff 渲染对齐 deliverables 审视图**(用户连续三轮对比截图:预览与 dsh 自家的 diff 预览「完全不一样」)。此前预览用 DiffBlock(裸官方 diff 卡,无行号);现在改为 **LineDiff**——按宿主 ui-deliverables 的 FileDiff 组件同款解剖:**双列旧/新行号 gutter、± 标记列、@@ hunk 头、meta 文件头行、Shiki 逐行语法高亮、官方 file-diff alias 配色**(`--dsw-alias-file-diff-added/deleted-gutter/marker/bg`,主题自动跟随)。复用方式遵守 bundle purity:FileDiff 本体不可跨包 require,但它组合的积木全部在平台 seed 表——`useCodeHighlighter`(共享懒加载 Shiki)、`languageForPath`、alias token,插件侧只写行号布局;配色/结构逐条对照 `FileDiff.module.css`。补丁尾换行产生的空行按官方审阅同样丢弃。
- **验证**:`npm test` **104/104**;`ssr-check` 4 项;隔离实例真机渲染核验(行号/着色/hunk 头截图比对 FileDiff 版式)。

## v0.14.1 — 2026-10-08

**类型**:fix(用户对 v0.14.0 的两处反馈)

- **fix 右键菜单去掉「发送文件路径到对话」**(用户:两个「发送」读起来像重复)。「发送到对话」(@文件 chip)覆盖文件场景;真要纯文本路径,「复制路径」+ 粘贴完全等价。词典键 `menu.sendFilePathToChat` 从 21 门全部移除,smoke 断言反转为「该键必须不存在」。
- **fix Git 预览头部补按钮 + 一键跳官方文件预览**(用户:预览和 dsh 自带预览不一样,没行号没按钮)。澄清事实:行号视图是 DSH 官方**文件预览**(ui-sidebar-documentpreview / ReadBlock 渲染),而 diff 的官方渲染器就是 ui-primitives **DiffBlock**(无行号)——预览 tab 用的正是它,不是自造轮子;带行号的 diff 渲染是 dsh-better-sidebar 的私有增强(非官方基线)。本版给预览头部补三个按钮:**文件预览跳转**(官方 `sidebarRight.openResource` 通道打开带行号的整文件视图,地址按 workspace-path 语法分段编码;worktree seed 专属)、**复制 patch**、**刷新**;新增 `copy` 图标与 `preview.openFile` 词典键(21 门)。
- **验证**:`npm test` **104/104**(路径键断言反转);`ssr-check` 4 项。

## v0.14.0 — 2026-10-08

**类型**:feat(沉浸模式 + diff 预览外置 + 工作区保活队列),issue #8 第三轮反馈 batch

- **feat 沉浸模式(默认开,设置可关)**:主对话区 Git 标签页的座位改走宿主自己的 composer-overlay 契约(`data-conversation-composer-overlay`,TrajectoryView 同款)——视图区被宿主 CSS 翻成 `flex: 1 1 0; min-height: 0` 全高内部滚动,**面板占满整个会话区高度**(真机 924px/视口 924px);插件 CSS 再把 composer 座位隐藏(`:not(:has([data-approval-key],[data-question-key],[data-plan-review-key]))` 放行三类阻塞交互,属性名逐一对照过宿主源码),transcript 宽度拖拽条同步隐藏(兄弟组合器,`~`)。v0.13.2 的钉高收敛器保留为关闭时的回退;沉浸下 chrome 恒为 columns(会话列内容宽被宿主 clamp 在 ~920px,宽高比判据天然不适用,宿主源码层面注释)。设置卡新增「沉浸模式」行,词典 21 门补齐。
- **feat diff 预览外置**:「显示差异」不再内嵌——统一走 `showDiff` 漏斗:①better-sidebar 座位用官方 `onOpenDiff` 交接(placement 由底座决定:底部点击开底部 diff tab,右栏开右栏);②主对话区/原生座位调 `betterSidebar.openTab({ type: \'diff\', target: \'right\' })`(capabilities 门控 targetedOpen);③**无底座时用插件自注册的原生「Git 预览」右栏 tab**(`sidebarRightTabs` 第二类型,无 guide、keepMounted、`sidebarRight.openTab(kind)` 程序打开,`NativePreviewPanel` 复用 DiffBody 渲染、宿主路由自拉 diff);全不可用才回退内嵌 diff 窗。外置 ref 同时携带 `worktree` + `repoRoot`,多仓库工作区不会落错仓库。conversation-probe 增至 **26 项断言**(沉浸 4 项、开关双向、外置 tab 挂载)。
- **feat 工作区保活队列(用户需求:隔段时间点开面板要重新加载)**:首绘缓存从「30s TTL」改为 **LRU 容量 3 的工作区保活队列**——队列内的仓库页永不过期,无论隔多久、从哪个座位打开都直接秒开(命中即读 + 读时 re-tail 驱逐序);挂载后的静默刷新保数据新鲜。sessionStorage 恢复同样裁剪到 3。
- **fix(P0)设置开关静默回弹(真机探针抓到)**:沉浸开关在设置卡点击后即被宿主回滚——row Config 的写入按插件 **Config schema** 校验 volatility,客户端加了字段而 `src/index.js` 的 `railConfigSchema()` 没声明时,mutate 被拒("Config field … is not volatile")且**零 console 噪音**。schema 补 `shape.immersive`,smoke 新增双向守卫(卡片 field 与宿主 shape 必须成对声明)。
- **探针**:conversation-probe 入口改走「新会话」菜单绑定工作区(0.1.7-rc.2 的 hero picker 不落选中;工作区路径必须是 realpath 形,`/tmp` 符号链接会被 attach 拒绝);段落重排为「面板断言全部前置,conversationTab off 收尾」,off 后的恢复由 runner 重置 patch.yml + 重启完成(下一轮的断言 1 即恢复证明)。
- **验证**:`npm test` **106/106**;`ssr-check` 4 项(新增预览 tab 渲染);隔离实例真机探针 26 项全绿(沉浸 4 项断言:overlay 契约、composer 隐藏、全高 924px、零溢出)。

## v0.13.5 — 2026-10-07

**类型**:feat(diff 选区右键发送行级引用)+ fix(右键向前兼容 / 行号偏移 / composer 双投影坐标)

- **feat diff 选区 → 右键发送行级引用**(用户需求:选中 diff 片段告诉 AI 是哪个提交/哪个文件/哪几行)。提交详情与工作区变更两个 diff 容器均支持:选中若干行 → 右键 → 「发送选中行到对话」,载荷 = `@文件` chip(严格 DSH file-reference 语法)+ `第 N–M 行(提交 hash「标题」@ 分支 / 工作区已暂存|未提交)`。行号解析:DiffBlock 行 DOM 无行号属性,按「硬编码 `data-diff` 根标记定位行容器 + `::before` content 判行类 + patch 全部 `@@` 头序列重放」兜底实现——多 hunk 每段从头重置、纯删除区间报旧号并标注、无法定位退「发送选中片段」(截 600 字符),绝不编造。selection 先 cloneRange 保存再开菜单,不依赖右键瞬间的选区存活。
- **fix 右键向前兼容**(用户要求:diff 用的是 DSH 组件,DSH 更新加右键时不能顶掉):diff 容器处理器第一条语句尊重 `event.defaultPrevented`——内层(DiffBlock 未来)处理器已处理即退场;无选区维持浏览器默认菜单;升级备忘(官方暴露菜单 prop 时迁移)已写入注释。调研了 dsh-better-workspace 的三层吸收模式(官方 ui.Menu 渲染 / 条目镜像+方法门控 / 官方词典绑定)作为后续演进参照。
- **fix(P0)发送的行号句静默丢失**:宿主 composer 有两套文本投影——`detectText`(每个 chip 记 1 字符)与 `clipboardText`(chip 展开完整 @path)——插入动词的 span 是 **detect 坐标**,而我们的 span 用 `draft.length`(clipboard 长度)构造:草稿里有任意 chip 时 span 必然越界,`selectSpan` 静默拒绝 → 行号句(以及一切「草稿已有 chip 时的纯文本发送」)全部静默丢失。修复:`detectTailSpanOf()` 按 Occurrence 契约把尾 span 换算回 detect 坐标,接入单段与两段式两条路径(草稿有 chip 时纯文本发送从此正确)。
- **fix 手绘 gutter 行号整体偏大 1**(v0.13.3 起):`@@` 头语义误读,首个内容行被记成 N+1;已修,选中行号与显示行号一致。
- **docs**:中英 README 新增「右键发送到对话」专节(diff 选区行级引用、提交/分支/文件发送、图标与 DiffBlock 渲染、可拖 diff 高度),功能一览表同步。
- **验证**:`npm test` **104/104**(多 hunk 行号映射纯函数切片、detectTailSpanOf 单测含真机失败形态、右键兼容守卫、词典 21 门键集);`ssr-check` 零警告;隔离实例真机探针 **15/15 全绿**——含端到端断言「选 3 行右键发送 → composer 收到 `formats.md 第 1–3 行(提交 cdd0348「docs: 导出格式说明」@ main)`」。

## v0.13.4 — 2026-10-07

**类型**:fix(用户对 v0.13.3 两处真机反馈)

- **fix(P0)Git 视图里滚轮仍可滚动整个窗口**。v0.13.1 的一次性反馈收敛不够稳:composer / hero / diff 往往在收敛**之后**才挂载,内容增高不再触发重测(ResizeObserver 只看滚动容器自身尺寸)。升级为**受控收敛器**:至多 4 轮 rAF、每轮按 `scrollHeight − clientHeight` 实测溢出全额修正(从当轮未修正基准重算,覆写记录不叠加,夹 ≥240);触发源加 **MutationObserver**(childList + subtree,debounce 120ms)——内容后挂载也能重新收敛。探针新增硬断言:详情打开后滚动容器 `scrollHeight − clientHeight ≤ 1px`,真机实测 **gap 0px**(探针增至 14 项)。
- **fix 「发送到对话」载荷自描述**(用户:光一段哈希谁知道是什么)。提交现在插 `git 提交 47ad017「Preserve weapon animation state…」(仓库 doomfly)`(短哈希 + 提交 message + 仓库),分支插 `git 分支 main(仓库 doomfly)`;文件 @提及 chip 已自描述、保持不变。新词典键 `send.commitText` / `send.branchText` × 21 门;subject 为空的极端提交退化回裸哈希,不造假。
- **验证**:`npm test` **100/100**(新增发送载荷与收敛守卫);`ssr-check` 零警告;隔离实例真机探针 **14/14 全绿**。

## v0.13.3 — 2026-10-07

**类型**:feat(右键发送到对话 + 文件图标与 diff 复用 DSH 渲染)+ perf(多仓库发现提速)+ fix(残余滚轮滚动),用户与 [issue #8](https://github.com/KannaKuron/dsh-ide-git/issues/8#issuecomment-6035026378) 反馈batch。

- **feat 右键「发送到对话」**:提交行、分支行、变更文件行(含提交详情的文件列表,本次补上右键菜单)右键可把引用发进当前会话输入框——文件走官方 `conversation.input.for(会话).insertReference`(即 @文件 的结构化 chip,对模型就是 `@路径` 原文),提交插短哈希、分支插分支名;成功 toast 确认,服务缺失/发送中被拒/CAS 冲突重试仍败 → **剪贴板兜底** + toast,绝不死点击。(用户需求:像 @文件 一样快速告诉 AI 要改什么。)
- **feat 文件图标 + diff 渲染复用 DSH**:变更文件行与详情文件行行首加 **FileTypeIcon**(按扩展名着色,目录行显式 folder);diff 预览从裸 `<pre>` 换成 ui-primitives 的 **DiffBlock**(DSH 自家渲染组件,视觉与宿主一致;binary / rename-only / mode-only 回退自绘元行)。宿主无该模块时判空降级现状,绝不抛错。(回应 #8「sidebar 的 diff 丑」「ui-deliverables 没法复用」:deliverables 本体不可跨包 require,但它的渲染基座 ui-primitives 在平台 seed 词表里,可直接用。)
- **feat 提交详情 diff 窗口高度可拖拽**(上一条 #8 反馈「展示位置在 message 下面空间很小」):diff 窗接入既有 pane 拖拽机制——水平拖拽条调高(键盘/触摸/双击恢复),按 surface 持久化,默认 55% 与原 CSS 逐像素一致。
- **perf 多仓库工作区发现提速**:①宿主砍掉子模块发现里的重复 spawn(`--recursive` 单次已列全层,原实现按深度重跑第二遍;多 checkout 工作区冷扫的 git 进程数从 ~(1+N)/仓库 降到 1/仓库);②宿主 repos 结果加 15s 进程内缓存(响应带 `cached: true`,形状不变);③客户端首屏种子 TTL 30s→10min 并落 sessionStorage——「切到对话再回来」整刷后也能秒出首屏,后台刷新保证新鲜度。
- **fix 会话区残余滚轮滚动**:composer 座位 sticky 仍占流式空间,座位钉高后滚动容器还剩一截可滚;量测后反馈收敛一次,把该溢出吃掉——Git 视图里滚轮不再滚动整个窗口。
- **研究入库**:`docs/research/host-api-notes.md`——composer 插入官方通道(`conversation.input.for` + insertReference,注释明文允许插件使用)、@提及的 Lexical 表示与模型序列化、ui-primitives seed 直取清单、`dsh.client.inject` 机制;后续迭代不必再摸黑。
- **验证**:`npm test` **98/98**(新增发送通道守卫/判空降级/菜单接线/缓存行为等);`ssr-check` 零警告;隔离实例真机探针 **13/13 全绿**(含详情+diff 保持 columns、面板 796px ≤ 视口 924px)。
- 团队批次:本版由 4 名队员并行交付(研究 / 客户端性能 / 宿主缓存 / 功能实现),lead 集成验证。

## v0.13.2 — 2026-10-07

**类型**:fix(主对话区座位三处,用户对 v0.13.1 的截图反馈)

- **fix(P0)点开提交详情后面板翻成竖排「侧边栏布局」,内容整体下移**。会话激活态
  的视图区是 `flex: 1 0 auto; min-height: auto`(ui-conversation 的设计:视图随内容
  长高、在共享滚动容器里滚),Git 面板在里面是**内容高度**——120 条提交历史 + 提交
  详情 + diff 叠起来几千 px,而 chrome 判据是 `width >= height * 1.15`,高度一爆即
  翻 stack。修复:会话座位把面板**钉在滚动容器可见高度上**(量 `[data-conversation-
  scroll]` 的 clientHeight 减去座位偏移,ResizeObserver + resize 跟随),面板像侧栏
  座位一样**内部滚动**,chrome 恒为 columns,内容不再把布局推来推去。
- **fix 切换到 Git 视图时左侧动作条/工具栏慢半拍亮起**。三处量测(面板尺寸 / 内容
  区 / 动作条容量)原先挂在 `useEffect`(绘制后)里,首帧 chrome 未定型、按钮逐个
  补亮。改为 **layout effect** 首帧定型;经 `requestAnimationFrame` 存在性判别的
  isomorphic 别名接入,SSR 自检保持零警告(垫片连 document 都伪造,window 嗅探
  不可用——这坑记下了)。
- **fix 切换会话后分支折叠状态丢失**。会话域座位随会话重挂载,分支树的「我的最
  爱 / 远程 / 标签」折叠、文件夹折叠、变更区折叠全是组件态,一切换就回默认。新增
  `dsh-ide-git.tree.v1` localStorage 存储(全局——折叠是习惯不是仓库属性),三处
  状态读写各走一个 effect。
- **探针增至 13 项**:新增「点开提交详情(含点开变更文件)后 chrome 保持 columns」
  与「面板高度不超过可见区域」;宿主 UI 交互全部改为测坐标 + `mouse.click` 稳态
  模式,并处理了重置 settings 后「预览版说明」弹层挡路。
- **验证**:`npm test` 93/93 全绿;`ssr-check` 三态 OK 零警告;隔离实例真机探针
  **13/13 全绿**(详情 916px ≤ 视口 924px,缓存切换、开关翻转、`/remote` 回退照旧)。

## v0.13.1 — 2026-10-07

**类型**:fix(会话区座位两处性能体感 + 边框可见度,用户对 v0.13.0 的反馈)

- **perf(P0)Git 视图激活时打字卡顿**。会话外壳在**每次按键**都重渲染(输入框
  草稿属于外壳状态),视图区随之重渲染;`ConversationPanel` 此前没有 memo 边界,
  级联把整棵 Git 面板树(分支行 / 图谱泳道 / 变更列表)拖过同步渲染——大仓库下
  即打字可感卡顿(这也是为什么卡顿只在 v0.13.0 装了新座位之后出现:侧栏座位不挂在
  会话外壳下,从不跟着按键重渲染)。修复:`React.memo` 包住会话座位,比较器只认
  它实际消费的三个稳定 props(`sessionId` / `t` / `ctx`),外壳每渲染变号的
  `inspectCall` / `viewRequest` 等被刻意忽略——按键级联在此边界被斩断,cwd 仍走
  组件内的 sessions 订阅。
- **perf(P1)同工作区切会话,Git 面板从头重长**。会话域座位随会话切换整体重挂载
  (槽子树属于会话),重挂载重跑整套发现(repos 扫描)+ 首页拉取(summary /
  branches / log 三次 git 调用),chrome 一块块重新出现。修复:模块级**首屏缓存**
  (30s TTL,16 条 LRU):`repos` 结果按 cwd 缓存、首页数据按 repoRoot 缓存、最近
  选中仓库按 cwd 记忆;重挂载时同步播种(只填冷状态,绝不把活状态回滚到旧快照),
  后台刷新随即覆盖。切会话 = 同仓库 ⇒ 首屏整块即时出现,后台再校新。
- **style 面板块边框更明显**:十一处块级分隔线(顶栏 / 动作条 / 分支树 / 变更 /
  筛选行 / 提交框 / diff 窗)从 `--dsw-alias-hairline` 升到 `--dsw-alias-border-l2`;
  对话框内衬与菜单分隔线刻意保持 hairline。
- **探针**:`conversation-probe.mjs` 增至 **11 项断言**——新增「同工作区切会话后
  面板即时带数据」;另把全部宿主 UI 交互改为测坐标 + `mouse.click` 的稳态模式
  (Playwright actionability 循环在本宿主的浮层按钮上多次停滞),并处理了重置
  settings 后「预览版说明」弹层挡路(AGENTS 已有记载的坑)。
- **验证**:`npm test` **93/93** 全绿(新增 memo 比较器 / 首屏缓存纯函数 / 边框
  令牌三组守卫);`ssr-check` 三态 OK;隔离实例真机探针 **11/11 全绿**(缓存切换、
  开关翻转、`/remote` 回退、零 pageerror)。

## v0.13.0 — 2026-10-07

**类型**:feat(主对话区 Git 标签页,[issue #8](https://github.com/KannaKuron/dsh-ide-git/issues/8))+ fix(远程配对客户端面板 forbidden,[issue #9](https://github.com/KannaKuron/dsh-ide-git/issues/9))

- **feat(issue #8)第三种放置:主对话区 Git 标签页**。面板新增一扇门——注册进
  ui-conversation 的 `conversation.view` 槽(与 dsh-context 同一契约),点会话顶部
  「对话 / 轨迹」旁边的 **Git** 即可把整个主对话区切成 Git 工具窗口;面板组件从
  sessions 服务取**会话自己的 cwd** 定位仓库(与侧栏座位同源),仓库由会话决定的
  同时,空白会话安全落到选仓库界面。
  - **默认开启、设置可关**(用户要求):插件设置卡新增「面板放置」区块,一枚
    `在主对话区显示 Git 标签页` 开关;落库在既有 row Config(`conversationTab`,
    schema `boolean().default(true)`),翻转即时生效——关闭当场注销座位、开启当场
    重注册,**无需刷新**;宿主无 row Config 时保持开启(那些宿主没有可编辑面)。
  - `dsh.client.inject` 增 `@deepseek-ai/dsh-client-ui-conversation`(该槽的属主
    模块);客户端半仍只 require `react`,无构建不变量未动。
  - 词典 21 门全量新增 `settings.placement.*` 三键,`settings.card.desc` 同步改写。
- **fix(issue #9)远程 Web 访问(非本机)下侧栏与底部 Git 面板打不开,报
  forbidden**。根因在链路:`@linxin666/dsh-remote-web-ui` 的浏览器通道(boot 补丁
  `sf()`)只把宿主自有前缀(`/api/`、`/sidebar/`、`/git/`、`/pet/`)改写到它的
  `/remote/` 代理;插件自有路由 `/dsh-ide-git/api/*` 不在名单里,直连请求落在
  harness 浏览器认证门上,非回环绑定一律 **401/403 'forbidden'**——这正是上报者的
  症状(两处面板都打不开)。修复在传输层:直连请求被 401/403 拒绝时,经
  `/remote` + 完整路径名(以 `document.baseURI` 解析,含挂载前缀与查询串——与
  boot 补丁产出的 URL 形状逐字一致)重试一次;代理应答即切换 **sticky 模式**,后续
  调用直达代理省一个注定失败的往返。回环桌面浏览永远不触发(same-origin 恒可信),
  真正的跨站拒绝也不会被代理掩掉(代理应答仍是 401/403 时维持原错误)。
- **新探针 `scripts/conversation-probe.mjs`**(issue #8/#9 的回归锁):驱动隔离干净
  实例断言 10 项——tab 环出现 Git、点击挂载面板、会话 cwd 出真数据、开关关闭/
  开启的即时移除与恢复(严格语义:环必须在场,不许空过)、直连 403 模拟下经
  `/remote` 代理照常加载(模拟 remote-web-ui 的路由拦截)、以及全程零 pageerror。
- **验证**:`npm test` 90 项全绿(新增三扇门/远程回退/放置词典三组断言);
  `ssr-check` 三态 OK;隔离实例(独立 DSH_HOME + 演示仓库)真机探针 **10/10 全绿**
  (含 `conversation.view` 注册、设置翻转、`/remote` 回退各路径)。

## v0.12.1 — 2026-10-05

**类型**:chore(清理 `dsh.client.inject` 里的死引用 `@deepseek-ai/dsh-client-runtime`)

- **背景**:该包只在 dsh 0.1.0-rc.7 ~ 0.1.1-rc.2 期间存在(当时挂在 `packages/bundle/web-app` 的依赖里),自 **0.1.2-alpha.1 起被官方移除**(Web Client runtime unbundling;npm 上停在 `0.0.1-rc.1`);本插件源码对它已无任何引用,只剩 `dsh.client.inject` 这一条元数据残留。
- **原先的保留理由已失效**:此前复核曾有意保留该条,理由是「避免改变旧宿主排序」——0.1.0-rc.7~0.1.1-rc.2 上它确实是客户端启动图里的真实 row。自 v0.11.0 起本插件宿主下限为 `>=0.1.6-alpha.2`,**该理由保护的那批宿主已不在服务范围内**,死引用因此可安全清除。
- **安全性**:加载器对 `inject` 里无对应 row 的名字本就静默跳过(官方 `packages/client/modules/src/client/system.ts`),而在服务范围(`>=0.1.6-alpha.2`)内该包从未存在 ⇒ 删除前后行为一致,纯元数据清理。
- **验证**:`npm test` 全绿(89 项)。


## v0.12.0 — 2026-09-29

**类型**:fix(AI 写提交信息对思考模型必失败,[issue #7](https://github.com/KannaKuron/dsh-ide-git/issues/7))+ feat(模型 / 思考强度下拉)

- **fix(P0,issue #7)AI 写提交信息报 `[llm-unfinished] the model stopped with
  "max-tokens"`,跟随会话与手填模型都中招**。根因是两个设定相撞:①宿主半硬编码
  `maxTokens: 512`;②DSH 的 llm 适配器把「未指定思考强度」解析为**思考开启 +
  high**(llm-deepseek serialize:`reasoningEffort ?? 连接默认 ?? 'high'`),而
  `max_tokens` 是**思考 + 正文的总输出预算**——high 档思考动辄上千 token,512 在
  思考阶段就烧光,正文一个字没出即被截断(finish `max-tokens`),插件按 fail-loud
  抛 `llm-unfinished`。旁证:DSH 会话调用本身不传 maxTokens(适配器回落连接配置,
  默认 256K,所以会话一切正常);官方 session-title 一次性调用显式
  `purpose: 'session-title'`,适配器把它硬编码解析为思考 off(官方早已确认一次性
  小任务要关思考)。修复两半:
  - **输出上限跟随所选模型配置**:`maxTokens` 不再硬编码——省略时 DSH 运行时自动
    用 `resolveModelInfo().defaultMaxTokens` 垫底(与会话调用同源)。
  - **默认不思考**:设置留空时,宿主半先 `resolveModelInfo` 查该路由 efforts,
    含 `off` 就显式传 `off`(id 读自路由自己的档位表,绝不盲传——运行时会把不在
    efforts 表里的值判 `UNSUPPORTED_REASONING_EFFORT`);服务面没有该方法 / 查询
    失败 / 该路由无 off 一律静默退回适配器默认。用户显式选择的档位永远优先。
- **feat 设置卡「模型」「思考强度」从手填改为下拉**(手填 id 极易拼错,且思考档位
  取值域随 provider 不同):
  - 新增只读路由 `commit-models`(各 provider + 模型目录)与 `commit-efforts`(按
    `provider/model` 查该路由 efforts + 默认档),同走既有信任围栏;
  - 模型下拉:「跟随当前会话」+ 按 provider 分组的模型;已存的手填值不在目录中时
    作为独立选项保留显示(catalog 是咨询性的,路由对未列出 id 放行,手填值继续
    有效);
  - 思考强度下拉:随所选模型联动列出**该路由实际接受的档位**;「跟随会话」时固定
    「不思考(默认)」并禁用(附说明文案);目录 / 档位拉不到或为空时该行退化为
    原手填输入框;
  - select 选中即写:复用 textDraft 乐观机制,写失败回滚并提示(补齐了初版漏掉的
    成功后清 draft,否则宿主侧外部改动会被旧 draft 遮蔽)。
- **诊断升级**:`collectCommitStream` 记录是否出现过 `reasoning-delta`;max-tokens
  且正文为空且确实烧过思考时,错误从裸 finish kind 升级为「reasoning spent the
  whole output budget; lower the reasoning effort …」的自助指引;响应的
  `reasoningEffort` 改为回报**实际生效**档位(用户值 / 'off' / null)。
- 文案:新增 `settings.commit.modelFollow` / `reasoningDefault` /
  `reasoningFollowHint` 三键,`reasoningHint` 语义改为「留空 = 不思考」,21 门
  全量同步(冒烟逐门键集比对通过)。
- 验证:`npm test` 89/89;api 新增「reasoning default is off when offered, and
  never assumed」(四分支:提供 off→传 off / 不提供→不传 / 显式 low 优先 /
  查询失败静默)与「commit-models / commit-efforts」(目录、档位、形状与未知
  provider 拒绝、查询失败回空列表)两组端到端用例,现有「fail loud」用例补 burnt
  变体;冒烟守卫重写(无硬编码输出上限、off 探测、burnt 诊断、两条 picker 路由、
  client 侧下拉文案键);ssr-check 三场景通过。
- 已知边界:「跟随会话 + 显式指定思考档位」组合暂不支持(跟随会话时档位下拉禁用)
  ——设置卡没有会话上下文,取不到会话模型的档位表;需要细选档位的用户请选固定
  模型。

## v0.11.0 — 2026-09-28

**类型**:chore(清理 0.1.6 以前的兼容:删旧设置座位,宿主下限提高到 0.1.6-alpha.2)

- **删旧设置座位**:client 半不再注册 settings-list 旧座位(0.1.6-alpha.1 及更早的「设置 → 插件」卡片);设置卡只挂插件详情页座位(plugins.bundle.config,0.1.6-alpha.2+)。冒烟断言反转为防回归守卫。
- **宿主下限**:engines.dsh 与 peer @deepseek-ai/dsh 从 >=0.1.2-0 提到 >=0.1.6-alpha.2(0.1.6 无正式版,alpha.2 是首个带插件面板配置座位的版本;门禁 includePrerelease 求值,0.1.7-rc.2 放行)。peer floor 守卫断言同步重写(开放下限 + 可选 prerelease 标签 + 双向用例)。
## v0.10.0 — 2026-09-28

**类型**:feat(设置卡对齐生态视觉)

- **设置卡卡片壳**:设置座位此前渲染的是裸表单(标题 + 控件直接平铺),与生态内
  dsh-ptc-cordis-preset / dsh-agent-lang / dsh-gitbash-shell 的折叠卡(pc-card /
  dl-card / gb-card 模式)差异明显。现在同一卡片组件按座位分形态:
  - 设置列表座位渲染**折叠卡**(标题 + 描述 + chevron,默认收起,展开后是动作条勾选
    与 AI 提交信息);
  - 插件详情页(`view === 'page'`)渲染**带标题的平铺卡片**(圆角边框卡 + 卡名
    「Git 工具窗口设置」+ 描述行),与官方详情页的插件卡形态一致。
- 新增 `settings.card.title` / `settings.card.desc` 两组文案键,zh / en 与 19 门
  LOCALES 全量同步(冒烟逐门键集对齐通过)。
- CSS 纪律:卡片壳 radius 全部走 `--dsw-radius-*` token(冒烟守卫抓下一次裸 `12px`)。
- 验证:ssr-check 三场景通过;隔离实例(独立 DSH_HOME + 3099 端口)真机截图确认
  详情页卡片壳渲染,验证后实例已清理。

## v0.9.0 — 2026-09-26

**类型**:feat(AI 写提交信息,issue #6)+ fix(独立验收抓出的三个缺陷)

- **fix(P1,升级用户静默丢设置)旧 `rail.v1` 迁移丢写**:迁移过去用 16 次 `form.set()`
  逐个写、不等待、不合并,紧接着就打 `…rail.v1.migrated = 1` —— 实测 legacy
  `hidden:['refresh','tag']` 只有 `railRefresh` 落盘(`railTag` 丢失),`hidden:['push']`
  **一个字段都没落**,而标记已置位 ⇒ 永不重试。现在迁移走**同一套原子合并写**
  (`writeRailFields` → 一次 `mutate` 多 op),且**只有写入被宿主接受后才打标记**:
  被拒/失败/未就绪时标记不写,下次打开继续重试;已迁移或文档已一致时不再重复写。
  断言:`tests/smoke.mjs`「the legacy rail migration lands every field, or does not
  claim to have run」(多字段全量 op、成功后才置标记、失败不置且重试、已迁移不重跑)。
- **fix(P2)并发单飞窗口漏洞**:`commitBusy` 过去只在 `llm.stream()` 前一行置位,
  `commitRouteOf`(含 `listModels`)、`summary`、两次 `diff` 都在窗口外 —— 同时发 4 个
  POST 会 **4×200 且真的调用 4 次模型**(烧 4 份额度)。现在**进入路由后、任何 await
  之前**即占位,整段用 `try/finally` 释放。断言:`tests/api.test.mjs`「four simultaneous
  clicks spend the model exactly once」(恰好 1×200 + 3×409、provider 只被调用 1 次),
  并保留「流中第二次 = 409」用例防回归。
- **fix(P2)「覆盖当前草稿?」确认框两个按钮无文案**:漏传 `okLabel` / `cancelLabel`
  (其余 7 处同类调用都传了),两个按钮渲染成空串。已补 `confirm.ok` / `confirm.cancel`
  (21 门齐),并加冒烟守卫断言该对话框必须带两个已本地化的按钮文案。
- **fix(小项)**:①`truncated` 不再把「被总量上限丢弃的文件」算作已截断(未送出的文件
  不算截断);②只有 lock / 二进制变更时返回 `only-ignored-changes` 并说明原因,不再说
  "nothing to describe";③紧凑 composer 也**可见**地显示「会消耗你的额度」(原先只有
  按钮的 `title`)。

**类型**:feat(AI 写提交信息,issue #6)

- **提交信息框旁新增「AI 写提交信息」**(`ChangesPanel`,原生右栏与底座两门共享同一
  Panel ⇒ 两种承载面都成立),按钮旁**明示「会消耗你的额度」**(不计入 token-meter
  会话用量)。生成中禁用按钮;已有草稿时**先确认再覆盖**,覆盖后提供**撤销**恢复原草稿;
  失败一律 fail-loud,把宿主的原话与错误码一起显示(不静默、不写空内容)。
- **宿主半新增 `POST /dsh-ide-git/api/commit-message`**,走既有路由与两道信任围栏;
  `ctx.inject(['llm','sessions'])` 软取服务——**绝不写进 `export const inject`**
  (没有 llm 的宿主仍要能加载整个插件,此时该路由返回 501 `no-host-service`)。
- **调用的唯一入口是 `ctx.llm.stream()`**,并且**必须检查终止 `finish`**:适配器抛错会被
  规范化成终止 finish 而不是 throw,不检查就会把「调用失败」当成「模型没说话」(假成功)。
  失败矩阵全部 fail-loud:`no-host-service` / `no-session` / `no-route` /
  `unknown-provider` / `unknown-model` / `busy`(单飞)/ `llm-error`(透传 provider 原文)/
  `llm-aborted` / `llm-unfinished`(max-tokens、tool-calls)/ `llm-no-finish` / `empty-output`。
- **路由**取自会话 `requestHeader()?.config`(与官方 auto-review / session-title 同源),
  未配 key 时不需要用户另配:凭据由适配器自己从 credentials 服务取。
- **输入有预算**:≤12KB 总量、单文件 ≤80 行或 ≤2KB、≤30 文件,丢弃 lock 文件与二进制,
  返回 `truncated` / `dropped` 并在 UI 如实提示「部分变更没有发给模型」。
- **三项设置(用户追加要求)**加进同一张设置卡与行 Config:`commitModel`(留空 = 跟随
  当前会话,填 `provider/model` 固定)、`commitReasoning`(留空 = 模型默认;字段名证据:
  `GenerateOptions.reasoningEffort?: ReasoningEffortId`,`packages/llm/llm/src/types.ts`,
  取值域由适配器按路由给 `LlmModelReasoningInfo.efforts`,故按不透明 id 原样传递)、
  `commitPrompt`(多行,追加在内置提示词之后,**作为数据而非 system 指令**,上限 2000 字符
  并如实提示截断)。用户文本进 `messages[0].content[0].text`,内置安全与格式规则留在
  `system`,不会被覆盖。
- 文案 16 键 × 21 门;守卫:冒烟新增「AI 提交信息保持模型诚实、输入有界」(收流与 finish、
  预算记账、提示词注入边界、回复清理、失败码与单飞),`tests/api.test.mjs` 新增 8 个端到端
  用例(假 llm/sessions 驱动真实路由)。
- **真机(隔离实例)**:按钮渲染与额度提示 ✓;设置卡三字段渲染并落盘到 `cordis.patch.yml` ✓;
  **无凭据点击 → 界面显示 provider 原话**
  (`llm-deepseek: no API key for provider route "deepseek-official"; …`)✓ —— 这条真的走通了
  路由解析 → `llm.stream` → finish 检查 → fail-loud 全链路;**「生成出一段真实提交信息」
  仍未验证**(本机无凭据,按用户要求不申请、不动其 profile)。


**类型**:fix(设置卡的开关不再谎报宿主真值;三处由独立复核抓出)

- **设置卡的开关按「一次原子写 + 写后核对」落盘**(独立复核 task-30 抓出三处):
  1. **16 个开关快速连切会丢写**:55ms 间隔切完 16 个,3 个字段停在旧值,而每个请求
     都回了 200(同样 16 个改成 500ms 间隔则全部落盘)——宿主的持久化周期吞掉了重叠的
     写入。修法不再制造突发:`toggle()` 只记录**每字段的目标值**(`dirty` 存 `Map`),
     由 `FLUSH_MS = 250` 的窗口合并成**一次 `mutate`(多 op 原子提交)**;写后 `reconcile()`
     核对已接受文档,不一致时**重发一次**,仍不一致就回滚开关并提示 `settings.rail.writeFailed`。
  2. **同一开关快速双击只生效一次**:第二次点击落在上一拍的渲染里,从渲染快照合成的
     目标会算成同一个值。修法以控件自身的答复为准(`event.target.checked` 就是目标,
     不再取反),行标签 span 没有控件时回退到**同步意图** `intent.current`。
  3. **「已同意」不等于「已落盘」造成的反向写坏**:乐观意图被确认后会被清掉,flush 若此时
     再读渲染态意图就会取到 `undefined` 并把开关写回错误状态(实测:双击 80ms 后从 `true`
     掉成 `false`)。修法让 flush 只读 `dirty` 里记录的目标。
  4. 宿主把配置设为只读(`writable !== true`)时开关**禁用**并提示
     `settings.rail.readonly`,而不是留一排点了没反应的控件。
- 新增文案 2 键 × 21 门(`settings.rail.writeFailed` / `settings.rail.readonly`)。
- 守卫:冒烟测试新增「一个开关只写自己的字段,被拒就回滚」,把单字段/批量写入、
  只读拒绝、`not-ready` 拒绝、同步意图、目标独立于渲染态、回滚与提示逐一锁死;
  新增真机探针 `scripts/settings-card-probe.mjs`(npm 入口 `probe:settings-card`),
  断言 100ms 内翻转、视觉/行 Config/patch 三方一致且刷新后保持、双击净零、
  16 连切全落盘、零 pageerror。


**类型**:feat(动作条设置搬进官方插件设置面;齿轮按钮跳转插件详情页)

- **动作条配置有了真正的设置项(行 Config)**:宿主半新增 `export const Config`
  (`Schema.object({ railRefresh … railPush })`,每个动作一个 volatile 布尔、默认
  `true`),浏览器经 `ctx.configForms.get('ide-git')` 读同一份文档;设置卡在
  **插件详情页**(`plugins.bundle.config`,key=包名 `dsh-ide-git`)与**设置→插件**
  (`settings.plugin.item`,key=行 id `ide-git`)两处注册同一个组件。旧动作条配置
  (`dsh-ide-git.rail.v1`)首次读取时一次性迁移进 Config(写 `…rail.v1.migrated`
  标记,丢弃排序),之后**单一真源**,不再写 localStorage。顺序固定为 `RAIL_SPECS`
  顺序(用户已确认砍掉排序);新增动作的字段缺失即默认显示,老配置不会让新动作消失。
- **齿轮按钮改为跳转插件详情页**:`ctx.get('pluginNavigation').openBundle('dsh-ide-git')`
  (官方公开面,`ui-plugin-manager/src/client/index.ts:122-128`);服务**软取**,
  拿不到时退回面板内的「动作条设置」弹层——现代宿主上弹层不再出现,老宿主(无
  `configForms`)保持不变。
- 文案:新增 4 键(`rail.openSettings`/`settings.rail.title`/`settings.rail.hint`/
  `settings.rail.unavailable`)× ZH/EN + 19 门 LOCALES。
- 不变量 2 的**明确修订**:宿主半仍只 `import` `node:` 内置模块;唯一允许触达的
  非 node 模块是 `@deepseek-ai/schemastery`,且必须走**带 try/catch 的动态 import**
  (与 `dsh-better-workspace`/`dsh-gitbash-shell` 同款)——它解析不到时只关闭设置面,
  绝不让整行插件消失。冒烟测试把这条写成白名单守卫。

**已知缺陷(未修完,如实记录)**:设置卡里**重新勾选**一个动作后,宿主写入成功
(profile patch 出现 `railStash: true`),但复选框的视觉状态在 6 秒内不翻转
(取消勾选方向正常)。根因未定位完(怀疑卡片被 slot 重挂载导致乐观态丢失 +
镜像快照延迟)。复现:`_work-idegit-ui/probe-settings-card.mjs` 第 4 步。

## v0.8.0 — 2026-09-26

**类型**:feat(issue #5「侧边栏利用率」:三大分区尺寸全部可拖拽,并**按承载面分别记住**——底部工作台/右侧栏各记各的;顺带修掉「面板拖窄后浮层比面板还宽」的不变量 13 缺陷)

- **可拖拽分区(三种 chrome 全覆盖)**:columns 两条竖向分隔条(分支树宽 / 变更宽)、stack 三条(树高 / 变更高 / 历史↔diff)、compact 两条(紧凑树高 / 历史↔diff)。分隔条命中区 8px、视觉是 1px 主题 hairline,hover/聚焦/拖动时高亮为 `--dsw-alias-brand-primary`;`touch-action:none` 让手机上是"拖尺寸"而不是"滚面板";`setPointerCapture` 保证指针拖出命中区也不断线;双击复位、聚焦后方向键 ±8px(Shift ±32px),`role="separator"` + aria-valuenow/min/max。
- **按承载面持久化(`dsh-ide-git.panes.v1`)**:桶 = `chrome:wide|tall`,共 6 桶;每桶存**比例**,渲染时 × 当前容器尺寸再夹取,所以拖窄/拉宽窗口都不会崩。`normalizePanes()` 照 `normalizeRail()` 纪律丢弃未知桶/未知键/非有限数/越界比例,写盘 try/catch,**一次手势只写一次**(pointerup / 键盘微调 / 双击复位)。`treeOpen` 一并持久化(首次仍默认展开,默认行为不变)。
- **clamp 用实测而不是猜**:夹取时用**相邻 pane 的真实盒子**(`data-pane` 标记 + ResizeObserver 后的测量值),不是它的百分比上限——否则内容只有 304px 的变更栏会按 46% 上限预留 414px,把上面的分支树彻底锁死。上下限都有常量:树宽 ≥140px、变更宽 ≥200px、各 pane 最小高 100~120px,并给中间 pane 留 `PANE_MAIN_MIN_W/H`。
- **默认值零漂移**:没被拖过的 pane 继续吃样式表里的 200px / 290px / 36% / 46% / 42% / 55%,只有拖过的才写内联尺寸;双击即回到样式表默认。
- **fix(不变量 13 跟随修复)**:面板可以被拖到比浮层自身最小宽度还窄,而 CSS 里 `min-width` 会压过 `max-width` —— 右键菜单在 172px 的面板里渲染成 200px 宽、溢出面板右缘(任务实测 `withinRoot=false`)。现在菜单/对话框按面板宽度夹取(`min-width:min(200px,calc(100% - 8px))`、对话框补 `box-sizing:border-box` 否则 padding 会加在夹取之外),窄于 compact 阈值时面板加 `dig-root-narrow`,菜单项与撤回浮窗文案改为换行而不是裁切。
- **feat(官方右栏的停靠能力,用户要求本版先体验)**:动作条新增四个视图动作 —— **浮动本页 / 收回停靠**(同一个按钮,文案与图标跟着面板的真实位置变)、**分栏**、**全屏 / 退出全屏**(文案跟 `sidebar.fullscreen`)。接的是 DSH 官方右栏 `ctx.sidebarRight` 的公开面:`float(tabId)` / `dock(paneId)` / `split(paneId?)` / `toggleFullscreen(commandTarget())`;自己的 tab 身份来自座位给的 `props.useTabInfo()`,浮没浮起来则读浮层自己的标记 `[data-dockkit-float]`(该服务只暴露操作、没有布局快照)。**服务只在渲染期可用**(apply 期 `ctx.get('sidebarRight')` 是 undefined,实测 0.1.7-rc.2 真实竞态),所以渲染期读、读不到就没有这四个按钮——**不渲染、不报错、不控制台噪音**;底座通道(dsh-better-sidebar)没有 sidebarRight 的 tab id,因此不接线(拿别人的 tab id 去 float 是错的)。
- **fix(持久化引入的配套缺陷:树开关死锁)**:`treeOpen` 现在会被记住,而 compact 头部那个树按钮原先**只在树开着时渲染**、`RAIL_SPECS` 里也没有树动作 → 树一旦收起(刷新也不再恢复)就只剩清 localStorage 一条路。现在:头部按钮改**双向**(收起后仍渲染为"展开",`aria-pressed` + `eye`/`eyeOff` 图标区分),`RAIL_SPECS` 新增 `tree` 动作让三种 chrome 都能开关(旧配置由 `normalizeRail()` 自动补齐)。这是持久化的配套修复,不是新行为。
- **fix(独立验收抓出的真缺陷 A:宽扁态分支栏被上限钉死)**:`columns` 下面板只有 674~719px 宽时,`200(树默认)+ 290(变更)+ 240(中间 pane 预留)` 根本放不下,旧上限因此算成 **140**——**低于树自己的 200**,而夹取只作用于"用户覆盖值",于是**首次向右拖反而把树从 201 缩到 141 并写进存储**,`aria-valuenow(201) > aria-valuemax(140)` 同源。修法:上限改**两档** —— 先按中间 pane 的预留(`PANE_MAIN_MIN_W/H`)算"理想上限",只有当它落到该 pane **当前盒子之下**时才退到硬地板 `PANE_MAIN_FLOOR_PX`(120);并且上限**永不低于该 pane 当前尺寸**,夹取从此只能"拒绝变大",不能"把没被拖的 pane 变小"。`aria-valuenow` 也过同一窗口夹取,`min ≤ now ≤ max` 自洽。实测(1600×520 → 面板 674×482):修前 201 →(拖 +80)→ **141**,修后 201 →(拖 +13)→ **215**,窗口 `140..215`。
- **fix(独立验收抓出的真缺陷 B:「历史↔diff」分隔条是死控件)**:`diffPane` 少了 `style: paneStyle('diff')` —— 拖它只写存储、只动自己的 aria,而 diff 高度纹丝不动(实测 142px 拖前拖后一样,`.dig-root [style*=px]` 里只有 tree/changes)。同一根因还有第二表现:`columns` 的键集里没有 diff,却照样渲染出一条 **0×0、aria 全 0、`tabIndex=0`** 的可聚焦死分隔条。修法:接上 `paneStyle('diff')`;分隔条工厂加"**没有可用窗口就不渲染**"(该 chrome 没有这个 pane、或 `max <= min` 时返回 null,因此也没有 tab 停靠点)。实测:修后拖 diff 分隔条 132 → 121px,`style="height: 120px; max-height: 120px"` 真的落到 DOM,columns 下分隔条从 3 条(含 1 条 0×0)变成 2 条、`deadGutters=0`。
- **docs**:把两条踩过的环境陷阱写进 `AGENTS.md` —— ①`dsh plugin add file:<仓库>` 装出的 `node_modules/<pkg>/src/` 与仓库文件是**硬链接**,用 `>`/`cp` 就地写会把仓库实现一起打回 HEAD;②`layout-probe.mjs` 的侧栏卡片选择器在 better-sidebar 0.21 上必须用 `data-sidebar-right-guide-entry`(原生门是 `=ide-git`、底座门是 `=dsh-ide-git:panel`,探针两门都兼容)。
- **验证**:`npm test` 71 项(新增 10 项:分桶与 panes.v1 键名、`normalizePanes` 边界、clamp 上下限与"挤不成 0"、分隔条 `touch-action:none`/指针捕获/键盘/双击、浮层宽度夹取、浮层文案键逐语言齐、dock 动作可用性(服务缺失/半残/浮起时 split 关闭)、树开关两向可达、dock 只在原生座位接线、clamp 上限永不低于当前盒子、无用窗口的分隔条不渲染);`scripts/ssr-check.mjs` 三态通过;`scripts/layout-probe.mjs` 退出码 0 且 11 档 chrome 与改动前**逐档一致**(不变量 7 零漂移);新增 `scripts/panes-probe.mjs`(47 项,含验收者的两个最小复现尺寸:1600×520 宽扁态树必须变宽、拖 diff 分隔条高度真的变、全页面无死分隔条)与 `scripts/dock-probe.mjs`(原生门 23 项 / 底座降级门 17 项)真机断言全绿、零 pageerror——停靠侧含"浮动后浮层里就是本面板、按钮变『收回停靠』""收回后回到 pane""分栏 panes=2/dividers=1""全屏模式切换""紧凑头部树按钮收起后仍在且能再展开"——含"拖拽确实改变尺寸 325→396px""reload 后 396px""新会话后 396px""宽扁桶(columns:wide)与窄高桶(stack:tall)互不影响""199px 面板里菜单 191px / 对话框 183px 都在 `.dig-root` 内"。

## v0.7.3 — 2026-09-25

**类型**:chore(适配 dsh 0.1.7-rc.2 展示面:rc.2 新立的四条样式契约——菜单材质归主题所有、elevation 取代「边框+自定义阴影」、单一键盘焦点色、圆角标尺;其余四面复核为零漂移,逐条给依据)

- **复核为零漂移的四面(结论:不改;`src/` 相应位置一字未动)**:
  - **挂载相对 / 子路径访问**。`packages/host/frontend-static/src/index.ts:119` 仍是「在 `<head>` 开标签之后插 `<base href="./">`」,`dsh-v0.1.7-rc.1..dsh-v0.1.7-rc.2` 对该文件**逐字节零 diff**;`packages/host/webserver/src` 的 `ctx.webServer.register({ kind, path, handler })` 与 `packages/client/modules/src`(打包宿主走的 `createRequire(baseUrl).resolve('<pkg>/package.json')` 回退分支)同样零 diff。→ v0.7.1 的文档相对 `API_BASE`(`src/client.js:39`)与 v0.7.2 的两条守卫在 rc.2 依旧正确且依旧必要。
  - **exports / manifest / peer 声明**。rc.2 里 `packages/boot/app-boot/src/plugin-compatibility.ts`(0.1.7 起唯一被强制执行的兼容性检查)与 `packages/util/package-manifest/src` **零 diff**,变化只在 README/i18n 与包版本号。→ `exports["./package.json"]` 与 `@deepseek-ai/dsh >=0.1.2-0`(optional peer)均无改动理由。
  - **slot / injection / locale**。`packages/client/ui-slots` rc.1→rc.2 **源码零 diff**;`packages/client/locale` 的 `register(ns, dicts)` / `subscribe` 契约零 diff。原生侧新增项全部**可选或框架内部**:`SidebarRightGuideEntry.commandId?`(`packages/client/ui-sidebar-right/src/client/tab-registry.ts:63`,可选)、`SidebarRightTabInfo.tab.refreshShortcut?`(同包 `tab-info.ts`,可选)、`SidebarRightTabActions.bindCommands`(同包 `contract/slots.ts`,必填,但本插件**不消费** `actions`——只用 `tabs.register` + `slots.inject/register` + `guide[]`)。`WorkspaceView{path,sessionIds}` 字段逐字未变(NativePanel 取 cwd 那条路径),rc.2 只删掉了本插件不用的 `WorkspaceInitializeDefaultRequest`。
  - **diff 展示 / 语法高亮统一**。rc.2 的改动落在官方 `packages/client/ui-deliverables`(`FileDiff.tsx` 单侧差异改单列、`ChangedFiles.tsx` 单文件改紧凑单行卡)与新增的 `packages/util/code-language` + `ui-primitives/src/code-highlighting.ts`。本插件的 diff 是自绘 **unified 单列**(`diffLines` `src/client.js:3672` + `.dig-diff`),**没有 split 概念**——「单侧差异改单列」在本插件无对应面;本插件也不做语法高亮(纯 +/- 底色),该契约未被消费。变更列表是 IDE 语义的**变更集**(conflicted/staged/unstaged/untracked 分组,`src/client.js:4239`),分组头承载 git 索引语义,故不套用官方「单文件回合卡」的紧凑形态。
- **命中①:菜单材质归还主题(rc.2 新规,这是本版唯一行为变化来源)**。`docs/web-styling.md`「Component rules」新增:**下拉/右键/子菜单/选择菜单必须用 `Menu` 或 `MenuSurface`,材质是主题拥有的 `--dsw-menu-surface-fill` + `--dsw-menu-backdrop-filter`,feature 与 platform CSS 不得覆盖**;没有 `MenuSurface` macOS 不透明背板的自绘浮层改用 `--dsw-specific-menu`(darwin 下 94% 不透明,`design-platform.css` 新增)。旧 `.dig-menu` 三处全违反:自绘不透明 `--dsw-alias-bg-layer-2` 底、把 `--dsh-any-blur-card-panels`(背景插件 token)当模糊源、外加 `1px solid --dsw-alias-border-l2`。现在(`src/client.js:5641-5643`):卡片 `border:0` + `box-shadow:var(--dsw-elevation-prominent,…)` + `--dsw-elevation-stroke-color:var(--dsw-alias-border-l1)`(与官方 `Menu.module.css:12-17` 同款),材质在**隔离的 `::before` 层**(`z-index:-1`+`border-radius:inherit`+`pointer-events:none`,模糊不会把卡片变成 backdrop root / 绝对定位后代的包含块);滚动移到新的内层 `.dig-menu-scroll`,卡片本身仍是面板内 `position:absolute`(不变量 13 不破);卡片带 `data-menu-material="translucent"`,直接吃主题的深色菜单描边重绑(`gradient-shadow-text.css` 的 `body[data-ds-dark-theme] [data-menu-material]`)。
- **命中②:elevation 取代「中性边框 + 自定义阴影」**。同一条规则明令「elevated surface 设 `border:0` 并取 `--dsw-elevation-*`;**绝不**把 `--dsw-alias-border-*` 边框与 lv/elevation 阴影并存」。`.dig-menu`、`.dig-dialog`(`src/client.js:5635`,另按 `docs/ui-radius.md` 取主包围面圆角 `--dsw-radius-panel`)、`.dig-toast`(`src/client.js:5474`)三处的 `border-l2` + 手写阴影全部换成 `border:0` + `var(--dsw-elevation-prominent, <旧的旧值>)`。模态遮罩(`src/client.js:5634`)补 `backdrop-filter:var(--dsw-mask-blur,none)`——rc.2 把该 token 定为 `none`,声明跟随主题、今天是无操作。
- **命中③:单一键盘焦点色 + 指针模态**。rc.2 新增 `ui-theme/src/styles/focus.css`:焦点环颜色统一读 `--dsw-focus-ring-color`(回退 `--dsw-alias-state-business-primary`)、宽度 `--dsw-focus-ring-width`(2px),并且 `html[data-input-modality='pointer'] body :focus-visible:not(:read-write)` 把颜色置透明。旧 `.dig-select:focus{outline:1px solid var(--dsw-alias-brand-primary)}` 既自带颜色又用 `:focus`(鼠标点击也画环)两处都违反。现在改为 `:focus-visible` + 主题色(`src/client.js:5438`),密集顶栏保留 1px 与 inset offset(文档允许「密集表格与工具栏保留 1px」,offset 归组件)。文本框保持「自身反馈」路线并改用共享焦点色(`src/client.js:5509`/`5605`),与官方 `Input.module.css` 的 `outline:none` + `focus-within` 边框同构;主题对 `:read-write` 的豁免也因此成立。
- **命中④:圆角标尺与全圆配对**。rc.2 新增 `docs/ui-radius.md` 与 `base.css` 的 `--dsw-radius-xs/sm/md/lg/xl/panel`;并强制「每个 `border-radius: 999px/50%` 必须同规则配 `corner-shape: round`」(corner-shape superellipse 会压扁胶囊)。本插件所有圆角字面量已换成 token:`6px→--dsw-radius-sm`(H20–28 紧凑控件区)、`5px→--dsw-radius-xs`(18/20px 小图标钮)、对话框 `10px→--dsw-radius-panel`、紧凑菜单外框 `--dsw-radius-md`(R12+4px 内边距+R8 项,正中 `ui-radius.md` 的 compact menu 行)、嵌套内圆角按标准公式 `calc(var(--dsw-radius-sm) - 2px)` 派生;三处 `999px`(`.dig-opchip`/`.dig-badge`/`.dig-ref`,`src/client.js:5481/5552/5565`)补 `corner-shape:round`。**双时代**:每个 rc.2 token 都带 fallback(旧宿主 0.1.2–0.1.6 无这些 token,解析回退到与改动前逐字相同的值)。
- **附带修掉一个既有夹取缺陷(非 rc.2 引入)**:`.dig-menu` 补 `box-sizing:border-box`(`src/client.js:5641`)。此前 `max-height:calc(100% - 8px)` 只夹**内容盒**,4px×2 的内边距漏在夹取之外:底部工作台只有 185px 高时,13 项的分支右键菜单会溢出面板底边。对照实验——同一实例、同一操作,`HEAD`(v0.7.2)打包实测溢出 **6px**(菜单 187px vs 面板 185px),本版改动前 4px;加 border-box 后菜单 177px、`withinRoot=true`、`onScreen=true`(证据 `_verify-idegit/idegit-rc2/out-menu-position-baseline-v0.7.2.txt`)。
- **用户须知:rc.2 上的背景模糊目前不会出现(上游未适配,非本插件缺陷)**。`dsh-any-background@0.3.1` 的 peer 范围逐版枚举到 `0.1.7-rc.1` 为止,rc.2 起宿主的兼容性门禁会**跳过该组合包**并在每次启动打印一次 `skipping profile bundle "dsh-any-background" … incompatible with dsh 0.1.7-rc.2`。本版按 rc.2 的「菜单材质不得被 platform CSS 覆盖」撤掉了对 `--dsh-any-blur-card-panels` 的引用,因此在装了该背景插件的实例上,rc.2 期间**面板本体仍透明、可透出主题,但菜单走主题自身的材质**(darwin 下 94% 不透明底),看不到背景模糊。等 `dsh-any-background` 适配 rc.2 后即恢复。
- **未采纳项(有据)**:官方新增的 `--dsw-alias-toast-bg/--dsw-alias-toast-label`(rc.2 把系统提示统一成两种主题下都偏暗的表面)是给**官方 Toast 调用方**的;本插件的 `.dig-toast` 是面板内联提示条,底色必须跟随面板表面(透明主题 / 背景插件要能透出),改用该 token 会强制不透明深底并连带改掉图标与动作链接配色 —— 故只采纳其中的 elevation 与圆角契约,配色维持面板语义。
- **验证**:`npm test` **61/61** 绿(新增 3 条 rc.2 契约守卫,见下);`node scripts/ssr-check.mjs` 三态通过。`node scripts/layout-probe.mjs`(隔离实例 + 真数据)**退出码 0**:

  | 视口 | 面板宽 | chrome | rail | changes 头部 bleed |
  |---|---|---|---|---|
  | 1600 | 719 | stack | horizontal | 0 |
  | 1440 | 719 | stack | horizontal | 0 |
  | 1280 | 599 | stack | horizontal | 0 |
  | 1120 | 439 | stack | horizontal | 0 |
  | 980 | 523 | stack | horizontal | 0 |
  | 860 | 403 | stack | horizontal | 0 |
  | 760 | 759 | stack | horizontal | 0 |
  | 660 | 659 | stack | horizontal | 0 |
  | 560 | 559 | stack | horizontal | 0 |
  | 460 | 459 | stack | horizontal | 0 |
  | 380 | 379 | **compact** | horizontal | (compact 无该头部) |

  判据:宽度是 chrome 的唯一判据(不变量 7),<400px 必须翻 `compact`;每档 `bleed=0` 即头部不溢出面板;`columns` 需 `width>=600 且 width>=height*1.15`,右侧栏 719×962 达不到比例故维持 `stack`——与 rc.1 基线同形。
- **真机(隔离实例,rc.2 = `dsh --version` 0.1.7-rc.2)**。实例:`DSH_HOME=/Users/kanna/sandbox/dsh-idegit-home`(全新自建,**未动 `~/.dsh` 任何现有 profile**)+ 端口 3231/3232 + `scripts/demo-repo.mjs` 演示仓库(35 提交 / 5 分支 / 13 引用 / 5 处变更);`--dump-config` 确认组合里 `ide-git` **恰好一行**(不变量 11)。**启动配方**:本机自带 runtime node 与预编译 addon 的签名 Team ID 不匹配(`fatal: No usable native binding found`),把 `PATH` 换成 `/opt/homebrew/Cellar/node@24/24.21.0/bin` 即可(用户自己的 `dsh web` 就是这个 node 起的)。
  - **原生右侧栏通道**:表面契约探针 **31/31 PASS**、零 pageerror、零 console error。面板满数据(rail 13 / 分支行 17 / 提交 35 / 变更 5 / 引用 13);菜单卡片 `border:0` + `border-radius:12px` + 背景 `rgba(0,0,0,0)` + 阴影首层 `0 0 0 0.5px`(elevation 发丝),`::before` 材质层 `position:absolute`/`z-index:-1`/`inset:0`/`border-radius:inherit`,滚动在内层 `.dig-menu-scroll`;对话框 `border:0` + `border-radius:28px` + 遮罩 `rgba(0,0,0,.24)` 且 `backdropFilter:none`;键盘模态焦点环 `1px solid rgb(65,118,230)`(= 主题 `--dsw-alias-state-business-primary`)、pointer 模态 `rgba(0,0,0,0)`(rc.2 指针抑制生效);胶囊 `999px` 的 computed `corner-shape` 归一为 `superellipse(1)`(= `round`)而普通控件仍是主题 `superellipse(1.5)`)。
  - **材质四组合矩阵(证明材质归主题所有)**:浅色 `rgba(248,249,250,.58)`、深色 `rgba(67,69,74,.45)`、`html[data-platform=darwin]` 浅色 `…,.94`、深色 `rgba(48,49,54,.94)`;模糊 = 主题 `--dsw-menu-backdrop-filter` = `blur(40px) saturate(1.5)`。旧的 `--dsh-any-blur-card-panels` 覆盖已删除。
  - **底座通道(dsh-better-sidebar 0.21.1,npm 最新)**:`+` 新标签页菜单里 **Git** 在列,底部工作台面板满数据(rail 5 / 分支 17 / 提交 35 / 变更 5)、零 pageerror。**rc.1 条目里记的上游 `turnTail` 槽 bug 在 0.21.1 已修**,该条建议作废。
  - **面板内定位(不变量 13,含 `contain: layout style` 的底部工作台)**:用**真实指针事件**驱动(菜单按 `event.clientX/Y` 定位,合成事件坐标恒为 0,0 会得到假象)——两条通道的分支切换菜单与分支右键菜单全部 `withinRoot=true`、`onScreen=true`。
  - **桌面端**:客户端半为纯 CSS,桌面渲染进程与 web 共用同一套 shell 资产与同一份 ui-theme token;`html[data-platform='darwin']` 分支已用上面四组合矩阵在真机实测,`dsh-app://app/` 文档基址与本次改动无关(v0.7.2 已锁测试)。**桌面 Electron 加载由 Lead 在集成阶段确认**(本轮不在打包客户端里直接起第二实例,避免抢 `--user-data-dir` 单例锁、扰动用户正在用的桌面端)。
  - **证据**:`/Users/kanna/sandbox/_verify-idegit/idegit-rc2/`(12 张浅/深截图 + 5 个可重跑探针脚本 + 各探针原始输出)。**该目录在仓库之外,属临时取证目录,不随本仓库提交。**

### 顺带修复(既有缺陷,非 rc.2 适配项;与上列改动解耦,可独立回退)

- **菜单在受限高度下溢出面板底边**:`.dig-menu` 补一行 `box-sizing:border-box`(`src/client.js:5641`)。`max-height:calc(100% - 8px)` 原本只夹**内容盒**,4px×2 的内边距漏在夹取之外——底部工作台只有 185px 高时,13 项的分支右键菜单底部会伸出面板。**证明是既有缺陷**:把 `HEAD`(v0.7.2,未含本版任何改动)打成 tarball 装进同一隔离实例、同一操作,菜单 187px vs 面板 185px,**溢出 6px**;本版改动前 4px(材质层去掉了 1px 边框);加 border-box 后 177px,`withinRoot=true`、`onScreen=true`,两条通道都过。证据:`_verify-idegit/idegit-rc2/out-menu-position-baseline-v0.7.2.txt`(基线)与 `out-menu-position-{native,workbench}.txt`(修复后)。冒烟同步加一条断言:菜单必须 `box-sizing:border-box`,且 `max-height/max-width` 必须保持 `calc(100% - 8px)`——两者一起才等于「卡片整体落在面板内留 4px 边」。

## v0.7.2 — 2026-09-23

**类型**:chore(适配 dsh 0.1.7-rc.1:契约复核零漂移 + 补齐版本兼容性声明与两条回归守卫)

- **rc.1 契约复核(结论:本插件消费的官方契约零漂移,`src/` 未改一行)**。`apps/web` / `packages/host/frontend-static` / `packages/host/webserver` / `packages/client/*` 在 `dsh-v0.1.7-alpha.2..dsh-v0.1.7-rc.1` 区间只有 `package.json` 版本号变化——`<base href="./">` 的注入点(`packages/host/frontend-static/src/index.ts:116-120`,插在 head 开标签之后、所有资源引用之前)与 `ctx.webServer.register({ kind, path, handler })`(`packages/host/webserver/src/index.ts:166`)逐字节未变,所以 v0.7.1 的挂载相对 `API_BASE` 在 rc.1 依旧正确(真机证据见下)。`sidebar.right.pane.tab`(keyed/session)、`SidebarRightTabDefinition` / `SidebarRightGuideEntry`(`packages/client/ui-sidebar-right/src/client/tab-registry.ts:61-135`)、`WorkspaceView{path,sessionIds}`(`packages/api/workspace-controller/src/types.ts:18-30`)、`locale.register(ns, dicts)` 与 `dsh.client.inject` 四个包名全部健在。
- **新增 `@deepseek-ai/dsh` peer 声明(取值与 `engines.dsh` 逐字相同:`>=0.1.2-0`)**。rc.1 起版本兼容性检查是**唯一被强制执行**的机制,而它只读 `peerDependencies` 里 `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` 的 range(`packages/boot/app-boot/src/plugin-compatibility.ts:61-80`),`engines.dsh` 一个读取方都没有——声明留在 engines 里等于永远被放行,等于把这个事实写在了没人看的字段上。范围取**开放下界**:0.1.7 是唯一带检查机制的版本线,`>=0.1.2-0` 对 0.1.7 起的任何宿主(含 rc/alpha 预发布)恒真,所以**不可能**因此禁用一台本来能跑本插件的宿主;反过来,枚举式 range 会踩 `dsh-any-background@0.3.0` 在 rc.1 上被拒、用户被迫授予版本例外的那个坑。官方 profile 模板自带 `autoInstallPeers: false`(`packages/boot/app-boot/src/profile.ts:200-211`,注释原话:插件的 peer 走运行时解析、不装第二份),桌面端同理(`apps/desktop/src/project-manager.ts:33`),所以这条 peer 不会被 pnpm 拉进 profile。**同时把该 peer 标进 `peerDependenciesMeta.optional`(与已有的 `dsh-better-sidebar` 同款)**:门禁只读 `peerDependencies`、不读 meta,但一旦有人用 `autoInstallPeers` 默认开启的 pnpm/npm 工程安装本包,包管理器会去 registry 解析这个 range——而 `@deepseek-ai/dsh` 已发布的 26 个版本**全是 prerelease**、普通 range 按 semver 排除 prerelease,会让整单安装以 `ERR_PNPM_NO_MATCHING_VERSION` 失败;optional peer 不会被自动安装,危害消失而门禁照常(冒烟断言锁死)。
- **退回一条:`engines.dsh` 的旧宿主语义不变**。0.1.0…0.1.6 没有兼容性检查,peer 对它们完全不可见,双 era 运行时探测一行未动。
- **冒烟补两条守卫(防回归)**。① `exports["./package.json"]` 必须存在:v0.5.6 的真身——桌面渲染进程走 `createRequire(baseUrl).resolve('<pkg>/package.json')` 回退分支(`packages/client/modules/src/index.ts:886`,遵守 exports map),缺这一行客户端半**永不进启动图且宿主日志全绿**;这个坑当年只修了、没上锁。② `@deepseek-ai/dsh` peer 必须与 `engines.dsh` 同值、且是 `>=X.Y.Z-0` 开放下界,并对 `0.1.2 / 0.1.6 / 0.1.7-alpha.1 / 0.1.7-rc.1 / 0.2.0` 逐版断言真能满足——把「不许再枚举版本」写成测试,而不是注释。
- **挂载相对那条断言补上桌面文档基址**:桌面渲染进程 `dsh-app://app/` 不注入 `<base>`(官方架构笔记 `2026-09-14-web-document-relative-app-routes.md` 第 25 行:该 origin 的文档目录本来就是根),所以相对写法必须与它取代的绝对写法解析出**同一个 URL**;v0.7.1 只在文字里断言过「桌面端语义不变」,现在锁进测试。
- **验证**:`npm test` 58/58 绿;`node scripts/ssr-check.mjs` 通过;`node scripts/layout-probe.mjs`(隔离实例 + 真数据)十一档宽度 chrome 正确、零 pageerror;真机双通道见下条。
- **真机(rc.1 = 0.1.7-rc.1-46a7f68,隔离 DSH_HOME + 3114/3116/3117,演示仓库)**:原生通道面板满数据渲染(rail 13 按钮 / 分支行 11 / 引用 13 / 图谱节点 99 / 提交 35 / 变更 5 行),零 pageerror、零 console error;底座通道(dsh-better-sidebar 0.19.1)侧栏页签条里 **Git** 页签在列、点开同样是 13/11/13/99/35/5 的满数据面板;严格剥前缀反代(`/dsh/*` 外一律 404,官方 `apps/web/tests/prefix-proxy.ts` 同款)下 `document.baseURI` = 挂载目录,**挂载相对 fetch 200 ok=true repos=1**,而旧式绝对 `/dsh-ide-git/api/repos` 被反代 404(issue #4 的失败形态),证明 v0.7.1 的修法在 rc.1 依旧必需且有效。
- **已知上游问题(与本插件无关,已复现)**:npm 上的 `dsh-better-sidebar@0.19.1` 在 0.1.6 起就注册不了 `conversation.chat.turnTail`——该槽在 0.1.5-rc.1 是 `kind: 'chain'`,0.1.6-alpha.2 起改成 `kind: 'list'`,而 rc.1 的 `packages/client/ui-slots/src/index.ts:1230` 要求 list 槽必须带 `options.id`,底座的 `src/client/intercept.tsx:113-114` 只给了 `select`。结果:客户端 apply 抛错、整个 shell 卡在「选择工作区」。本次仅在我自己的隔离 profile 里给底座副本补了 `id` 以完成底座通道验证(**用户 profile 一字未动**);底座发新版前,rc.1 上装了 0.19.1 的实例建议先禁用底座,本插件会自动落到原生右侧栏。

## v0.7.1 — 2026-09-23

**类型**:fix(前端子路径访问支持;issue #4,by @shuangji66)

- **现象**:dsh 0.1.7 起 index 注入 `<base href="./">`(文档 base 冻结为页面加载所在的挂载目录),官方支持「源站根目录 + 剥前缀反代子路径挂载」两种形态;本插件客户端 `API_BASE = '/dsh-ide-git/api'` 是**源站绝对路径**,在子路径挂载下 fetch 会逃出挂载前缀(`/<挂载>/dsh-ide-git/api/*` 变成 `/dsh-ide-git/api/*`),被严格反代 404。
- **修复**:`API_BASE` 改为**文档相对**的 `'dsh-ide-git/api'`——fetch 按 `document.baseURI` 解析,与宿主自家客户端姿势一致(file-upload 的 `FILE_UPLOAD_ROUTE` 去前导斜杠 + document base 解析)。挂载内落在 `<挂载>/dsh-ide-git/api/*`(剥前缀后正中宿主注册的上游路由),源站根目录解析结果与旧版逐字节相同。**宿主半零改动**;桌面端(同构 shell)语义不变。
- **验证**:冒烟新增回归测试「client API base is mount-relative」(断言常量不得以 `/` 开头 + 以浏览器同款 `new URL` 数学在 `/dsh/` 挂载与源点根两种 base 下真实解析),57/57 全绿;`ssr-check` 通过;真机验证用 npm 发行版 `@deepseek-ai/dsh@0.1.7-alpha.2` + 独立 DSH_HOME(3099)+ 严格剥前缀代理(4099,`/dsh/*` 外一律 404):挂载内相对 fetch **HTTP 200 ok=true**、旧式绝对 fetch **404**(精确复现 issue #4)、源站根目录新旧 fetch 均通(向后兼容)。UI 层挂载验证受阻于依赖底座 **dsh-better-sidebar(omdsh-dev)同款绝对路径 fetch**(`/sidebar/api/shell.get` 等在挂载下 404)——上游问题,与本插件无关,已另行反馈。
- 相关:[issue #4](https://github.com/KannaKuron/dsh-ide-git/issues/4)。

## v0.7.0 — 2026-09-22

**类型**:feat(适配 dsh v0.1.7-alpha.1 展示面)

- **插件管理页展示资产**(dsh 0.1.7 新特性):新增 `icon.svg` + `locale/{en,zh}.json` 多语言标题/描述;旧宿主完全忽略,单包双时代。
- **修复:仓库选择器里同一子模块出现两行**(git 2.54 / Apple Git-157 实测触发):`pathIdentity` 只做斜杠归一,没归一符号链接拼写——`git rev-parse --show-toplevel` 解析出 `/private/var/...`,目录扫描保留 `/var/...`,同一检出以两种身份各成一行。现在身份键经 `realpathSync` 折叠(不可解析时回退斜杠归一形);子模块行仍随后构建、按身份键胜出,名称保持 repo 相对路径。tests/repos 的「reports the workspace repository and every submodule」「a checkout reachable two ways appears once」两项恢复全绿。
- **0.1.7 兼容性复核**:宿主半 `webServer.register({ kind: 'prefix', ... })` 契约不变;客户端两通道——betterSidebar Tab 注册与原生 `sidebarRightTabs` + `sidebar.right.pane.tab` 键槽——在 0.1.7 源码中逐一核对均健在;`useWorkspaces`/`useSessions` 标准注入面无漂移;本插件不消费任何被 0.1.7 移除的 API(settings.register/SettingsScope/settingsScope 服务、workspaceFiles 旧 base64 接口、目录预设机制)。
- 冒烟/api/graph/repos 四层测试全绿。

## v0.6.0 — 2026-09-20

**类型**:feat(git 子模块作为独立仓库出现在仓库选择器;PR #3,by @sitns)

- **子模块可以点选了**(桌面 Git 客户端行为):git 把每个子模块记成独立工作树(自己的 HEAD / 索引 / 分支),父仓库只看到一个 gitlink 行。新增 `collectSubmoduleRepos(root, depth, prefix)`:以 `git submodule status --recursive` 取登记路径(**未初始化的在表内但没有工作树,不成为可选行**),逐层递归到深度 2,工作树校验(`rev-parse --show-toplevel`)并发执行。
- **`scanRepos(cwd)` 统一发现通道**:工作区自身 + 目录扫描子仓库 + **每一个已发现仓库的子模块**——容器工作区(自身不是仓库、装着多个检出)也能经此把子模块列出来。结果按归一化路径去重(Windows 大小写不敏感;**子模块行覆盖目录扫描行**,因其 name 带仓库相对路径、重名可区分),分支查询并发,按 cwd 缓存 60 秒(面板高频轮询 vs 每个检出一次 spawn;贡献者实测首次扫描 4.6s → 缓存命中 1.9ms)。
- **行对象新增 `label`(短名)与 `submodulePath`**;子模块行的 `name` 为仓库相对路径,`kind` 仍为 `'nested'`,**客户端零改动**(RepoPicker 已按该 kind 渲染「子仓库」)。选中后该路径作为 `repoRoot` 随每次请求下发,宿主 `repoRootOf()` 优先采用,所有 git 方法自然作用于该子仓库。
- **行为变化须知**:扫描结果按 cwd 缓存 60 秒——新 clone 的仓库 / 新初始化的子模块最多 1 分钟后才出现在选择器(此前每次实时);列表总量上限 60 行、子模块登记上限 400;排序键从 name 改为 path。
- **验证**:新增 `tests/repos.test.mjs` 6 项(临时真实仓库夹具,Git ≥ 2.38 需 `protocol.file.allow=always`;「已登记未 checkout」用 `update-index --cacheinfo 160000` 造真实 gitlink 状态):双子模块各自分支与短名、子模块路径绑定 summary / branches 生效、容器工作区列出检出、双路发现去重、未初始化子模块不出现;全量 56/56(本机 Windows + git 2.55 实测);`isRepo` 语义不变(仅工作区自身是仓库时 true);WRITE_METHODS 未动(`repos` 保持只读、不进写队列)。

## v0.5.6 — 2026-09-20

**类型**:fix(npm 安装后在打包宿主上插件完全不出现;贡献者报告,issue #1 / PR #2,by @sitns)

- **现象(用户实测,DSH Desktop 2.0.13 + npm 安装 0.5.5)**:插件在设置里显示已启用、宿主 Git 路由活着(`/dsh-ide-git/api/*` 打到信任围栏返回 403 而非 404),但 better-sidebar 的 `+` 新建标签页列表与 DSH 原生右侧栏 Guide 页**都看不到 Git 入口**——宿主半区加载成功,客户端半区从未到达浏览器,控制台与宿主日志**零报错**。
- **根因**:`package.json` 的 `exports` 只声明了 `.` 与 `./client`。`@deepseek-ai/dsh-client-modules` 组合器在 loader 没有内部 `resolveSync` 时(**打包宿主正是这条路径**)走 `createRequire(baseUrl).resolve('<pkg>/package.json')` 回退分支定位包清单,该解析抛 `ERR_PACKAGE_PATH_NOT_EXPORTED`,`resolveMeta()` 把这一行当作「未声明 `dsh.client`」**静默跳过**(`pkgMeta` 置 null,不抛不告警)。开发环境(本地编译 `dsh web`,loader 有内部 resolver,走 `nearestPackage` 分支)不受影响,所以联调从未暴露。
- **修法**:`exports` 补一行 `"./package.json": "./package.json"`。这是生态既有惯例——`dsh-scratchpad` / `dsh-better-sidebar` 的 `exports` 都带该键,所以同一 profile 里只有本插件中招。
- **验证**:npm 上的 0.5.5 与修复版分别装进干净目录跑 `createRequire` 探针——0.5.5 解析 `dsh-ide-git/package.json` 必抛 `ERR_PACKAGE_PATH_NOT_EXPORTED`(`./client` 正常,解释了开发环境为何无恙),修复版两项全 OK;三层测试 50/50 绿。
- 相关:#2 顺带把 `tests/repos.test.mjs` 写进了 test 脚本(该文件随 #3 落地);Node 24 的 `node --test` 对不存在的文件静默跳过,两个 PR 分先后合并不影响 CI。

## v0.5.5 — 2026-09-19

**类型**:fix(图谱断线/无端点分叉的真身 + 最后一处原生下拉;用户二次报告)

- **图谱「断开的线 / 无端点的多余分叉」真身不是 lane 算法,是同一段画了两遍**:v0.5.4 修掉窗口外父提交占道之后,用户仍在合并行看到一个悬空的小横钩(红圈处)。几何取证(逐行 dump 线段/边/圆点坐标)定位到:一行里**新开**的 lane,既被**边曲线**画到行底,又被**竖线**从行中线画起——两段叠在一起,shapes 出一个「凭空开始」的钩子。现在把竖线决策抽成纯函数 `laneSegments(row, height)`:**被本行边曲线打开的 lane 不再画竖线**,连接完全交给曲线,下一行的竖线从自身顶边开始,严丝合缝。`GraphCell` 只消费这个函数,几何从此可单测。
- **分支线的优先顺序定死并实现(用户提问)**:① **当前分支固定最左列**——`buildRows` 预先把含 HEAD 的提交哈希放进 lane 0,它到场时必然占住 0 号列(即使它不是最新提交,例如按时间正序或筛选之后);② 其余 lane 按**分支尖端在历史里出现的位置**从左到右填,也就是**越新的分支越靠左**;③ 合并回主干的分支线在合并点收束(圆点在合并提交上);④ 窗口外的父提交不占道,线在最后一个已加载提交处收束。
- **最后一处原生 `<select>` 也换掉**:历史筛选条的 分支 / 用户 / 日期 三个下拉此前是原生控件,弹出层由操作系统绘制,深色半透明面板上仍是系统浅色列表(v0.5.4 只换了顶部两个,用户指出「只有上面替换了」)。现在统一为 `FilterSelect`:**按钮 + 面板内菜单**(与顶部切换器同一套 openMenuAt:面板内定位、边界夹取、磨砂表面),当前值高亮打勾,按钮上只显示 `维度: 当前值`,激活时变主题色。全库 `E('select')` 归零。
- **验证**:三层测试 50/50(新增两例:被边打开的 lane 不得出现中线上起步的竖线;HEAD 不在最新位置时仍占 0 号列);SSR 自检绿;隔离实例真机复现→修复对比(同一仓库 `DSH-better-sidebar` 675 提交 / 59 分支,合并行钩子消失、筛选下拉为面板内菜单、零 pageerror)。
- 相关:图谱几何的「一行一 SVG、行间像素对齐」约定见 v0.2.0/v0.4.1 条目;lane 顺序规则自此固定,改 `buildRows` 前先看本条。

## v0.5.4 — 2026-09-19

**类型**:fix(用户实测四项:空态误报、下拉不可读、图谱 lane 爆炸与断线)

- **① 点开面板先闪「这个工作区下没有找到 Git 仓库」**:repoState 还是 null(工作区扫描在飞)时,顶部仓库槽与主体已经在渲染「没找到仓库」的结论——而 repos 是**深度受限的目录遍历**,一个装着多个检出的工作区要扫几秒,那句判决就这么挂在屏幕上,看着像最终答案。现在扫描期间是**中性加载态**(复用既有的 status.loading),「没找到」只在扫描真的返回空之后出现;另外 cwd 缺失(没有绑定工作区)时立即落一个空结果,不会卡在加载态转圈。
- **② 仓库 / 分支下拉在暗色半透明面板上看不清**:两者是原生 `<select>`,弹出层由**操作系统**绘制,主题 token 和背景插件(透明/磨砂)对它完全无效,深色面板上摊开的是系统浅色列表。现改为**面板内菜单**:复用 openMenuAt / ContextMenu 那一套(面板内定位、按面板盒子夹取、浮层自带滚动),表面与右键菜单同一块磨砂材质;仓库项带分支名、当前项高亮,分支项单击即 checkout(与原 select 行为一致)。历史筛选条里的原生 select 保留,但补了 option 兜底配色。
- **③ 分支一多,图谱把提交信息挤出面板,而且每条都成了独立平行线**:根因在 lane 分配——日志是**窗口**(每页 120 条),buildRows 却把**窗口外**的父提交也停在 lane 上;那个哈希永远不会再出现,于是这条 lane 永久占位、每个分支尖端再占一条新 lane,线一路画到底,窗口边界还留下断头的悬空段。现在先收集窗口内哈希集合,**窗口外父提交不再占道**(边在该提交处收束,不再有悬空段),只有窗口内父提交才继承 lane;lane 数量随之回落到真实的并发分支数。
- **④ 图谱宽度封顶**:渲染层新增 GRAPH_MAX_LANES = 7,超出上限的 lane 折叠进最后一列——即使遇到极端分支密度,图谱总宽也封在 106px,提交信息列不会再被挤走。
- **自检补盲(真机抓到的一次 near-miss)**:GraphCell 引用 GRAPH_MAX_LANES,而常量那一处编辑**只断言未落盘**——冒烟与 SSR 自检都不执行图谱行(空态没有提交),两者全绿而真机每次打开面板都 ReferenceError,被 better-sidebar 的错误边界吞掉(表现是「面板打不开」)。新增 graph 测试:**GraphCell 读取的每个模块级常量都必须在客户端半里真的有声明**;SSR 自检的空态断言同步改为加载态(dig-empty,不再是 dig-picker)。
- **`scripts/layout-probe.mjs` 适配新宿主**:0.1.6 不再有「展开底部面板」入口(面板住在右侧栏 dock 里),旧的 `展开底部面板` + 哈希类名(`.nArs4W_*`)全部失效。探针改为**打开右侧栏 → 点 Git 卡片**,并改为**按视口宽度扫档**(宽度是 chrome 的判据,见不变量 7);判定项不变(pageerror 门 + changes 头部溢出)。实测 1600→380 十一档:宽度 <400 时正确翻 `compact`,每档 `bleed=0`、零 pageerror。
- **验证**:三层测试 48/48;隔离实例(独立 DSH_HOME + 3099,只挂 better-sidebar 与本插件)真机确认——面板正常挂载且零 pageerror、仓库下拉为面板内磨砂菜单且落在面板盒子内、图谱每行宽度 ≤106px、切换到 171 提交 / 6 条合并分支的夹具仓库后 lane 会合并、窗口底部无断头段。

## v0.5.3 — 2026-09-18

**类型**:fix(原生座位的时序竞态:apply 早于服务就绪时静默漏注册)

- **现象(用户实测,桌面客户端 + 干净实例)**:没有 better-sidebar 的宿主上,原生右侧栏「开始」页**看不到 Git 卡片**,控制台**零错误**——插件看起来装好了、启用了,就是没有入口。
- **根因**:`hostNatively()` 用 `ctx.get('sidebarRightTabs')` **同步探测**服务;本插件的 apply 可能早于 ui-sidebar-right 提供该注册表(桌面客户端与干净实例都命中),探测得到 undefined 后**直接 return**,而且没有任何重试路径——原生座位永不注册。对照:better-sidebar 通道用 `ctx.inject(['betterSidebar'])` **等待服务**,所以同一份代码在有底座的宿主上从不出问题。v0.5.2 的运行时回落之所以能通过,是因为回落发生在服务全部就绪之后,恰好绕开了这个竞态。
- **修法**:原生通道也改为 `ctx.inject(['sidebarRightTabs', 'slots'], …)` 等待两个服务就位再注册,注册体放进 `nativeCtx.effect`;fiber 句柄取代旧的 `disposeNative` 闭包(better-sidebar 接管时 `takeNativeDown()` 撤下原生座位,语义不变)。
- **自检补盲**:SSR 自检的 fake ctx 过去用「同步 get + inject 永不回调」模拟无底座宿主,恰好把这个竞态模拟没了;现在它同时建模两种等待——better-sidebar 永不到达、原生两服务到达并触发回调。**复现与验证**:干净实例(只挂本插件)复现「无 Git 卡片、零报错」→ 修复后同一实例原生右侧栏出现 Git 卡片。
- 相关:不变量 6(两通道互斥)不变;这条是「等待服务」纪律从底座通道补齐到原生通道。
## v0.5.2 — 2026-09-18

**类型**:fix(运行时禁用底座后,面板从两侧栏一起消失)

- **现象(用户实测)**:同时装着 dsh-better-sidebar 与 dsh-ide-git 时,在插件面板里**禁用 dsh-better-sidebar**,Git 面板在 DSH 原生右侧栏里也不出现了——两条通道同时失效,除非刷新页面。
- **根因**:v0.4.0 的两通道选择是**一次性**的。better-sidebar 在场时走 Tab 通道(`hostedByBetterSidebar = true`),原生座位从未挂载;而 `ctx.inject(['betterSidebar'])` 的回调只在「服务可用」时执行,基础被禁用后 cordis 卸载该回调创建的 effect(Tab 注册随之撤销),**但没有任何代码路径把原生座位补回来**——`if (!hostedByBetterSidebar) hostNatively()` 只在外层 apply 时跑过一次,而 apply 的 fiber 不依赖 betterSidebar,不会重载。
- **修法**:把 Tab 注册改成显式 effect(`registerTab` → 返回清理函数),在清理函数里撤 Tab、复位 `hostedByBetterSidebar`、调 `hostNatively()` 回落原生座位。cordis 的依赖语义保证这条清理恰好在基础的服务消失时运行,基础回归时同一 inject 重新触发、回调里的 `disposeNative()` 分支再把原生座位撤下(两通道互斥不变)。
- **回归守卫**(冒烟测试):断言清理函数存在、复位 `hostedByBetterSidebar = false`、清理路径调用 `hostNatively()`;SSR 自检三条(native seat / Tab / workspace-less)全绿。
- 相关:不变量 6(两条通道互斥、自动选)语义不变,只是把「自动选」从一次性快照升级为随服务生命周期变化。
## v0.5.1 — 2026-09-15

**类型**:fix

- **语言切换现在实时生效**(用户提问暴露的缺陷):v0.5.0 把词典选在了 `apply()` 里一次性算好,于是用户在 DSH 设置里换语言之后必须**刷新页面**才生效 —— 而 DSH 的 locale 偏好本来就是实时推送的。现在:
  - `translatorOf(ctx)` **每次查表重新解析**语言(按 tag 缓存,一次字符串比较),那个 `const dict = dictionaryOf(ctx)` 的一次性捕获已删除;
  - 新增 `LocaleLive` 包装组件**订阅 `ctx.locale.subscribe`**,DSH 的 snapshot 一变就重渲染面板 —— 这是 DSH 官方组件的做法,面板不是 DSH 的组件,所以自己订阅;
  - 两条通道(better-sidebar 的 Tab 与 DSH 原生右侧栏座位)都走这层包装。
- 冒烟测试相应加强:断言 `t` 是**实时**查表(`translatorOf(ctx)`)、`dictionaryFor` 存在、面板订阅了 `locale.subscribe`,并显式禁止 `const dict = dictionaryOf(ctx)` 这种一次性捕获再回来。
- 兼容性:未覆盖的语言(包括 DSH 将来新增、而我们没有词典的)一律回退英文 —— 英文始终是键完整的那本,不会露出键名,也不会串到中文。
- 只改客户端半:**硬刷新页面即可,不需要重启**。

## v0.5.0 — 2026-09-15

**类型**:feat

- **界面支持 21 种语言**(按 DSH 官方 `ctx.locale` 规范 + dsh-better-sidebar 的词典规范实现):简繁中文(含 `zh-HK` / `zh-MO` / `zh-TW`)、英语、日语、韩语、德语、法语、意大利语、葡萄牙语、俄语、荷兰语、波兰语、瑞典语、土耳其语、印尼语、越南语、泰语、印地语、阿拉伯语。
  - 语言跟随 `ctx.locale` 的 active(宿主侧偏好优先,浏览器语言兜底)并**实时切换**;解析顺序是「精确 tag → 主语言子标签 → 英文」,`zh-Hant-*` 归到港式繁体。
  - 词典同时注册进 DSH 的 locale 注册表(`ctx.locale.register('dsh-ide-git', …)`),宿主侧消费者读到的与面板完全一致。
  - **英文始终是键完整的那本**:任何未覆盖的语言都回退英文,不会露出键名。
- **结构**:中文与英文是文件内的 `ZH` / `EN`,其余语言在 `LOCALES` 表里一门一条,每条前面有一行 `/* locale: <tag> */` 标记;查找从「中文就 ZH、否则 EN」改成表驱动的 `dictionaryFor()`。加一门语言现在是追加一个条目,不改任何逻辑。
- **新增守护测试**:冒烟测试强制每本词典的键集与中文**完全相等**——缺键会静默回退英文,面板就成了半翻译状态,这正是它要挡住的(上游 dsh-better-sidebar 用同一条规则,`tests/locales.spec.ts`)。
- 代价是客户端半从约 90 KB 涨到 **316 KB(gzip 后 70 KB)**:DSH 的客户端半是无构建单文件,词典只能内嵌,不能像上游那样切懒加载 chunk。
- 语言文案为机器辅助翻译,欢迎在 issue / PR 里修正——每门语言只改一处,互不影响。
- 只改客户端半:**硬刷新页面即可,不需要重启**。

## v0.4.2 — 2026-09-15

**类型**:chore

- **接入 npm 发布通道(Trusted Publishing / OIDC)**:新增 .github/workflows/npm-publish.yml(node 24 + id-token: write,零令牌);npm 侧已登记 Trusted Publisher(repo=KannaKuron/dsh-ide-git,file=npm-publish.yml,permissions=publish)。此后 Release published 自动发 npm;日常发版 = 更新 CHANGELOG → npm version → push --tags → gh release create(家族惯例,详见工作区总纲「通用发布流程」)。**v0.4.1 为手动 bootstrap 首版**(npm login 令牌建包,无 tag、无 Release);发布后 npmmirror 同步:curl -X PUT https://registry.npmmirror.com/dsh-ide-git/sync。
- **测试夹具跨平台修复(Windows)**:api.test.mjs 临时仓库显式固定 core.autocrlf=false + core.eol=lf——Windows 上 Git for Windows 的系统级 autocrlf=true 会让 discard/undo 检回的文件 LF→CRLF,字节级断言全挂(macOS/Linux/CI 不受影响);夹具不再继承宿主行尾策略,43/43 全绿。
- 相关:[Release v0.4.2](https://github.com/KannaKuron/dsh-ide-git/releases/tag/v0.4.2)

## v0.4.1 — 2026-09-15

**类型**:fix

- **修掉提交图谱里"合并不该分叉"的线头**(用户报告:橙色那条合并回蓝色之后,上面还留着一小截自己的颜色,看着像凭空分了个叉)。根因在 `buildRows` 的第一父处理:它**无条件**把 `parents[0]` 放回提交自己那条 lane,而那个父提交**早就挂在别的 lane 上**了——于是自己的 lane 被继续占着,线头一路画下去。现在只有当第一父**还不在图上**时才继承 lane;已经在别处时,自己的 lane 当场结束(`lanes[lane] = null`)并画一条边跨过去。普通直线的连续性不受影响(父不在图上 → 照旧继承)。
- 新增 `tests/graph.test.mjs`:把 `buildRows` 从客户端半**原样提出来**(它是纯函数,不闭包任何东西)用真实数据驱动,核心不变量是**"没有幽灵 lane"——一行留在某条 lane 上的提交,必须在后面某行落回同一条 lane**。4 条用例覆盖:向左合并、直线连续、merge 开 lane 再收回、同一个父不被停两次。
- 这条测试**用旧行为验证过会失败**:把第一父逻辑临时改回 v0.4.0 的写法,4 条里 3 条变红——正是用户看到的那两个症状。
- 只改客户端半:**硬刷新页面即可,不需要重启**。

## v0.4.0 — 2026-09-15

**类型**:feat

- **插件现在可以单独安装**(用户要求:保证只装我们插件的用户也没问题)。此前本插件是 dsh-better-sidebar 的消费插件,底座不在就什么都不挂;现在客户端半有**两条通道**,互斥且自动选择:
  - 底座在场 → 注册进它的 Tab 系统(右侧栏 + 底部工作台),行为与之前完全一致;
  - 底座不在 → 直接注册 **DSH 原生右侧栏**座位(`ctx.sidebarRightTabs.register` + keyed slot `sidebar.right.pane.tab`),右侧栏 Guide 页出现 **Git** 胶囊,点开就是同一个面板;
  - 底座**晚到**也不怕:改用 `ctx.inject(['betterSidebar'], …)`,服务出现时顶掉原生注册、改挂到它那边。返回值的 `inject` 从 `['betterSidebar']` 变成 `[]`——底座不再是硬依赖。
- 原生通道需要自己解析会话工作目录:原生座位给的是 `{ sessionId, useWorkspaces, … }`,面板要的是 `{ scope: { cwd, sessionId } }`。cwd 取**账下有该会话的那个 workspace 的 `path`**,与底座通道的 `scope.cwd` 同源。
- **`engines.dsh` 修正为 `>=0.1.2-0`**:原来的 `>=0.1.2` 在标准 semver 下对任何预发布版本都是 false(`0.1.5-rc.2`、`0.1.6-alpha.1` 实测皆 false),而 DSH 生态的宿主版本本身就是预发布。起点写 `-0` 之后,带 `includePrerelease` 的解析器(插件市场的 discovery 就是)能正确匹配;DSH 内核并不校验这个字段,所以它不是阻塞项,但声明应当自洽。
- **README 补「挂在哪里」与「兼容性」**:两条通道的说明、只装本插件的入口,以及本插件只依赖的三样长期契约(宿主 `webServer.register({ kind: 'prefix' })`、客户端 `__ModuleLoader__.load({ id, factory })`、客户端 `slots` 服务),并写明**不引用 `ui-primitives` 图标集**——宿主 0.1.6 删掉 `IconSendOutline16` 那件事波及的是底座,不是本插件。
- 顺手修掉两处文档事实错误:中文页把布局阈值写成「≥ 640px 且宽高比 ≥ 1.5」(实际是 `width >= 600 && width >= height * 1.15`,见不变量 7);「布局」表格单元格里的裸竖线会破坏 GitHub 的表格渲染。
- 自检:`scripts/ssr-check.mjs` 现在**两条通道各渲染一遍**,原生通道还断言注册了 `kind` 与至少一个 guide 胶囊(没有胶囊的 page 类型在原生右侧栏里无从打开);冒烟用例改名为「两条通道」,断言 `registerTab(` 只有一处、原生类型注册也只有一处。`npm test` 39/39。
- 本次只改客户端半与文档:**运行中的实例硬刷新即可,不需要重启**。

## v0.3.13 — 2026-09-14

**类型**:docs

- **修掉 README 里坏掉的代码围栏**(用户报告:GitHub 上的「安装」整段渲染成了一堆散落的反引号)。中英两页共 8 个围栏在某一轮编辑里被写成了「反引号 + @」而不是三个反引号——GitHub 只看到一个没配对的单反引号,于是后面的安装命令被吞进代码跨度里。现已全部恢复成三反引号(带 `sh` 语言后缀的那两个也一样)。
- **顺带校正方法表数字**:两页分别写着 29 与 31,以 `METHODS` 表为准实际是 **32**;文档与代码不一致比数字本身更容易误导。
- 新增冒烟用例「markdown 围栏成对且合法」:检查 README / README_EN / CHANGELOG / AGENTS 的围栏行为偶数、没有「反引号 + @」这种半截围栏、围栏行只带语言后缀。文档级回归此前零覆盖,而 README 是别人看到的第一屏。
- 本次只动文档与测试,**运行中的实例不需要重启,也不需要硬刷新**(包内容除 README 外无变化)。

## v0.3.12 — 2026-09-14

**类型**:fix

- **当前分支不再被误标成「已占用」**(用户报告:`main` 明明就是在这里检出的,却带着 worktree 标记)。根因是 `git worktree list` **会把仓库自己所在的检出也列出来**,而 `branches` 把表里每个分支都当成了「被某个工作区占用」——于是当前分支被它自己的工作区占用了。现在按路径比对(容忍尾斜杠与 macOS 的 `/var` ↔ `/private/var`),跳过面板正在看的这个检出;**只有另一个工作区持有该分支时才标记**。
- **那个 `W` 也一并换掉**:一个裸字母没有任何说明(与被去掉的分组计数同病),现在改成一个工作区图标 + tooltip「已在另一工作区检出:<路径>」——git 会因此拒绝在这里签出它,提示里把话说清楚。
- 测试:新增用例真实执行 `git worktree add` 建一个链接检出,断言当前分支 `worktree === null`、链接检出持有的分支带路径;`npm test` 38/38。
- **宿主半与客户端半都改了,运行中的实例需要重启**(只硬刷新不够)。

## v0.3.11 — 2026-09-14

**类型**:fix

- **分组里的分支终于有缩进了**(用户报告:对照 IDE 的分支树,我们这边「没有缩进」)。根因是层级基准算错:条目的 `padding-left` 是 8px,而分组标题「本地」的**文字**起点在 24px——条目比自己的标题还靠左,自然毫无层级感。现在条目统一以「分组标题右侧一个图标位」为基准(34px),每进一层命名空间文件夹再加 14px;文件夹头用同一个公式,所以文件夹的箭头与同级分支的图标严格对齐。
- **去掉分支树分组标题后面的数字**(用户报告:看着不清楚、影响理解):「本地 1 / 远程 2 / 标签 0」里的计数紧挨标题,读起来像一个单独的列而不是总数,已移除。变更面板的分组计数(已暂存 / 更改 / 未跟踪)保留——那里的数字是分组内容的条目数,位置也独立。
- 真机验证:干净实例上 `feature` / `fix` 两个文件夹与其中的分支形成两级缩进,分组标题与条目层级分明;`npm test` 37/37、`node scripts/ssr-check.mjs` 通过。
- 本次只改客户端半,**运行中的实例硬刷新即可,不需要重启**。

## v0.3.10 — 2026-09-14

**类型**:fix

- **「拉取」图标不再看着像推送**(用户报告):`pull` 与 `push` 的箭头此前**都朝上**,只靠横线在顶 / 底区分——动作条上两个并排的向上箭头,拉取自然被读成推送。现在 `pull` 翻成 `push` 的镜像:箭头朝下(进入本地一侧)、横线在顶部;`fetch` 保持「箭头朝下 + 横线在底部」,两者靠横线位置区分(fetch = 收到本地仓库,pull = 拉进当前分支)。
- 三个图标这次是**从 `src/client.js` 里直接解析出 path 再渲染成对照图**核对的(fetch 下箭头+底线 / pull 顶线+下箭头 / push 上箭头+底线),没有靠脑补 SVG 几何。
- 本次只改客户端半,**运行中的实例硬刷新即可,不需要重启**。

## v0.3.9 — 2026-09-14

**类型**:fix

- **修掉变更面板工具栏最右一个图标被裁掉**(用户报告)。v0.3.7 把「变更」头部从 `<button>` 换成 `<div>`(里面要放按钮),却没注意浏览器的默认 `box-sizing` 也跟着变了:button 是 `border-box`、div 是 `content-box`,于是 `width:100%` 再叠上自身左右各 8px 的 padding,整个头部比它所在的栏**宽出 16px**——三栏布局里变更栏固定 290px,最右边的「显示忽略的文件」就被切掉一半。加回 `box-sizing:border-box` 即修复。
- **`scripts/layout-probe.mjs` 新增头部溢出检测**,并且**先让它在未修复的版本上失败一次**再确认修复有效:未修复时读数是 `306px bleed=16 lastIconRight=1608 paneRight=1600`,修复后是 `290px bleed=0 lastIconRight=1592`。判据特意比较**父容器**的右边缘而不是头部自身的 `scrollWidth`——content-box 溢出表现为「比父容器宽」,头部内部并不会出现滚动溢出,用后者会漏报(第一版检测就是这么写的,已纠正)。
- 验证:干净实例在 480 → 90px 十个高度全部 `bleed=0`、探针 `exit=0`;`npm test` 37/37。
- 本次只改客户端半,**运行中的实例硬刷新即可,不需要重启**。

## v0.3.8 — 2026-09-14

**类型**:feat / fix

- **单击分支只选中,不再直接签出**(用户报告:点一下就切分支,容易误操作)。签出会改写工作区,不该由长列表里的一次误点触发:现在单击只高亮选中,**双击才签出**(IDE 惯例),右键菜单与动作条的签出入口不变;行的 tooltip 明确写着「单击选中,双击签出」。
- **本地分支按 `/` 折叠成命名空间文件夹**(对齐 IDE 的分支树):`feature/export-formats` 归入 `feature` 文件夹(带条目计数、可折叠),行标签只显示最后一段并按层级缩进,完整名字留在 tooltip 里;命名空间与分支同名(`feature` 与 `feature/x` 并存)时两者都渲染;远程分支保持平铺(`origin/x` 的斜杠是 remote 前缀,不是命名空间);搜索仍按完整名字过滤,命中文件夹名会显示整棵子树。
- **修掉一个会让整个面板消失的渲染崩溃**:`BranchRow` 里新加的 `t('branches.pickHint')` 用到了一个该函数**从未声明**的 `t`——空态下分支行根本不渲染,所以 `ssr-check` 全绿,真机上却是组件抛错、被 better-sidebar 的错误边界整块吞掉(tab 打开后什么都没有)。现已补上 `const t = props.t`,并由真机探针复验。
- **`scripts/layout-probe.mjs` 补上 pageerror 捕获**:捕获到未捕获异常即打印并以非零码退出。教训写进 AGENTS.md「环境与工具」——`ssr-check` 只覆盖「还没解析出仓库」的初始态,**改到「有数据才出现」的 chrome(分支树 / 变更 / 历史)必须跑真机探针**。
- 真机验证:干净实例上 `feature` / `fix` 两个文件夹成型(折叠 `feature` 让可见行数 12 → 9)、单击后当前分支仍是 `main` 且选中行高亮、双击后切到 `export-formats`。`npm test` 37/37、`node scripts/ssr-check.mjs` 通过。
- 本次只改客户端半,**运行中的实例硬刷新即可,不需要重启**。

## v0.3.7 — 2026-09-14

**类型**:feat / fix

- **修掉「变更」折叠把提交框一起收起**(用户报告):折叠现在只收起**文件列表**。提交框是面板的主操作,原来跟着列表一起消失,折起来后整块面板只剩空白、连提交都做不了——现在列表折叠后提交框仍钉在底部。
- **变更面板有了工具栏**(对齐 IDEA 的提交窗口):「变更」标题右侧四个按钮——分组依据(平铺 / 按目录)、全部展开、全部折叠、显示忽略的文件,窄面板下自动只剩图标。
- **按目录分组**:开启后每个状态分组内部再按文件夹聚类,文件夹可逐个折叠(右侧带条目计数);折叠状态按 `<分组>|<目录>` 记住,刷新不会丢失。
- **显示忽略的文件**:宿主改用 `git ls-files --others --ignored --exclude-standard --directory` 而不是 `git status --ignored`——后者配 `-uall` 会把 node_modules 里每个文件都摊开,前者把整个被忽略目录收成一条。条目上限 500(超出返回 `ignoredTruncated`)。忽略行是**只读**的:显示 `I` 标记、不给暂存/丢弃按钮(git 对被忽略文件需要 `-f`,按钮点了只会静默失败)。
- **提交并推送**:提交框右下角新增按钮,一个请求里完成提交与推送(`commit { push: true, confirm: true }`);推送失败**不会掩盖已经落地的提交**(返回 `pushed: false` 与 `pushError`),也不再二次弹确认框——按钮文案已经写明会推送(见 AGENTS.md 不变量 4 的例外)。
- `scripts/demo-repo.mjs` 演示仓库补上被忽略的 `dist/` 与 `debug.log`,「显示忽略的文件」从此有稳定的演示数据。
- 测试:`tests/api.test.mjs` 新增忽略文件用例(默认 summary 不含忽略项、按需返回且目录收成一条、忽略项不得混进可暂存的组),`npm test` 37/37;另用 Playwright 驱动干净实例验证了三种交互(折叠后提交框仍在、目录分组、忽略分组)。
- **宿主半与客户端半都改了,运行中的实例需要重启**(只硬刷新不够)。

## v0.3.6 — 2026-09-14

**类型**:fix

- **底部工作台拉矮后不再变回右侧边栏的样子**(用户报告):`compact`(单栏 + 变更/历史分段,也就是右栏那套竖排 chrome)原来由「**高度 < 200** 或宽度 < 400」触发,于是在 1320px 宽的底部面板上,把高度从 200 拖到 180 就会让整块面板翻成竖排单栏。现在**只有宽度决定承载面**:宽度 < 400 才用窄栏 chrome,宽面板不论多矮都保持三栏横向布局,高度只参与 `columns` / `stack` 的区分。这是 v0.1.3「拿高度当判据」的同类问题——上次调整的是「多高算紧凑」,这次把高度的否决权整个拿掉。
- **新增 `scripts/layout-probe.mjs` 回归探针**:驱动一个跑着的干净实例,把底部面板依次拉到 480 → 90px 共十档,记录每档实际生效的 chrome 并逐个截图,最后再验一次原生右侧栏仍是竖排 chrome(只认可见 root,折叠的工作台会留下 DOM 节点)。本次就是靠它复现(1320×180 → `compact`)、验证修复(1320×90…480 → 全部 `columns`)。
- 实机验证:干净实例 1320px 宽面板在 90 / 120 / 150 / 180 / 200 … 480px 全部为 `columns`,原生右栏保持 `stack`;`npm test` 36/36、`node scripts/ssr-check.mjs` 通过。
- 本次只改客户端半,**运行中的实例不需要重启,硬刷新即可**。

## v0.3.5 — 2026-09-14

**类型**:feat

- **「丢弃更改」也能撤回了**:丢弃此前是全插件**唯一没有撤回句柄**的破坏性操作——已跟踪文件被恢复成索引版本、未跟踪文件被直接删除,内容一丢就找不回来。现在宿主在动手前把**将被覆盖 / 删除的文件字节**快照下来(常规文件,单次最多 400 个、合计 4 MB),丢弃后浮窗给出「撤回」,点一下就把原内容写回:被删掉的文件重新建出来,工作区里主动删掉的文件重新删掉(即回到丢弃前的样子)。撤回同样**一次性**、30 分钟过期、每仓库 20 条上限。
- **快照不安全时宁可不给句柄**:遇到符号链接、特殊文件,或超出体积 / 数量上限时,宿主返回 `undoBlocked: true` 而**不返回** `undo`,浮窗明确提示「文件过大或过多,未保留撤回」——不做兑现不了的承诺。
- **写回前先比对**:撤回会逐个核对目标「是否还是丢弃后的样子」(内容 sha1),有一个不一致就返回 `undo-conflict`,并且**一个文件都不写**——丢弃之后重新编辑过的内容不会被静默覆盖。
- 确认框文案跟着改:丢弃不再写「不可撤销」,改为「丢弃后浮窗里可以撤回」(未跟踪文件的删除同理);顶栏「最近可撤回的操作」菜单里新增「丢弃」分类。
- 测试:`tests/api.test.mjs` 新增 5 例——已跟踪文件往返、未跟踪文件往返、工作区已删除文件的语义(撤回恢复的是「删除」而不是文件)、冲突拒绝、超限时不给句柄;`npm test` 35/35。

## v0.3.4 — 2026-09-14

**类型**:docs

- **撤掉 README 顶部的收录徽章**(用户指出根因:本插件**还没有被 awesome-dsh-plugin 收录**,挂着人家的 badge 属于虚假宣称)。v0.3.2 补的**中英互切链接保留**,两份 README 顶部回到:标题 → `简体中文 | [English](README_EN.md)`(英文页反过来) → 简介引用块。
- v0.3.3 把第三方 SVG 换成 shields.io 只修了「跑版」,没解决「名不副实」——**收录之前不挂任何收录徽章**;将来真被收录了再加,那时用 shields.io 写法(理由见 AGENTS.md「文档规范」)。
## v0.3.3 — 2026-09-14

**类型**:docs

- **换掉跑版的徽章**:`https://awesome-dsh-plugin.com/badge.svg` 是第三方 SVG,内部用 `<text x="10" font-size="11">` 排字、勾选框从 `x=146` 起,**间距只有 6px 且完全依赖 Verdana 的精确字宽**——字体一回退(非 Verdana 环境)文字就顶到勾选框上,真机上看起来像坏了。改用服务端渲染、宽度自适配的 shields.io 版本(`awesome-DSH_plugin-c0392b`,同色同语义),链接仍指向 awesome-dsh-plugin.com。
- v0.3.2 补的**中英互切链接保留**;两份 README 顶部现在是:标题 → 徽章 → `简体中文 | [English](README_EN.md)`(英文页反过来) → 简介引用块。
## v0.3.2 — 2026-09-14

**类型**:docs

- **补齐生态惯例的 README 顶部**:标题下增加 `Awesome DSH Plugin` 徽章与**中英互切链接**(中文页 `简体中文 | [English](README_EN.md)`,英文页 `[简体中文](README.md) | English`),与 family 其它插件(dsh-better-workspace / dsh-ptc-cordis-preset / dsh-agent-lang / dsh-gitbash-shell)保持一致——此前两份 README 只有标题和简介,英文读者在中文页里找不到入口。
- 顺带核对 `dsh.plugin.json` 的字段集(`id / version / main / description / engines / contributes`)与 family 完全一致,无缺项。本次只改文档,`src/` 未动,运行中的实例不需要升级或重启。
## v0.3.1 — 2026-09-14

**类型**:docs / chore

- **README 效果图(中英双语)**:新增 6 张截图——底部工作台三栏总览、提交右键菜单、删除分支后的撤回浮窗、动作条设置面板、提交详情与逐行 diff、原生右侧栏形态;排版对齐生态里其它插件(左图右说明的两列表格)。
- **可复现的截图流程**。`scripts/demo-repo.mjs` 生成一个纯虚构的演示仓库(极光笔记应用:6 个分支、3 处 `--no-ff` 合并、3 个标签、一条 stash、已暂存/已修改/未跟踪三种工作区状态、一个裸 `origin` 带来 ↑7↓1 跟踪关系)。`scripts/screenshots.mjs` 用 Playwright 驱动一个**只装 `dsh-better-sidebar` 与本插件**的干净 DSH(独立 `DSH_HOME`、深色主题、绑定演示仓库),走完「新建会话 → 展开底部面板 → 打开 Git 标签」后逐个交互,并且**只截取插件自己的面板元素**——真实工作区、壁纸插件、其它面板与文件路径都不会入镜。
- 顺带修掉截图过程中暴露的两个真实问题:右侧栏的 Git 标签要从未打开的侧栏「开始」页卡片进入(不是 `+` 菜单),以及主题/引导标记写在 `DSH_HOME` 的 `settings.yaml` 里(覆盖该文件会重新触发内测声明弹窗)。
## v0.3.0 — 2026-09-14

**类型**:feat / fix

- **删除可撤回(真删 + 浮窗撤回)**:删除分支 / 删除贮藏后,面板右下角浮出提示条,点「撤回」就能恢复。删除本身仍然是**真删除**(`git branch -d` / `git stash drop`),宿主在动手前记下对象 id,撤回时用 `git branch <name> <sha>` / `git stash store` 依据该 id 重建。撤回是**一次性**的:用过后句柄立即失效(重放返回 `undo-gone`),分支名被重新占用时明确返回 `undo-conflict`,句柄 30 分钟后过期,每个仓库最多保留 20 条。删除响应里直接带 `undo: { id, kind, label }`,客户端不需要再查一次接口。浮窗停留 30 秒,顶栏还有一个常驻的「最近可撤回的操作」入口(点击时才向宿主拉 `undoList`),所以错过浮窗也一样能撤回。
- **危险操作分级确认**:删除 `main` / `master` / `trunk` 视为高风险,确认框升级为「必须输入分支名才能点确认」;所有破坏性确认框的**焦点默认落在「取消」**上,回车不会误触红色按钮,输入框里的回车也只在文本匹配时才提交。未跟踪文件的「丢弃」改用独立文案,明确写出「内容被直接删除且无法撤回」;删除贮藏从直接执行改为先弹确认框。
- **宿主半串行化写操作**:同一仓库的写命令(含撤回)进入 per-repo 队列,前一个结束才开始下一个——旧标签页、第二个窗口或双击都不会再让两个 git 写进程抢同一个索引。写方法集中在 `WRITE_METHODS`,由路由统一调度。
- **删除保护**:宿主直接拒绝删除当前 HEAD 指向的分支(`protected-branch`,409),不再把判断留给 git;未合并分支依然由 `git branch -d` 兜底拒绝(面板默认不传 `force`)。
- **`discard` 不再接受仓库根**:`paths` 里的 `.` / `./` 会被过滤掉,「一次性清空所有未跟踪文件」这种操作在面板里没有入口。
- **进行中的多步操作会亮红灯**:`summary` 新增 `operation` 字段(merge / rebase / cherry-pick / revert / bisect,靠 `.git` 下的标记文件判断),顶栏出现提示 chip,同时签出 / 合并 / 变基 / 优选 / 还原 / 重置 / 拉取 / 推送全部置灰并在 tooltip 说明原因——这些动作在操作未结束时 git 本来就会拒绝,面板提前说清楚而不是让它失败。
- **测试**:新增 5 个宿主集成用例(撤回重建分支与一次性语义、名字冲突、当前/受保护分支守卫、`discard` 拒绝仓库根、`operation` 探测、贮藏删除后可恢复)与 2 个文件级安全断言,共 **30 例**(原 22 例)。

**相关**:撤回与写队列已写入 AGENTS.md 不变量 15 / 16。
## v0.2.0 — 2026-09-14

**类型**:feat / fix

- **右键菜单在底部工作台里完全不可见(真机反馈,根因已定位并修复)**:`dsh-better-sidebar` 的底部面板声明了 `contain: layout style`,而布局包含会让该元素成为 `position: fixed` 后代的**包含块**。菜单此前用视口坐标(`clientX/clientY`)加 `position: fixed` 定位,于是被摆在面板之外(屏幕外),提交行与分支树的右键看起来就像「失灵」。现在锚点先换算成**面板内偏移**,菜单改为面板内绝对定位并按面板盒子夹取(下方放不下就向上翻,超出高度则菜单内部滚动);遮罩与对话框同样改成面板内定位,矮面板里不会再溢出;位置夹取放在布局期(`useLayoutEffect`),不会先闪一帧原始位置。
- **图谱断线接上(真机反馈)**:旧实现每行只画「自己 lane 的中点→行底」和「非自己 lane 的整格线」,两个连续提交之间必然缺一段。`buildRows` 现在同时记录 lane 的**行前(before)/行后(after)**状态,线段按需贯穿整格(0..height),只有分支起点/终点才收到行中心;merge 曲线与竖线统一 2px 圆头,颜色按 lane 槽位固定(不再随行漂移),HEAD 提交画空心点,相邻行在边界处像素对齐。
- **动作条按可用空间自适应 + 更多菜单 + 设置面板**:竖排按自身高度、横排按自身宽度决定放几个按钮,放不下的收进 `⋯ 更多`(列出**全部**动作,含禁用项并说明原因),末尾固定 `⚙ 设置` 且永不因为拥挤而下沉;设置面板支持拖动排序、上下箭头排序与眼睛图标切换显示,写入 `dsh-ide-git.rail.v1`。配置只存「排列 + 隐藏」,读写都过 `normalizeRail()`,未知 id 丢弃、缺失 id 追加——以后新增动作不会打坏旧配置。
- **按钮按状态点亮(对齐 IDEA)**:删除/签出/比较在没有其他本地分支时置灰,抓取/推送在没有远程时置灰,拉取在没有上游时置灰,显示差异在没有未提交变更时置灰,新建标签在没有提交时置灰,收藏在没有当前分支时置灰;置灰按钮的 tooltip 会说明原因。
- **不再一片白**:动作条图标、菜单图标、分支行、refs 徽章按语义上色(本地蓝 / 远程紫 / 标签黄 / HEAD 绿 / 危险红 / 远程操作青),禁用态透明度降到 0.28;分支行按 kind 区分颜色与字重。
- **提交列表改成 IDEA 的列序**:日期 → 提交人 → 图谱 → 分支标签 → 提交信息;日期与提交人固定宽度,提交信息不再被拉满(长短自适应),refs 紧跟 message 且最多显示 3 个(其余折成 `+n`),剩余空白由独立填充元素吸收。
- **历史筛选栏(对齐 IDEA 的列头筛选)**:文本/哈希、分支或标签、提交人、日期(今天 / 近 7 天 / 近 30 天 / 今年)四个维度 + 排序方向切换(新→旧 / 旧→新)+ 一键清除。路径筛选走宿主 `log` 已有的 `-- <path>` 参数(回车应用,由 git 服务端过滤,不依赖已加载的那一页数据)。
- **默认字体再加粗一档**:根容器 13px / 600;提交信息、分支名、文件名 600,日期/作者/目录等次要信息保持 500 并沿用次级颜色;diff 字号 11.5 → 12px(等宽字体保持 500)。
- **SSR 自检的断言收紧说明**:服务端渲染不跑 effect,面板停在「尚未解析仓库」的初始态,因此断言只覆盖外壳(dig-root/dig-topbar/dig-shell/dig-picker);hooks 依赖数组的 TDZ 仍会在渲染期被抓到(本轮就抓到一次并修掉)。

**相关**:右键菜单定位不变量见 AGENTS.md 不变量 13;动作条配置归一化见不变量 14。
## v0.1.7 — 2026-09-14

**类型**:fix

- **动作条按容器换位(真机反馈)**:竖排 rail 只属于宽容器(底部工作台);窄高的原生右侧栏不再挤出一列竖条,而是把同一批动作铺成**一行**放在「选仓库 / 选分支」下方(横向可滚动)。窄栏顶栏右侧那排图标随之删除——远程动作(抓取 / 拉取 / 推送)并入动作条,同一动作永远只有一处入口。
## v0.1.6 — 2026-09-14

**类型**:feat

- **左侧竖排快捷条(真机反馈,对齐 IDEA Git 工具窗口)**:面板最左侧新增一条竖向操作条,依次为 刷新 / 新建分支 / 签出 / 删除分支 / 比较 / 显示差异 / 贮藏 / 新建标签 / 收藏。签出、删除、比较会先弹出本地分支菜单(排除当前分支);显示差异直接打开第一个未提交变更的 diff;贮藏弹出子菜单(贮藏当前更改 / 应用最近贮藏 / 删除最近贮藏 / 当前条数)。
- **分支收藏**:星标按钮与分支右键菜单里的「收藏/取消收藏」写入 `dsh-ide-git.favorites.v1`(按仓库分桶),分支树顶部出现「收藏」分组——收藏是响应式的(收藏后当帧即亮),不留到刷新。
## v0.1.5 — 2026-09-14

**类型**:fix

- **底部面板恢复横向三栏(真机反馈)**:v0.1.3 的紧凑判定把「高度 < 330px」也算作紧凑,于是 1500×300 的底部工作台被判成单栏(分段切换 + 折叠分支树),看起来和右侧栏一个样。现在**宽度说了算**:`width ≥ 600 且 width ≥ height × 1.15` 即走三栏(分支树 | 图谱 | 变更);只有极窄(`< 400`)或极矮(`< 200`)的容器才退回紧凑 chrome。右侧栏(窄而高)仍旧是纵向堆叠,不变。
## v0.1.4 — 2026-09-14

**类型**:fix

- **默认字体加粗(真机反馈)**:面板此前沿用 `font: var(--dsw-font-xs-12)` 的常规字重,在薄字重主题下显得发虚。根容器改为显式 `font-family: var(--dsw-font-family)` + `12.5px` + `font-weight: 500`,提交主题 / 分支名 / 行标签 / 作者 / 时间 / 按钮 / 下拉 / 分段控件 / 空态一律 500(分组标题与分区标题维持 600),diff 字号 11 → 11.5px 并同样加粗。
## v0.1.3 — 2026-09-14

**类型**:feat

- **主题适配(真机反馈)**:面板此前自带不透明底色,在透明主题 + dsh-any-background 背景图下糊成一块灰。现在所有表面(根容器、行、下拉、输入、diff 行、弹窗、菜单)一律走 `--dsw-alias-*` 设计令牌,根容器 `background: transparent`,背景插件与主题怎么设就怎么显示;diff 增删用 `color-mix()` 把 `state-success/error` 令牌混成半透明底。
- **仓库发现与选择(真机反馈)**:工作区不是 Git 仓库时不再甩红报错。宿主新增 `repos` 方法——工作区自身是仓库就列出它,否则扫描其子目录(深度 2,跳过 node_modules/dist 等,上限 40 个)找出嵌套仓库;客户端把这些渲染成仓库选择器(空态列表)与顶部仓库下拉,选择按会话记在 localStorage;`repoRoot` 随 `summary/branches/log/diff` 等请求下发,绑定到选中的仓库。非仓库状态由宿主以 `not-a-repo` 错误码表达,不再是 git 的 fatal 文本。
- **紧凑布局(真机反馈)**:底部面板这种矮容器里,原来工具栏 + 状态行 + 三栏把按钮挤没了。新增 `compact` chrome:容器高度 < 330px 或宽度 < 470px 时改为单行头部(仓库/分支下拉 + 图标按钮)+ 变更/历史分段切换 + 单行提交框;宽高足够的容器保留三栏,窄高的保留纵向堆叠。
- 顶部新增仓库下拉与分支下拉:多仓库一键切换,分支下拉直接 checkout(与分支树右键等价)。
## v0.1.2 — 2026-09-14

**类型**:fix

- **修复真机首屏崩**:客户端半 `dictionaryOf()` 返回的是词典对象,却被当成 `t(key)` 函数调用(`title` / `description` 与面板内全部文案都经过它),better-sidebar 的错误边界因此捕获到 `dsh-better-sidebar: t is not a function` 并整页降级。现在显式构造 `const t = (key) => ...` 查表函数;语言探测在拿不到 locale 服务时回退 `navigator.language`。
- **安装形态改为 `dsh.profile.bundles` 挂载**:此前在 profile 的 `cordis.patch.yml` 手写 insert 行,与包自带的 `dsh.bundle.patch` 叠加,更新流程会组合出 `duplicate loader entry id ide-git (2 rows)` 并回滚。现在与 dsh-better-workspace 等插件一致,只保留 bundles 一条路径。
- 新增 SSR 渲染自检(本地 harness,用 profile 的 react / react-dom/server 真渲染 Tab 组件):断言模块注册、`inject`、tab 描述符与骨架 DOM,避免同类渲染回归。
## v0.1.1 — 2026-09-14

**类型**:test

- 新增真实 git 集成测试 `tests/api.test.mjs`(12 例):在临时目录建一个真实仓库,伪造 cordis ctx 与 HTTP req/res 直接驱动宿主路由,覆盖解析(porcelain -z / numstat -z / log 记录格式)、变更(暂存/取消暂存/提交/分支重命名与删除/标签/比较/stash 全链路)与全部守卫(confirm、ref 注入 `--force`、路径逃逸 `../..`、未知方法 404、跨站 403 与同源远程放行)。`npm test` 现在跑两层(smoke + api),CI 不变(仍只跑测试,不发布)。

## v0.1.0 — 2026-09-14

**类型**:feat

- **首个版本**。以 dsh-better-sidebar 原生 Tab 形式注册的 IDE 级 Git 工具窗口:
  - 宿主半 `src/index.js`:前缀路由 `/dsh-ide-git/api`,29 个方法(summary / branches / log / commitDetail / diff / compare / stage / unstage / discard / commit / checkout / branchCreate / branchRename / branchDelete / merge / rebase / cherryPick / revert / reset / fetch / pull / push / stashList / stashPush / stashApply / stashDrop / tagCreate / tagDelete / version)。全部走 `spawn('git', argv)`,无 shell 字符串;参数校验 + loopback/同源信任围栏;push、硬重置、强制删分支、丢弃未跟踪文件、删除 stash 一律要求 `confirm: true`。
  - 客户端半 `src/client.js`:无构建单文件,只 require `react`。分支树(HEAD/本地/远程/标签 + ahead-behind + worktree 标记 + 右键操作)、提交图谱(lane 拓扑 + refs 徽章 + 过滤 + 分页)、提交详情(逐行 diff)、变更四组(冲突/已暂存/更改/未跟踪 + 行内暂存/取消暂存/丢弃)、提交框(Ctrl+Enter 提交 / --amend)、工具条(刷新/新建分支/Fetch/Pull/Push)。
  - **双面自适应布局**:同一个注册同时出现在 DSH 原生右侧栏(窄高,纵向堆叠)与 better-sidebar 底部工作台(宽扁,三栏),按容器尺寸经 ResizeObserver 切换,不猜测所在面板。
  - 中英双语词典(跟随 DSH locale 服务)。
- 仓库基建:MIT、`cordis.patch.yml` 挂载声明、`dsh.plugin.json` 清单、文件级冒烟测试(清单一致性 / 客户端包装 / 基线 require 白名单 / 确认守卫 / 方法表一致性)、CI 仅跑冒烟测试(**暂不接 npm 发包**)。

**已知边界**:暂无多选批量操作、部分提交(changelist)、交互式变基、补丁、冲突编辑器、blame/文件历史、插件自有设置项;桌面客户端未真机验证。
