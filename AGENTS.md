# AGENTS.md

面向后续在本仓库继续开发的 Agent / 贡献者。读完再动手。

## 项目一句话

「dsh-ide-git」:DSH 插件(dsh-better-sidebar 消费插件),把 IDE(JetBrains)风格的 Git 工具窗口做成侧边栏原生 Tab——分支树 + 提交图谱 + 变更/提交 + 提交详情;右侧栏(窄高)与底部工作台(宽扁)同一注册、两种布局。

## 环境与工具

- GitHub 操作一律用 gh(已认证 KannaKuron)。**npm 发布通道(v0.4.2 起)**:.github/workflows/npm-publish.yml(OIDC:node 24 + id-token: write,零令牌),Trusted Publisher 已登记(repo=KannaKuron/dsh-ide-git,file=npm-publish.yml,permissions=publish);日常发版 = 更新 CHANGELOG → npm version patch/minor → push --tags → gh release create,Release published 自动发 npm;workflow 绿后**先自然等 30–60 秒再查官网**(npm 异步处理期官网可能短暂 404,查不到继续每 15–20 秒轮询耐心等满 3–5 分钟,**绝不重发**),官网 `https://registry.npmjs.org/dsh-ide-git/<版本>` 返回 200 后,再 curl -X PUT https://registry.npmmirror.com/dsh-ide-git/sync 同步镜像并轮询确认镜像可见。v0.4.1 为手动 bootstrap 首版(令牌建包,无 Release)。
- CI(`.github/workflows/ci.yml`)只跑 `npm test`(smoke + api + graph 三层),不发布任何东西;npm 发布走 npm-publish.yml(Release 触发,见上一条)。
- 本机联调:把包名加进 profile 的 `dsh.profile.bundles`(依赖指向仓库里的 tarball)→ 客户端半改动硬刷新页面即可,宿主半改动需要重启 `dsh web`(见不变量 11)——**重启由用户自己做**,规则见下一条。
  - **先核对安装形态,再决定怎么迭代**:2026-09-26 记录的是「`dsh plugin add file:<仓库目录>` 装出来的是硬链接」,但**同日独立复核实测为副本**(`node_modules/<pkg>/src/client.js` 链接数 1,且改了仓库之后实例里仍是旧代码、页面刷新不生效)——同一个 `dsh` 版本下两种形态都出现过,可能是 `dsh plugin add` 与 pnpm 的 copy 策略差异。**动手前先 `ls -l` 看链接数、`shasum` 比对内容**:链接数 1 = 副本,迭代时要把改动同步进实例(重装/`cp`)并重启;链接数 2 = 硬链接,改仓库即可。想往 `node_modules` 里放一份「改动前」的代码做对比基线时,`git show HEAD:src/client.js > node_modules/<pkg>/src/client.js` 这种就地写入会把**仓库里的实现一起打回 HEAD**(`>` 截断的是同一个 inode,那次丢了约 460 行未提交改动)。正确姿势:先 `rm -f <那个文件>` 断链,再 `cp`/重定向写;验证完再 `rm` + `cp` 换回来。反过来这也是个便利:改仓库 `src/client.js` 后页面刷新即生效,不必重新 `plugin add`。
- **绝不替用户重启他的实例**(2026-09-14 用户明确要求)。`dsh web`(默认 3080)是用户自己的工作环境:重启会打断他正在进行的回合,而且「什么时候重启」必须由他掌握。
  - 要真机验证 → **自己起隔离实例**:独立 `DSH_HOME`(如 `/Users/kanna/sandbox/dsh-shot-home`)+ 独立端口(3099),验证完**自己杀掉**;3080 上的进程一律不碰。
  - 宿主半改动**只提示**用户(「宿主半改了,需要你重启 `dsh web` 后生效」),不代劳重启。
  - 万不得已动了用户的实例(动手前必须先告知):**收尾时把它杀掉**并说明当前状态,由用户自己重新敲命令启动——绝不留下一个「我们拉起来的」进程冒充他的环境。
  - **收尾清场**:本次启动的任何 `dsh web`(隔离实例、脚本拉起的进程)一个都不留,不留占用端口的孤儿进程(`lsof -tiTCP:<port> -sTCP:LISTEN` 自查)。
- **真机验证用发布版 CLI,别用本机 dev checkout**:2026-10-29(issue #20)实测本机 checkout 的 0.2.2-alpha.2 缺 `packages/client/ui-trajectory/lib/typert.host.js`(typert loader `ERR_MODULE_NOT_FOUND`),导致 gateway 定义不可用、工作区/会话 RPC 全废——页面卡在「正在加载工作区…」,探针会全 FAIL 且与插件无关。此时从 npmmirror 装一个发布版(`npm install @deepseek-ai/dsh@<latest> --registry https://registry.npmmirror.com` 到 /tmp 独立目录,后台跑),用它的 `node_modules/.bin/dsh` 起隔离实例(同一 `DSH_HOME` 可复用,gate 状态已持久化);重启后 token 会变,从启动日志重新取。
- **两道自检,覆盖面不同**:`scripts/ssr-check.mjs` 渲染的是「还没解析出仓库」的初始态——它**显式不覆盖** rail / 分支树 / 历史 / 变更这些要有数据才出现的 chrome;`scripts/layout-probe.mjs` 才是带真数据的真机渲染(它会捕获 pageerror,面板一崩就以非零码退出)。2026-09-14 的教训:`BranchRow` 里写了 `t('branches.pickHint')` 却没有 `const t = props.t`——空态根本不渲染分支行,所以 ssr-check 全绿,而真机上整个面板被 better-sidebar 的错误边界吞掉、`.dig-root` 压根不出现。**改到「有数据才出现」的代码,必须跑 layout-probe**。
  - **探针打开面板的选择器随底座版本变**:`dsh-better-sidebar` 0.21 把侧栏卡片渲染成带 `data-sidebar-right-guide-entry="<tab id>"` 的 guide-entry 按钮,**不再渲染 title/description 文案**(旧探针里那个 `span` 文案选择器因此一个都点不到,表现为 `the Git card is not on the sidebar start page`)。现在的写法是先用 `[data-sidebar-right-guide-entry="dsh-ide-git:panel"]`,取不到再回退到旧的描述文案探测;`scripts/panes-probe.mjs` / `scripts/dock-probe.mjs` 沿用同一套。

## 截图与演示仓库

- `scripts/demo-repo.mjs [dir]` 生成演示仓库(纯虚构),`scripts/screenshots.mjs <web-url> [out]` 拍 README 效果图。两者都要能重跑:演示仓库脚本是幂等的(先删后建),截图脚本假定实例已就绪。
- **截图环境必须是干净的**:独立 `DSH_HOME`(例:`/Users/kanna/sandbox/dsh-shot-home`)、只装 `dsh-better-sidebar` 与本插件、绑定演示仓库、`ui-theme.preference: dark`。不要在真实 profile 里拍——壁纸插件、真实工作区与其它面板都会入镜。
- **只截元素,不截窗口**:每张图都是 `.dig-root`(或其中的对话框)的元素截图,所以会话内容、文件路径与 DSH 外壳天然不会出现。`.dig-float-dialog` 由 `FloatWindow` 用 `ReactDOM.createPortal` 挂到 `document.body`，属于窗口层元素截图，不在 `.dig-root` 内。
- 主题与引导标记都写在 `DSH_HOME/settings.yaml`;**覆盖该文件会把 `ui-onboarding.welcomeNoticeVersion` 一起抹掉**,下次打开页面又会弹内测声明,挡住后续点击(截图脚本会先尝试点掉它)。
- 面板要出现在底部工作台:会话头右侧的「展开底部面板」→ 面板 Tab 条 `+` → 卡片里的 **Git**;出现在原生右侧栏:点会话头右侧的「打开右侧边栏」→ 侧栏「开始」页里直接点 **Git** 卡片(那时没有 `+` 菜单可用)。这两个入口只在**会话真正开始之后**才存在(发一条消息即可,模型没有 key 也没关系)。

## 适配分支纪律(2026-10-30 起)

- 每轮适配 dsh 新版本,都从最新 `main` 开分支 `alpha适配`;本轮所有适配改动只提交到该分支,不直接推 `main`。
- 在该分支跑完 `npm test` 与隔离实例真机验证,确认没问题后再合并回 `main`、再发版本。
- 下一轮适配重新从 `main` 开同名 `alpha适配` 分支,不复用上一轮的分支;已合并的旧分支可删。
- 本纪律与各仓库的「变更记录纪律」并列:CHANGELOG 记录改了什么,分支记录这一轮改动的边界。

## 兼容基线与探测纪律(2026-12-13 起)

- 运行时服务 `engines.dsh` 声明的下限(当前 `>=0.2.2-rc.1`),同一份代码覆盖 0.2.2 代(以 `0.2.2-rc.5` 验证)、0.3.0 代(以 `0.3.0-rc.1` / `0.3.0-rc.4` 验证)与 0.4 代(以 `0.4.1-alpha.1` Web 验证)。各代差异一律**运行时探测**(服务 / 包 / 方法形状,`typeof` 与 `ctx.get`),不按版本号分支。
- 各代复核结论:本插件使用的 `sidebarRight` / `sidebarRightTabs` / `conversation.view` / `plugins.bundle.config` / `configForms` / `modelDirectories` / 文件地址语法与 `ctx.connection.fetch.register` 在各代一致,宿主 API 适配不需要源码分支。Git worktree 操作只调用 git CLI,不用 `forgePanel` 的 worktree 方法或 `worktreePrefix`;多目录从可选 `workspaces` 服务的 `list.getSnapshot()/subscribe` 与 `environments.getSnapshot()/subscribe` 读取 `defaultEnvironmentId` 对应环境的 `resources[kind='dir']`,缺少环境信息时回退 `WorkspaceView.path`;客户端没有 `ctx.on/once` 调用或点号服务键依赖;插件设置卡挂在官方 `plugins.bundle.config`,入口是「插件」→插件详情「设置」。探针按各代 onboarding 与引导入口做运行时兼容。
- 宿主 API 契约复核:插件只调用 `nativeFiber.dispose()`(经 `Promise.resolve(...).catch` 收口),不使用 `fiber.uid` / `fiber.state` / `fiber.assertActive()` / `fiber.signal` / `isBailed`；`slash/input-insert-text` 仅作为 bail 调用方,监听器返回 `true | undefined`,不返回 `false`。插件不引用会话预设、侧栏文档预览渲染器、`pendingSubmissions` / `conversation.chat.flow`、`IWorkspaces.create/updateEnvironment`、`ctx.fs.writeText/writeBytes`、`workspaceFiles` Remote 二进制、`ctx.shell`、`deepseekAccount`、自动权限审查、CUA 预设工具或 Schedule 清理 API。
- 沉浸模式由 `ConversationPanel` 的布局 effect 为 seat 到 scrollport 之间的祖先添加 `data-dig-immersive-layout`，CSS 简单属性选择器限高视图区，关闭或卸载时按所有权释放标记，不对整个 Git 树使用后代范围的 `:has()`。diff 预览「打开文件」传给宿主文件预览的 `location.path` 是绝对路径（`absolutePathOf(...)`）。
- **每次 dsh 大版本或破坏性 rc 适配仍要重做一次全仓审计**:删除各支持代都不再需要的旧设置面、旧版本能力探测、按旧宿主物化的资产与夹具;多代兼容分支与夹具是当前契约,不得当成“历史探测”清掉。
- 例外必须保留:用户数据迁移(旧 localStorage / 旧物化目录 / 旧 profile 字段)、跨插件主动兼容(如 dsh-ops / FastCtx / ptc / better-sidebar 联动)、可选官方能力缺失时的防御性 fallback。审计时逐条写明保留理由。

## 变更记录纪律

- **所有版本发布、修复、事故复盘、复现/验证记录一律写进 `CHANGELOG.md`**,不追加进本文件;本文件只保留仍然有效的规则、不变量与当前事实。
- 条目格式:倒序;`## vX.Y.Z — YYYY-MM-DD` + 类型(feat / fix / docs / chore)+ 要点 bullet + 相关链接。
- 发版时:`npm version` 会经 `scripts.version` 同步 `dsh.plugin.json` 的 version(`package.json` 与 `dsh.plugin.json` 版本必须一致,冒烟测试强制)。

## 目录地图

| 路径 | 作用 |
|---|---|
| src/index.js | **宿主半入口**:只导出 `name` / `inject` / `Config` / 缓存与 `apply(ctx)`，把路由（webServer 前缀路由 + Connection Fetch exact 路由）与 AI commit 服务接起来 |
| src/host/ | **宿主半实现**:`config` 行配置、`core` 错误/校验/写队列、`git` argv spawn 与解析、`undo` 撤回栈、`read` 读方法、`write` 写方法、`repos` 仓库扫描、`commit-message` AI 提交信息、`http` 方法表、统一 `dispatch` 分发、`fetchRoutes()` 与信任围栏 |
| src/client.js | **客户端半(全部 UI)**:`window.__ModuleLoader__.load` 包装;注册 better-sidebar Tab;Panel 组件含分支树 / 图谱 / 变更 / 详情 / 历史筛选 / 可配置动作条 / 右键菜单 / 弹窗 / 撤回浮窗 / 样式 |
| cordis.patch.yml | dsh plugin add 官方安装通道的挂载声明(insert 一行 `ide-git`) |
| dsh.plugin.json | 插件注册表清单(id `dsh-external/dsh-ide-git`) |
| tests/smoke.mjs | 文件级冒烟测试(无 Cordis runtime、无浏览器):清单一致性 / 客户端包装 / 基线 require 白名单 / 破坏性守卫 / 写队列与撤回 / 方法表一致性 |
| tests/api.test.mjs | 集成测试:临时真实仓库 + 伪造 cordis ctx 与 HTTP req/res,直驱宿主路由(解析 / 变更 / 全部守卫) |
| docs/screenshots/ | README 效果图(6 张,由 scripts/screenshots.mjs 生成) |
| scripts/demo-repo.mjs | 生成用于截图的虚构演示仓库(幂等) |
| scripts/screenshots.mjs | Playwright 驱动的截图流程(只截插件面板元素，5 号图为 `.dig-float-dialog` 浮窗元素) |
| scripts/ssr-check.mjs | 客户端半的 SSR 自检(真渲染一次 Tab 组件) |
| scripts/conversation-probe.mjs | 主对话区 Git 标签页的回归探针(10 项断言:注册/挂载/真数据/开关翻转/`/remote` 回退/零 pageerror);要求隔离实例 + `DIG_PROBE_WORKSPACE` 指名的工作区(默认「演示仓库」) |

## 核心不变量(改代码前必读)

1. **无构建、单文件客户端**。`src/client.js` 必须保持 `window.__ModuleLoader__.load({ id, factory })` 包装;只能 require DSH 客户端基线模块(`react`,以及加载时 try/catch 的 `react-dom` 供 `FloatWindow` 创建窗口层 Portal、try/catch 的 `@deepseek-ai/dsh-client-ui-primitives` 仅取 `Toast` 用于不变量 27 的原生提示,缺失时降级自绘),冒烟测试用白名单强制执行。禁止 `import`、禁止新增第二个 client entry。
2. **宿主半只 import `node:` 内置模块与自身相对模块**(`./host/*.js`);禁止任何第三方静态 import。唯一例外是懒加载、失败可降级的 `@deepseek-ai/schemastery`(行 Config)。冒烟测试强制。
3. **git 调用永远是 argv 数组**:`spawn(gitBinary(), args, { cwd })`,禁止 `exec` / `shell: true` / 字符串拼接命令;用户输入先过 `requireAbsolute` / `requireRef`(不以 `-` 开头、无空白与控制字符)/ `requireRelativePath`(不越出仓库)。新增方法必须走同一套校验。
4. **破坏性操作必须 `confirm: true`**:push、`reset --hard`、`branch -D`、丢弃未跟踪文件(`clean`)、`stash drop`。UI 侧对应动作一律先弹 ConfirmDialog。**唯一例外是「提交并推送」按钮**(v0.3.7):按钮文案已经把「会推送」写在脸上,点击即视为确认,不再二次弹框——它仍然把 `confirm: true` 传给宿主,所以守卫没有被绕过。冒烟测试校验这些守卫字符串存在。
5. **两条信任围栏**:宿主路由只服务 loopback Host 或 `Sec-Fetch-Site: same-origin/same-site` 的请求;任何新路由都必须先过 `isTrusted(req)`,再检查 method 为 POST。exact Connection Fetch 路由由 `ctx.connection` 自己的 owner 鉴权通道承接(远程插件只以 owner peer 转发),处理器内不再重复 `isTrusted(req)`;新增方法仍必须走 `METHODS` 与同一分发信封。
6. **注册是两条通道,互斥,自动选**(v0.4.0 起)。客户端半按宿主决定挂哪儿,返回值的 `inject` 是 `[]`——底座是**可选** peer,不是硬依赖:
   - **有 dsh-better-sidebar** → `ctx.inject(['betterSidebar'], (tabCtx) => tabCtx.effect(() => betterSidebar.registerTab({ … })))`。注册必须包在 `effect` 里(否则 HMR/禁用后残留注册,再次激活抛 already registered);`id` 用 `dsh-ide-git:panel`(单例 `single: true`);标题/描述用函数形式以跟随语言切换。
   - **没有它** → DSH **原生右侧栏**座位:`ctx.sidebarRightTabs.register({ id: 'dsh-ide-git', kind: 'ide-git', title, guide: [胶囊] })` 加上 keyed slot `sidebar.right.pane.tab`(键同 id)。`guide` **至少要有一项**——原生右侧栏里 guide 胶囊是打开一个 page 类型的唯一入口,没有它 tab 注册了也进不去。
   - 两条通道**永不并存**:原生注册留着 disposer,晚到的 better-sidebar 会先撤掉它再接管(`hostedByBetterSidebar`)。
   - 原生座位不给 cwd:`NativePanel` 从 `useWorkspaces(state => state.items)` 里找 **sessionIds 含当前会话**的 workspace,取它的 `path`——与底座通道的 `scope.cwd` 同源。
   - **第三座位(独立于上两条,v0.13.0 起,issue #8):主对话区 `conversation.view` 槽**(ui-conversation 的 tab 环,「对话/轨迹」那一排;契约与 dsh-context 相同)。默认注册、由 row Config 字段 `conversationTab`(default true)经 `subscribeRailConfig` **实时**注册/注销;`ConversationPanel` 的 cwd 取 `ctx.get('sessions')` 的 `session.byId[sessionId].cwd`(带 subscribe 跟随)。`dsh.client.inject` 里声明了 `@deepseek-ai/dsh-client-ui-conversation`。该 view 故意不声明 `accepts`：alpha.3 的 focus 只有 `tool-call` / `request`，而 Git 面板不渲染时间线，声明了只会把用户拽到一个看不到所点内容的 Git 标签。回回归:`scripts/conversation-probe.mjs`(含开关翻转与 `/remote` 回退,10 项断言)。
7. **布局用测量而不是猜测,而且宽度说了算**。`TabComponentProps` 不携带「我在右栏还是底部面板」的信息,所以只看容器尺寸:`compact`(**宽度 < 400** → 单行头部 + 变更/历史分段,即窄栏 chrome);否则 `width >= 600 且 width >= height * 1.15` → `columns`(三栏);其余 → `stack`(纵向)。**高度没有否决权**:它只参与 `columns` / `stack` 的区分,**绝不能单独触发 `compact`**——v0.1.3 用 `height < 330` 判紧凑,把 1500x300 的底部工作台判成了单栏;v0.3.5 仍留着 `height < 200`,于是 1320x180 的底部面板一拉矮就整块翻成右栏样式(用户报告,v0.3.6 修掉)。回归验证用 `scripts/layout-probe.mjs`(驱动干净实例把面板从 480 拉到 90px,逐档记录实际 chrome 并截图)。不要引入「按面板类型」的分支,也不要硬编码高度。
8. **服务只在 client 半**。宿主半既没有 `ctx.betterSidebar` 也没有 `sidebarRightTabs`;宿主侧要读侧栏状态只能走它自己的 `/sidebar/*` 路由。宿主半不依赖任何插件;客户端半用 `ctx.get()` **探测**两个宿主服务,一个都没有时只挂样式、什么都不注册,绝不抛错。
9. **版本两处一致**:`package.json` 与 `dsh.plugin.json` 的 version 必须相同(冒烟测试强制);`files[]` 里列出的每个文件都必须真实存在。

10. **客户端半的 `t` 必须是函数,词典按语言分条**(v0.5.0 起)。中文与英文是文件内的 `ZH` / `EN`,其余语言在 `LOCALES` 表里一门一条、每条前有一行 `/* locale: <tag> */` 标记,查找走表驱动的 `dictionaryFor()`(精确 tag → 主语言子标签 → 英文,`zh-Hant-*` 归港式繁体)。文案入口必须是 `const t = (key) => …` 查表函数——2026-09-14 真机首屏崩(`dsh-better-sidebar: t is not a function`)就是把它写成了词典本身,better-sidebar 的错误边界会整页降级。**加文案键时:ZH / EN 一起加,再给 `LOCALES` 里每一门语言都加**——冒烟测试逐门比对键集,缺一个就红(缺键不报错,只静默回退英文,面板会变成半翻译状态)。加一门语言 = 在 `LOCALES` 追加一个带标记的条目再跑测试,不改任何逻辑。词典同时经 `ctx.locale.register(LOCALE_NS, …)` 发布给 DSH。
11. **挂载只走 `dsh.profile.bundles`**。包自带 `dsh.bundle.patch`(`cordis.patch.yml`),DSH 组合顺序是「各 bundle 层 → profile 自己的 patch 层」;再在 profile 的 `cordis.patch.yml` 手写一条 insert 就会得到两行同 id,插件更新流程会以 `duplicate loader entry id` 失败并回滚。本机联调改 profile 时:把包名加进 `dsh.profile.bundles`(并让依赖指向本地 tarball),**不要**手写 insert 行;可用 `app-boot` 的 `loadProfile` + `composeEntries` 离线校验组合里恰好一行。

12. **hooks 依赖数组在渲染期求值**。useCallback / useMemo / useEffect 的依赖数组当帧就会求值,引用「后面才声明的 const」直接 TDZ 报错(v0.1.6 就因此崩过一次:branchMenu 的依赖里写了定义在 rail 段的 toggleFavoriteBranch)。规则:被 hooks 依赖引用的函数与值必须先声明;派生值同理。SSR 自检(react-dom/server 真渲染一次 Tab 组件)能抓出这类错误,改完客户端半务必跑一遍。

13. **面板内菜单和对话框用「面板内定位」**。`dsh-better-sidebar` 的底部工作台声明了 `contain: layout style`，布局包含使它成为 `position: fixed` 后代的**包含块**——用视口坐标 + `position: fixed` 的普通浮层会被摆到面板之外（屏幕外），真机上表现为「右键点了没反应」。规则：`ContextMenu` / 确认框等面板内菜单、对话框都放在 `.dig-root`（`position: relative`）内并 `position: absolute`；锚点先减去 `hostRef` 的 `getBoundingClientRect()`（见 `openMenuAt`），再按面板盒子夹取；浮层自带 `max-height` + 内部滚动，放不下时向上翻而不是溢出。唯一例外是 `FloatWindow` 的提交详情 / 工作区 diff：用 `ReactDOM.createPortal` 自绘非模态窗口层 `.dig-float-layer`（`pointer-events: none`）+ `.dig-float-dialog`（`pointer-events: auto; aria-modal="false"`），必须留在窗口层居中并可跨面板拖动；拖动只改 dialog 节点的 `transform`，不要改回面板内绝对定位。不要换回官方 `UIPrimitives.Modal`：它有遮罩、焦点陷阱和 `aria-modal="true"`，而 `dsh-any-background` 会把这类对话框恢复为不透明，既挡住下层操作也丢失壁纸透明度。
14. **动作条是用户可配置的,`RAIL_SPECS` 是唯一权威**。增删动作只改 `RAIL_SPECS` 和宿主 `RAIL_CONFIG_IDS`;持久化是插件行 Config 的每个动作布尔 + `railOrder` 逗号串。读路径过 `railOrderOf()`(丢弃未知/重复 id、按 `RAIL_IDS` 补齐),写路径过 `railOrderText()`(代码顺序写成空串),所以新增动作不会被旧文档隐藏。旧 `localStorage` 只在 `migrateRailConfig()` 里读一次,写路径禁止回退到它。设置按钮由 rail 自己追加、不参与配置;齿轮始终打开面板内编辑器(它同时有拖动/上下移和显隐),插件页卡只做显隐;容量按 rail **自身**尺寸算(竖排看高度、横排看宽度),放不下才出现 `⋯ 更多`,而「更多」必须列出全部动作。

15. **删除 / 覆盖类方法必须留下撤回句柄**。删除记对象 id(`pushUndo()`),覆盖工作区内容记**文件字节快照**(`snapshotForUndo()` 在动手前读、`snapshotState()` 记下操作后的样子),响应里统一返回 `undo: { id, kind, label }`;撤回逻辑集中在 `undoApply` 里按 `kind` 分支,不要另开方法。**快照不成立时不许假装能撤回**:符号链接 / 特殊文件 / 超过 `UNDO_MAX_FILES`(400)或 `UNDO_MAX_SNAPSHOT_BYTES`(4 MB)时返回 `undoBlocked: true` 而**不返回** `undo`,客户端如实提示「未保留撤回」。写回前必须逐个比对目标是否仍是操作后的样子(内容 sha1),有一个不一致就返回 `undo-conflict` 并且**一个文件都不写**。撤回是**一次性**的:成功后必须把数组写回(`undoStacks.set(root, list)`)——`undoEntriesOf()` 返回的是 `filter` 出来的新数组,v0.3.0 就因此漏过写回,导致同一个句柄重放时走到 `undo-conflict` 而不是 `undo-gone`。句柄有 TTL 与条数上限。
16. **会改仓库的方法必须登记进 `WRITE_METHODS`**。路由按这个 Set 把写请求放进 per-repo 队列(`withRepoLock`),漏登记就等于重新打开并发写窗口;只读方法不要加进去,否则白白排队。


17. **提交列表的日期格式是行 Config 的 `dateFormat`**(默认 `relative`,可写 `absolute`)。格式化只走 `commitDateText()`:同年 `MM-DD HH:mm`、跨年 `YYYY/MM/DD HH:mm`;非法时间戳返回空串且不生成 tooltip,绝对/相对的另一形态放在 `title`。设置卡在独立的「历史列表」节写入,新增文案时 21 门词典的 `settings.history.title` 与 `settings.date.*` 必须同步。

18. **「差异打开位置」只控制工作区 diff；提交详情始终在中央浮窗内预览**（issue #28）。`diffPlacementOf()` 读 `diffPlacement`（`inline` / `sidebar` / `dock`，默认 `inline`；未设置时兼容旧的 `inlineDiff:false` → `sidebar`）。`inline` 时 `previewDiff` 返回 false，`showDiff` 对工作区文件打开 `worktreeFloat`（`FloatWindow` + `DiffBody`）；`dock` 先走 `props.openDiffExternal`；`sidebar` 优先 better-sidebar 的 `type:'diff'` 页（标题必须用通用 `diff.codeLabel`，按会话单实例复用），否则走原生 `sidebarRight.openTab(NATIVE_PREVIEW_KIND)`；外部目的地不可用时回退面板内浮窗。提交详情文件行始终 `setSelectedPath`、留在当前 `CommitDetail`；提交 blob 经 `commitFile({hash,path})` 读取，宿主必须 `requireRef` + `requireRelativePath`、单个 blob 上限 4 MiB，不读工作区文件也不接受外部路径。
19. **仓库绑定的根必须是仓库顶层,不是会话 cwd**(issue #30)。宿主的 `isRepo` 只说明 cwd 落在某个工作树内;cwd 可能是仓库子目录。客户端三处仓库选择(`prewarmPickOf`、Panel apply、`composerPickRepoOf`)统一走 `workspaceRepoOf(data)`,取 `repos` 里 `kind === 'workspace'` 的 `path`;只有没有该行时才回退,不要把 `data.cwd` 当根,否则差异路径相对子目录生成,patch 恒为空。三处 `repos` 请求都要带 `extraPaths: repoExtraPathsOf(sessionId, workspaceDirs)`,即工作区默认环境的全部本地目录(主目录在前、去重)加会话手动仓库(去重、追加);Panel 与 Composer 通过 `useWorkspaceDirs` 订阅 **可选软注入**的 `workspaces` 服务(`list.getSnapshot()/subscribe` 与 `environments.getSnapshot()/subscribe`),只取当前会话所属 workspace 的 `defaultEnvironmentId` 对应环境里 `kind === 'dir'` 的 `path`;无 `environments` 时回退 `workspace.path`,无服务或读取异常返回空数组,不要按版本号分支。首屏缓存按目录集合做签名:`readPaintRepos(cwd, extraPaths)` / `writePaintRepos(cwd, data, extraPaths)` 比较 `paintExtrasKey(extraPaths)`,目录集合变化立即 miss,晚到的注入或变更触发 `schedulePrewarm` 重新发现。手动入口走宿主 `openRepo({path,cwd})`:接受绝对路径或相对会话 cwd 的路径(无 cwd 的相对路径为 400 `cwd is required for a relative path`),解析到 `git rev-parse --show-toplevel` 顶层;成功后作为 `kind: 'manual'` 行合并进当前列表并选中,按会话记在 `dsh-ide-git.manualRepos.v1`(去重、最多 8 条);扫描已发现的同一路径保留原 workspace / nested 行,不重复 append。单仓库(0 个或 1 个)也不能藏掉手动入口。`repos.extraPaths` 同样按 cwd 解析,上限 64 项。
20. **未合并分支的删除是两次确认,不是拒绝**(user m00683)。宿主 `branchDelete` 在非 force 时先按 git 的口径预检:有 upstream 用 upstream,否则用 `HEAD`,对每个 name 跑 `git merge-base --is-ancestor refs/heads/<name> <base>`;任一不祖先就抛 `PanelError('branch-unmerged', …, 409)` 且一个分支都不删(批量保持原子)。客户端不能用 `guard` 把这次 409 直接报成失败(v0.48.3 起会弹原生 Toast),要捕获 code 后弹第二个 ConfirmDialog(`delete.unmerged`),确认后以 `{names, confirm: true, force: true}` 再调,成功后照常 refresh / notify / 保留 undo toast。直接 force 的路径仍必须 `confirm: true`(不变量 4)。

21. **慢加载诊断是只读旁路,不改变加载结果**(issue #33)。宿主 `diagnostics` 只能返回 `pid / uptimeMs / now` 与进行中的 git 调用;每条活动调用只存子命令(`args[0]`)、`cwd`、`startedAt`,禁止存完整 argv(提交信息、远程 URL、文件列表会泄露),也**不得**加入 `WRITE_METHODS`。`runGit` 只在 spawn 成功后登记,timeout / error / close 三条 settle 路径都必须清理,否则活动列表会残留。客户端诊断条只在**用户可见的加载**超过 2 秒后出现,后台轮询不得触发;诊断请求 2.5 秒未返回按「宿主无响应」处理,晚到响应可以覆盖,但旧 trace 的结束不得关掉新 trace(`traceRef.current === trace`)。新增 `load.*` 文案必须 21 门同步。
22. **「全部仓库」概览是同一面板的第二种视图,不是第二个面板**(issue #37)。模式存在 `localStorage` 的 `dsh-ide-git.view.v1`(`'repo'` / `'all'`),**默认必须是 `repo`**——单仓用户的界面与行为不得被这个功能改变;切回单仓要重读当前绑定仓库(概览期间单仓那几块不刷新),打开某张卡则写回 `repo` 并绑定该仓。每张卡复用面板自己的 `ChangesPanel`(`hideHeader`),`groupBy / foldedDirs / selection / anchorRef / diff / dialog` 必须**卡内各存一份**,不准提到 Panel 级共享。卡内每个请求都带自己的 `{ cwd: repo.path, repoRoot: repo.path }`,`commit` 的推送仍带 `confirm: true`;概览既不依赖也不改变会话绑定的仓库。summary 并发上限 2(`ALL_SUMMARY_CONCURRENCY`),同路径在途/排队去重,整表刷新靠 generation 校验丢弃旧应答,写操作只重刷本卡。干净仓折叠成一行,读取失败必须在卡内给出原因 + `all.retry`,**不得**渲染成「没有未提交的变更」。卡内丢弃仍受不变量 15 约束:undo 句柄走面板级 ToastStack,撤回要用**该卡的 base** 调 `undoApply`,`undoBlocked` 如实提示。概览下左右动作条隐藏,卡片网格 `minmax(340px, 1fr)`、窄栏(< 400px)单列且视图按钮只剩图标;卡片 `position: relative`,不引入固定定位(不变量 13)。新增 `all.*` 文案必须 21 门同步。

23. **提交详情浮窗：非模态窗口层、按访问累积的底坞、不丢提交字节**。`FloatWindow` 用 `ReactDOM.createPortal` 自绘 `.dig-float-layer` + `.dig-float-dialog`，无遮罩、不设 `aria-modal="true"`，层本身 `pointer-events: none`、dialog 与交互子元素 `pointer-events: auto`，窗口打开时下层仍可点击与输入；不要套官方 Modal 的焦点陷阱。底色用宿主表面令牌（dialog `--dsw-alias-bg-layer-2`，dock `--dsw-alias-bg-layer-1`），磨砂读 `--dsh-any-blur-card-panels`、无值时不额外加模糊，透明度和颜色跟随用户主题 / `dsh-any-background`，不要写死色值或透明度。`Esc` 在 `document` 捕获阶段监听，存在真正上层模态框（`[role="dialog"][aria-modal="true"]`）时让键；主修饰键 + `W` 打开期间走官方 `shortcuts.registerFixed` + `observeFixedInput`，须以 `input.consume()` 消费并调用最新 `onClose`，卸载时 dispose 以恢复宿主 `page.close`；遇到 `context.modal !== null` 或 `context.region === 'terminal'` 不拦截，服务缺失才退到 DOM 监听。快捷键与 `Esc` 的注册 effect 依赖必须为空：注册会通知 shortcut store 并触发重渲染，依赖变化会形成注册→重渲染→清理→再注册的死循环；关闭回调与翻译标签用 ref 取最新值。拖拽只由标题栏空白/标题区发起，忽略按钮等交互控件，限幅保留可见拖动区域。
- **提交详情底坞是已打开标签**：Panel 维护 `openedPaths`，只由 `openDetailFile` 按首次打开顺序追加并去重；切换仓库、选择另一提交、关闭详情时清空。底坞只把 `openedPaths` 映射到当前提交的文件，空时不渲染按钮；左侧列表仍列出该提交的全部文件。点击底坞标签或左侧文件都走 `openDetailFile`。
- **提交详情预览**：`CommitDetail` 的 `content` 状态必须带 `path`，只有 `content.path === selectedFile.path` 时的 `currentContent` 才可信；创建 blob URL 的 effect 必须先检查 path 与 `status === 'ready'`，请求带 sequence 防迟到。否则切到 PDF 时会用上一文件的 base64/kind 配新路径生成 PDF blob，Chromium PDF viewer 会接管顶层页面。文本走 `request('diff',{hash,path})`，非文本走 `commitFile` 的 base64 → 同源 blob URL → `img` / `iframe` / `audio` / `video`；未知二进制明确提示不支持的预览类型。该窗口与工作区 diff 的普通浮窗共用 `FloatWindow` 的非模态外壳。

24. **仓库 / 分支选择器的指针与点击契约**。Panel 顶栏的 repo / branch trigger 都带 `data-dig-picker-trigger`；`openPickerAt` 以触发器底边下方 4px 为菜单锚点,不按鼠标坐标为左上角,避免菜单盖住胶囊导致再次点击落进菜单；`ContextMenu` 在 document 捕获阶段处理外部 `pointerdown`，菜单外的普通点击立即关闭，命中 trigger 时让行给随后的 click 决定——同 kind 再点关闭，不同 kind 直接切换。不要在 pointerdown 先关闭 picker 再靠 click 重开（会造成无法 toggle 或点了又弹开）；Composer 自管的菜单仍由 rootRef 的 mousedown 边界关闭。仓库行统一经 `repoPickerOptions` 映射：`origin`（远端 URL 基名）优先作为仓库名，无 origin 时回退目录名；目录名仅在两者不同时作为 `sub` 小字副行。Panel 的触发器、仓库选择器、无绑定时的 RepoPicker 与 Composer 共用这个映射，不能各写一套。

25. **远程连接只走官方 Connection Fetch 路由**(ds-harness-remote)。远程插件只发现并转发 `ctx.connection.fetch.register` 的 exact Fetch 路由（以及 `webServer` 的 exact 路由，但其 owner 观察器依赖加载顺序，不采用），`webServer.register({ kind: 'prefix' })` 的前缀路由不会被转发：`httpOwners` 只扫 `connection.fetchRoutes` 与 `server.exact`。因此每个 `METHODS` 方法都由 `fetchRoutes()` 生成一条 `/api/dsh-ide-git/<method>`（POST、`requestBody: 'buffered'`、JSON 信封与旧前缀路由同源），`connection` 必须用 `ctx.inject(['connection'], …)` 软注入、不得进入 `export const inject`（缺 connection 的宿主仍靠前缀路由加载）。客户端 `API_BASE` 是 `api/dsh-ide-git`（相对 document.baseURI）；`send()` 在首个非 JSON 信封且**非 403** 的应答上一次性切换到 `LEGACY_API_BASE = 'dsh-ide-git/api'` 并保持粘性，用于宿主半尚未重启的旧构建；403 是远程插件对未授权/未安装/未更新宿主的拒绝，不得回退本地（否则会拿远程 cwd 在本地执行并复现 `cwd must be an absolute path`），要直接报出带修复指引的错误。远程转发要求请求无 query/hash、body 为 JSON 对象；远程插件单次响应上限 4 MiB、请求上限 30 秒。
26. **变更行统计覆盖未跟踪文本文件**(issue #56)。宿主 `summary`（非延迟）与 `stats` 通过 `untrackedStatsOf()` 直接读取工作区文件统计新增行（`deletions: 0`）；`git diff --numstat` 只负责已跟踪的 unstaged / staged 两组。二进制按 git 启发式（前 8000 字节含 NUL）记 `binary: true` 且 0 行；符号链接、非普通文件、子模块 / 目录与超过 `UNTRACKED_STATS_LIMITS`（1000 个文件 / 单文件 1 MiB / 合计 8 MiB）的路径跳过，只计文件数；单文件读取失败静默跳过、不抛错。`stats` 返回 `unstaged` / `staged` / `untracked` 三组，客户端 `applyStats` 与 `composerStatsLinesOf` 必须合并 / 汇总三组；旧宿主缺少 `untracked` 保持兼容。改动统计口径或上限时同步 README 与 README_EN。

27. **Git 操作失败一律走 DSH 原生 Toast + 人话分类建议 + 渲染时按界面当前语言查表，禁止面板内插错误红字横幅、禁止把裸 stderr 直接弹给用户**(v0.48.3 起,人话与多语言 v0.48.4 完善)。DSH 没有全局通知服务;官方应用级弹窗通道 = `shell.overlay` list 槽(`slots.inject('shell.overlay', …)` 注册 `{ name:'shell.overlay', id:'dsh-ide-git:notices', locale: LOCALE_NS }`,渲染 `GitNativeNoticeHost`) + `ui-primitives` 的 `Toast`(`role="alert"` fixed 顶部居中;不支持左下/右下角落与颜色等级——失败传警告 icon,成功用 `tone:'success'`)。`UIPrimitives.Toast` 缺失时降级 `NativeNoticeFallback`。
  - **分类与文案分离**:纯函数 `classifyGitError(message, code, options)` 把错误分成 22 种 `kind` 并提取 `{ op, remoteHost, files, fileCount, reason }`(`gitFailureCleanLine` 必须剥除 URL 里 `user:pass@` 凭证);`pushGitFailureNotice` 只往 `nativeNotices` 存 `failure` 描述符与 `actionIds`,**禁止在抛错处把预翻译文本写死**。`GitNativeNoticeHost` 用 `formatGitFailureText(failure, t)` 在渲染时查 `toast.err.*`/`toast.op.*`/`toast.file*` 拼文案。
  - **多语言实时跟随**:`GitNativeNoticeHost` 的 `t` 必须来自 `apply` 传入的 `toastTranslatorOf(ctx)`(每次读 `activeLocaleOf(ctx)` 的实时 `locale.getSnapshot().active`),并接收 `ctx` 在组件内 `useEffect` 订阅 `ctx.get('locale').subscribe` 自触发重渲染(同 `LocaleLive` 模式;仅写 slot 的 `locale: LOCALE_NS` 不会重绘已打开的自有组件),订阅期间重渲染保持 `key: notice.seq` 不变,官方 `Toast` 计时器不重置。DSH 原生内置 8 门(`zh`/`en`/`ja`/`es`/`fr`/`de`/`ru`/`pt`)必须全有母语 toast 文案;`es` 不在插件原有 21 本全量词典里,由独立 `LOCALE_ES_TOAST`(45 个 `toast.*` 键 + 3 个复用动作键 `all.retry`/`toolbar.fetch`/`more.pullRebase` 的西语覆盖,非全量词典、不进 `LOCALES`)经 `toastTranslatorOf` 补齐(复用键不覆盖会回退英文按钮文字,真机实测抓到过 `Retry` 残留英文)——新增 `toast.*` 键时 **ZH、EN、19 门 `LOCALES` 与 `LOCALE_ES_TOAST` 都要同步**,除 `generic` 外 `toast.err.*` 模板不写 `{reason}`(保持纯母语不混英文)。
  - **动作安全**:动作标签统一走 `GIT_FAILURE_ACTION_LABEL_KEYS`;回调经 `failureActionHandlersRef`/`syncAfterFailureRef` 取最新 `run`(`syncPullPush` 先 `pull merge` 成功后 `push(confirm)`)。`retry` 仅允许 `method` 为 `pull`/`push`/`fetch` 时挂上,破坏性方法永不提供重试;按钮类通知 `holdMs` 12–22s(官方 `Toast` 无 hover 暂停)。`copyDetail` 复制 `copyText`(完整原始报错)并弹 `toast.copiedDetail` 确认。
  - **非抛异常冲突**:宿主 `merge`/`rebase`/`cherryPick`/`revert`/`stashApply` 冲突返回 `{ conflicted: true, output }` 不 throw,`run` 必须检测 `result.conflicted === true` 并调 `reportFailure(..., { method, forceKind })`;`result.pushError` 必须带 `localCommit: true` 提示本地提交已保存。
  - 统一入口 Panel `reportFailure(message, code, meta)` → `pushGitFailureNotice`;composer/概览卡等非 Panel 错误也走 `pushGitFailureNotice`。中性提示(`note`/`noteBanner`)保留。允许保留的内联状态只有:「全部仓库」卡内读取失败原因 + `all.retry`(不变量 22)与工作区 diff 浮窗内容区 `diffError`。冒烟测试强制无内嵌错误横幅类名、`setErrorCode`、22 门词典键齐全与语言纯净。

28. **Git 状态条位置（5 个落点 + 拖拽设置）与弹层真磨砂 Portal（v0.49.0 起，v0.50.0 扩展）**。`composerStatus` 是总开关；行 Config 两个 volatile string 字段：`composerStatusPlacement`（`'input'` 默认 / `'bottom'`）与 `composerStatusBottomLayout`（`'line'` 默认，可选 `'line'` 下单独行、`'line-above'` 统计上方单独行、`'front'` 拼到统计前面、`'inline'` 拼到统计尾部；向后兼容 0.49.0 的 `'line'`/`'inline'`），宿主的 `src/host/config.js` 与客户端必须同步声明。设置卡用拖拽/点击预览控件（`data-dig-place-editor` / `data-dig-place-zone`，纯函数 `composerStatusSlotOf`/`composerStatusSlotPatch` 映射槽位），通过 `commitSlot` 单次原子 `writeRailFields` 写入 + `textDraft` 乐观草稿，禁止改回两个 `<select>` 或分开非原子写。**运行时挂载**：组件始终注册在 `conversation.input.left`（隐藏 `data-dig-status-anchor` 作为稳定 React 锚点），底部四档用 `ReactDOM.createPortal(card, bottomHost)` 挂进当前 `[data-composer-seat]`：前后尾部挂进 `[data-composer-dock]`（`display:contents` 宿主），上/下单独行插到 `dock` 前/后（`.dig-cs-dock-line-host` 全宽居中）——不要改挂 `conversation.composer.dock` 槽（hero 起草页不渲染），也不要给 `.dock` 加 `flex-wrap`；切换/卸载必须移除 `[data-dig-status-dock-host]`。**弹层必须 Portal 到 `document.body`**：`.composerSeat` 的 `will-change: transform` 是 backdrop root，`.card` 背景不透明，内联 `position:absolute` 菜单采不到页面背景（0.49.0 分支短菜单因此看着像实灰块）。所有 `.dig-cs-menu`（仓库、分支、`ModelRoutePicker`）统一用 `PortalMenu`（`position:fixed;z-index:1100` + `usePortalMenuPosition` 按触发器视口坐标定位与翻转）渲染，`data-menu-material: 'translucent'` + `.dig-cs-menu::before`（`z-index:-1`、`background:var(--dsw-specific-menu,...)`、`backdrop-filter:var(--dsw-menu-backdrop-filter,...)`），禁止 `--dsh-any-*`、`data-cordis-panel`、不透明背景色；外部点击关闭必须同时检查 `rootRef` 与 `menuRef` 两个 ref（Portal 后菜单不在 `rootRef` 内）。不变量 13 的「菜单留在 `.dig-root` 内」只约束面板内部 `ContextMenu` 与对话框，`PortalMenu` 下拉是官方同款 body 层浮层例外。

## 文档规范

- **README 顶部顺序:标题 → 收录徽章 → 中英互切链接 → 简介引用块**,语言切换照生态惯例写:`简体中文 | [English](README_EN.md)`(英文页 `[简体中文](README.md) | English`)。
- **收录徽章可以挂**(2026-09-23 起 awesome-dsh-plugin 已收录本插件,收录 PR 已合并):两份 README 标题下挂官方 badge,与 `dsh-better-workspace` 同款:`[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)`。历史教训仍然有效:**未收录时挂徽章 = 虚假宣称**(v0.3.2 加过、v0.3.4 撤掉,用户明确纠正过),所以收录状态变化时同步更新本条。写法备注:`badge.svg` 内部用 `<text>` 定位、依赖 Verdana 字宽,若真机渲染挤压可换 shields.io 写法(服务端按固定字体算宽度;v0.3.3 曾因此换过一次)。
- 效果图走 `docs/screenshots/`,中文页与英文页引用同一批文件,配图段落用「左图右说明」的两列表格(见 `## 效果` / `## Screenshots`)。

## 宿主演进跟随(dsh 升级时必查)

- **Git 预览的 LineDiff(v0.14.3)是 ui-deliverables 审视图(ReviewTab + FileDiff)的逐文件移植**:头部(官方 Menu/PathLabel/Tooltip/图标,均来自官方 `ui-primitives` 入口)、unified 双列行号、split 双列同步滚动、双侧 Shiki 高亮、± 统计、单边强制单列、5000 行截断——布局与状态层写在 `src/client.js`,其余积木(`useCodeHighlighter`、`languageForPath`、file-diff alias token、Menu/Tooltip/图标)全部来自官方 `ui-primitives` 入口。alpha.3 起该包是 immediately 动态客户端包，`dsh.client.inject` 必须声明它；require 仍保持 guarded，缺包时降级。配色自动跟随主题,**布局与功能不会**。
- **0.4.1-alpha.1 复核**:官方 `FileDiff.tsx` / `FileDiff.module.css` 与 `ui-deliverables` 客户端入口的导出相对 `0.4.0-rc.1` 未变；`ui-primitives` 新增的 `DisclosureAccessoryProvider` / `PermissionIconAutoReviewOff*` / `RiskConfirmationRemember` 类型不涉及 diff 渲染，既有 `DiffBlock` / `diffTotals` 仍是工具调用文本 diff 卡片，不替代 `FileDiff`;`ui-deliverables` 客户端入口仍未 re-export `FileDiff` / `hunkRows` / `splitRows` / `renderedHunks`,因此 LineDiff 保留。`ui-primitives` 既有导出 `FileTypeIcon` / `Menu` / `PathLabel` / `Tooltip` / `languageForPath` / `useCodeHighlighter` 保持可用；`ui-sidebar-right` 仅样式变化，`conversation.view` / `plugins.bundle.config` 槽位契约未变。
- **机制事实(2026-10-08 实证,修正早前结论)**:boot 图行的包**可以**被插件 client bundle require(modules/manifest.ts 解析契约;真机实测 `require('@deepseek-ai/dsh-client-ui-deliverables')` 返回 `{apply, inject}` 不抛错);拿不到 FileDiff 仅因其入口未导出组件——官方一旦 re-export(讨论 #9148),LineDiff 整块删除换官方组件。
- **cordis ctx 属性直读必须先 inject 声明(v0.21.0 血泪)**:渲染期直接读 `ctx.modelDirectories` 这类官方挂载的服务会抛 `cannot get property "..." without inject`,且炸掉整个宿主 slot(会话视图全白)。正确姿势是模块级 `let xxxRef = null` + 订阅集合,apply 里 `ctx.inject(['服务名'], (svcCtx) => { ...校验形状... xxxRef = svcCtx.get('服务名'); 逐个 notify() })`,组件挂载时加入订阅集合响应注入晚到(同款先例:better-workspace v0.32.x 的 ctx.remote 软注入)。
- **官方模型目录(ui-model-selection)消费模式(v0.21.0 实证)**:`ctx.modelDirectories.directoryFor(sessionId)` 返回会话级 ModelDirectory;**快照/订阅在 `dir.store` 上**(`dir.store.getSnapshot()` / `dir.store.subscribe(fn)`),`dir.load()` / `dir.select({provider,model,reasoningEffort?})` 直接挂 directory;`select` 内部 `assertAvailable` 对 subagent 会话 throw、失败写 store(`status:'error'`,`error:'code: message'`);state.groups 形如 `{id,name,models:[{id,name,reasoning?}]}`(reasoning.efforts/defaultEffort)。官方 ModelSelect 组件**未从包入口 re-export**(v0.21.0 自绘面板选择器即因此)——入口一旦导出即整体切换。
- **每次更新插件版本、以及 dsh 升级时,都主动查一遍「官方是否开放了整个预览模块」**(讨论 #9148:https://github.com/deepseek-ai/deepseek-harness/discussions/9148 )。两个落地形态,任一出现即整体切换:
  1. `ui-primitives` 把行号 diff 渲染提升为一级导出(查 `packages/client/ui-primitives/src/index.ts` 导出);
  2. `ui-deliverables` 的 client 入口 re-export `FileDiff` / `hunkRows` / `splitRows`(查 `packages/client/ui-deliverables/src/client/index.ts` 的导出——机制已实证可行,boot 图行可 require,只差这一行导出)。
  一旦落地:**整体删除 LineDiff 换官方组件**,本节随之作废。
- **dsh 升级版本时,按序检查三件事**:
  1. `packages/client/ui-deliverables/src/client/FileDiff.tsx` 是否演进(新增 hunk 折叠、词级 intra-line 高亮等)→ 有需要的就把能力同步进 LineDiff;
  2. `FileDiff.module.css` / `ReviewTab.module.css` 与 file-diff alias token 是否更名/增删 → 同步 CSS 里的 token 名与结构;
  3. 上面的「官方开放预览模块」检查。
- 原则:不要往 LineDiff 里堆功能(折叠、词级高亮这类先等官方);它是通往官方组件的桥接,不是自研方向。

## 与 dsh-better-sidebar 生态的关系

- 插件要进 better-sidebar 设置页的「侧边卡片」分区/推荐目录,靠的是:注册 Tab 时提供 `title` / `description` / `icon`(卡片自动生成),以及仓库打好 `dsh-better-sidebar` topic。推荐目录本身维护在 better-sidebar 仓库的 `src/client/plugins-tabs.ts`,收录需要向该仓库提 PR。
- **底座不是前置**:没装它时本插件走 DSH 原生右侧栏(见不变量 6)。底座崩了/还没修好,用户仍能用原生通道,这也是 v0.4.0 的出发点。
- 本插件与内置 `git` Tab(「文件变动」)是互补关系:内置管暂存/提交/还原/历史,本插件管分支树、图谱、提交详情与更全的分支/提交操作。
