/**
 * Layout probe: drives a RUNNING clean dsh web instance and records which chrome
 * the panel picks at a range of container heights.
 *
 * The panel never asks whether it is the bottom workbench or the native right
 * sidebar — it measures its container. This script exists because that rule has
 * broken twice: v0.1.3 judged by height alone and turned a 1500x300 workbench
 * into a single column, and v0.3.5 still flipped a wide-but-short workbench into
 * the tall-and-narrow chrome. Run it before and after changing the thresholds.
 *
 *   node scripts/layout-probe.mjs "http://127.0.0.1:3099/?token=…" [out-dir]
 *
 * Playwright is loaded from DSH_CHECKOUT, or DIG_PROBE_PLAYWRIGHT (package path).
 * DIG_PROBE_WORKSPACE and DIG_PROBE_SESSION_ID select an existing session.
 * DIG_PROBE_LOCALE sets the browser locale (zh-CN matches this probe's labels).
 * DIG_PROBE_OVERVIEW=1 adds temporary repository checks; also set
 * DIG_PROBE_DESTRUCTIVE=1 for stage/commit/push/discard/undo.
 * The probe connects to the supplied instance; it does not start DSH.
 */
import { createRequire } from 'node:module'
import { mkdirSync, readdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cleanupOverview, installOverviewMonitor, prepareOverview, runOverview } from './overview-probe.mjs'

const url = process.argv[2]
if (url === undefined || url === '') {
  console.error('usage: node scripts/layout-probe.mjs <web-url-with-token> [out-dir]')
  process.exit(1)
}

const outDir = process.argv[3] === undefined || process.argv[3] === '' ? '/tmp/layout-probe' : process.argv[3]
mkdirSync(outDir, { recursive: true })

function loadPlaywright() {
  const configured = process.env.DIG_PROBE_PLAYWRIGHT
  if (configured !== undefined && configured !== '') return createRequire(resolve(configured, 'package.json'))('playwright')
  const checkout = process.env.DSH_CHECKOUT === undefined || process.env.DSH_CHECKOUT === ''
    ? '/Users/kanna/project/deepseek-harness'
    : process.env.DSH_CHECKOUT
  const store = join(checkout, 'node_modules', '.pnpm')
  const candidates = []
  if (existsSync(store)) {
    for (const name of readdirSync(store)) {
      if (name.indexOf('playwright@') !== 0) continue
      candidates.push(join(store, name, 'node_modules', 'playwright', 'package.json'))
    }
  }
  candidates.push(join(checkout, 'node_modules', 'playwright', 'package.json'))
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue
    try { return createRequire(candidate)('playwright') } catch (error) { void error }
  }
  throw new Error('playwright not found under ' + checkout + ' (set DSH_CHECKOUT)')
}

const { chromium } = loadPlaywright()
const browser = await chromium.launch({ headless: true, channel: process.env.DSH_SHOT_CHANNEL === undefined ? 'chrome' : process.env.DSH_SHOT_CHANNEL })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, locale: process.env.DIG_PROBE_LOCALE })

const log = (message) => console.log('[probe] ' + message)
let overview = null

// ssr-check only renders the empty state (no repository resolved), so a crash in
// the data-driven chrome — branch rows, changes, history — only ever shows up on a
// real page. An uncaught error means the panel fell back to better-sidebar's error
// boundary, which is exactly the regression this probe exists to catch.
const pageErrors = []
page.on('pageerror', (error) => {
  pageErrors.push(String(error.message))
  log('PAGEERROR ' + String(error.message).slice(0, 300))
})
const settle = (ms) => page.waitForTimeout(ms === undefined ? 1200 : ms)

async function clickText(text, options) {
  const locators = [page.getByRole('button', { name: text, exact: true }), page.getByText(text, { exact: true })]
  for (const locator of locators) {
    try {
      const target = locator.first()
      if (await target.count() === 0) continue
      await target.click({ timeout: options !== undefined && options.timeout !== undefined ? options.timeout : 6000 })
      await settle(options !== undefined && options.wait !== undefined ? options.wait : 1200)
      return true
    } catch (error) { void error }
  }
  log('MISS ' + text)
  return false
}

/** Onboarding takeovers are host-version drift, not plugin state: 0.3.0-rc.1 puts
 *  a sign-in takeover ("开始使用") and a credential step on top of the welcome
 *  notice alpha.4 showed. Dismiss whatever is on screen before touching the
 *  composer, otherwise the modal swallows the click. */
async function dismissOnboarding() {
  const labels = ['继续', '关闭', '稍后配置', '稍后再说']
  for (let round = 0; round < 6; round++) {
    if (await page.locator('[role="dialog"]:visible').count() === 0) return
    let clicked = false
    for (const label of labels) {
      const button = page.locator('[role="dialog"]:visible').getByRole('button', { name: label, exact: true }).first()
      if (await button.count() === 0) continue
      try {
        await button.click({ timeout: 2000 })
        clicked = true
        await settle(500)
      } catch (error) { void error }
    }
    /* 0.3.0-rc.1's sign-in takeover has no dismiss button (only `添加 API Key`
     * and `登录`); Escape closes it. Without this the composer is unreachable
     * and every data path stays unverified. */
    if (!clicked) {
      await page.keyboard.press('Escape').catch((error) => { void error })
      await settle(500)
    }
  }
}

async function enterSession() {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await settle(7000)
  await dismissOnboarding()
  const workspace = process.env.DIG_PROBE_WORKSPACE
  if (workspace !== undefined && workspace !== '') {
    const workspaceRow = page.locator('[role="treeitem"][data-row-key^="workspace:"]').filter({ hasText: workspace }).first()
    await workspaceRow.waitFor({ state: 'visible', timeout: 15000 })
    if (await workspaceRow.getAttribute('aria-expanded') !== 'true') await workspaceRow.click()
    const sessionId = process.env.DIG_PROBE_SESSION_ID
    if (sessionId === undefined || sessionId === '') throw new Error('DIG_PROBE_WORKSPACE requires DIG_PROBE_SESSION_ID')
    const session = page.locator('[role="treeitem"][data-row-key="session:' + sessionId + '"]').first()
    await session.click({ timeout: 15000 })
    await page.getByRole('button', { name: /^(打开右侧边栏|Open right sidebar)$/ }).waitFor({ state: 'visible', timeout: 15000 })
    return
  }
  await dismissOnboarding()
  /* 0.3.0-rc.1's start page asks for a workspace before it renders a composer
     ("选择一个工作区开始"); alpha.4 opened the composer directly. Pick the
     probe workspace from that chip when the editor is missing, then fall back
     to the old new-session button for hosts that still have it. */
  if (await page.locator('textarea, [contenteditable="true"]').count() === 0) {
    const chip = page.getByRole('button', { name: /^(选择工作区|Choose workspace)$/ }).first()
    if (await chip.count() > 0) {
      await chip.click({ timeout: 6000 }).catch((error) => { void error })
      await settle(800)
      const wanted = process.env.DIG_PROBE_WORKSPACE
      const item = wanted !== undefined && wanted !== ''
        ? page.getByText(wanted, { exact: true }).first()
        : page.locator('[role="menuitem"], [role="option"]').first()
      if (await item.count() > 0) await item.click({ timeout: 6000 }).catch((error) => { void error })
      await settle(2000)
      await dismissOnboarding()
    }
  }
  if (await page.locator('textarea, [contenteditable="true"]').count() === 0) { if (!await clickText('新建会话')) await clickText('New session') }
  await settle(2000)
  await dismissOnboarding()
  const editor = page.locator('textarea, [contenteditable="true"]').first()
  await editor.waitFor({ state: 'visible', timeout: 15000 })
  await editor.click({ timeout: 8000 })
  await page.keyboard.type('布局探针会话')
  await page.getByRole('button', { name: /^(发送消息|Send message)$/ }).first().click({ timeout: 8000 })
  await settle(7000)
}

/** The panel's home moved: 0.1.6 hosts it in the right-sidebar dock, and the
 *  old bottom-workbench entry ("展开底部面板" / .nArs4W_tabBarPlus) is gone. The
 *  panel is opened from the sidebar's start page, where its card carries the
 *  title/description this plugin registered.
 *
 *  better-sidebar 0.21 renders that card as a guide-entry button that carries the
 *  tab id but no description text, so the card is looked up by id first and only
 *  falls back to the old description probe. */
async function openPanel() {
  if (await page.locator('.dig-root:visible').count() > 0) return
  await clickText('打开右侧边栏') || await clickText('Open right sidebar')
  await settle(3000)
  let card = null
  for (const selector of ['[data-sidebar-right-guide-entry="dsh-ide-git:panel"]', '[data-sidebar-right-guide-entry="ide-git"]']) {
    const found = page.locator(selector).first()
    if (await found.count() > 0) { card = found; break }
  }
  if (card === null) card = page.locator('button').filter({ has: page.locator('span', { hasText: 'IDE 级 Git 面板' }) }).first()
  if (await card.count() === 0) throw new Error('the Git card is not on the sidebar start page')
  await card.click({ timeout: 8000 })
  await settle(6000)
}

/** ssr-check renders the PRE-repository state, so it can never catch a crash in
 *  the chrome that only exists once data arrives (the 2026-09-14 BranchRow bug:
 *  every empty-state path was green while the real panel died). This is the
 *  data half: one repository, one branch row, one commit, and the changed-file
 *  rows all have to be visible before the width sweep means anything. */
async function dataChrome() {
  return page.evaluate(() => {
    const root = Array.from(document.querySelectorAll('.dig-root'))
      .find((node) => node.getBoundingClientRect().width > 0)
    if (root === undefined) return null
    const count = (selector) => root.querySelectorAll(selector).length
    const sample = (selector) => Array.from(root.querySelectorAll(selector))
      .slice(0, 4)
      .map((node) => (node.textContent === null ? '' : node.textContent).trim())
      .filter((value) => value !== '')
    return {
      branches: count('[data-pane="tree"] .dig-row'),
      branchNames: sample('[data-pane="tree"] .dig-row-label'),
      commits: count('.dig-commit'),
      commitSubjects: sample('.dig-commit-subject'),
      changes: count('.dig-row-file'),
      changeFiles: sample('.dig-row-file .dig-row-label'),
      repo: root.querySelector('.dig-repo-name') === null ? '' : root.querySelector('.dig-repo-name').textContent.trim(),
      empty: sample('.dig-empty'),
    }
  })
}

const CHROMES = ['dig-body-columns', 'dig-body-stack', 'dig-body-compact']

/**
 * In the three-pane chrome the changes pane is a fixed 290px column, and the header
 * packs a fold button plus four toolbar icons. When it overflows, the rightmost icon
 * is simply clipped — invisible in a summary of the panel, obvious to whoever is
 * looking at it (reported on v0.3.8).
 */
async function headerOverflow() {
  return page.evaluate(() => {
    const head = document.querySelector('.dig-changes-head')
    if (head === null) return null
    const icons = head.querySelectorAll('.dig-icon-btn')
    const last = icons.length === 0 ? null : icons[icons.length - 1]
    const headBox = head.getBoundingClientRect()
    const parentBox = head.parentElement === null ? headBox : head.parentElement.getBoundingClientRect()
    const lastBox = last === null ? null : last.getBoundingClientRect()
    return {
      width: Math.round(headBox.width),
      // Content-box vs border-box shows up as the header being WIDER than the pane
      // that holds it, not as internal scroll overflow — compare with the parent.
      bleed: Math.round(headBox.right - parentBox.right),
      lastIcon: lastBox === null ? null : Math.round(lastBox.right),
      parentRight: Math.round(parentBox.right),
    }
  })
}

/**
 * History rows (issue #60): every row must start its graph column at the same
 * x and keep the author column the same width, and the subject must take all
 * the space left over (no trailing spacer splitting the remainder, leaving
 * blank space beside an ellipsised title).
 */
async function commitRowLayout() {
  return page.evaluate(() => {
    const root = Array.from(document.querySelectorAll('.dig-root'))
      .find((node) => node.getBoundingClientRect().width > 0)
    if (root === undefined) return null
    const rows = Array.from(root.querySelectorAll('.dig-commit'))
    if (rows.length === 0) return null
    const samples = []
    for (const row of rows) {
      const box = row.getBoundingClientRect()
      const graph = row.querySelector('.dig-graph')
      const author = row.querySelector('.dig-commit-author')
      const subject = row.querySelector('.dig-commit-subject')
      if (graph === null || author === null || subject === null) continue
      const graphBox = graph.getBoundingClientRect()
      const authorBox = author.getBoundingClientRect()
      const subjectBox = subject.getBoundingClientRect()
      const paddingRight = parseFloat(getComputedStyle(row).paddingRight) || 0
      const subjectWidth = subjectBox.width
      samples.push({
        graphLeft: graphBox.left - box.left,
        authorWidth: authorBox.width,
        subjectWidth: subjectWidth,
        // A zero-width subject means the fixed columns already fill the row;
        // only a visible subject with leftover space is a layout failure.
        subjectGap: subjectWidth <= 2 ? 0 : box.right - paddingRight - subjectBox.right,
        subjectClipped: subject.scrollWidth > subject.clientWidth + 1,
        fill: row.querySelector('.dig-commit-fill') !== null,
      })
    }
    if (samples.length === 0) return null
    const spread = (pick) => {
      const values = samples.map(pick)
      return { min: Math.min(...values), max: Math.max(...values) }
    }
    const graph = spread((row) => row.graphLeft)
    const author = spread((row) => row.authorWidth)
    return {
      count: samples.length,
      graphLeft: Math.round(graph.min),
      graphSpread: Math.round((graph.max - graph.min) * 10) / 10,
      authorWidth: Math.round(author.min),
      authorSpread: Math.round((author.max - author.min) * 10) / 10,
      subjectGap: Math.round(Math.max(...samples.map((row) => row.subjectGap))),
      subjectWidth: Math.round(Math.min(...samples.map((row) => row.subjectWidth))),
      clipped: samples.filter((row) => row.subjectClipped).length,
      fill: samples.some((row) => row.fill),
    }
  })
}

async function chromeOf() {
  // Only the visible root counts: a folded workbench keeps its DOM node around,
  // so a page-wide class lookup mixes two chromes together.
  const visible = page.locator('.dig-root:visible').first()
  const root = await visible.boundingBox()
  const found = []
  for (const name of CHROMES) {
    if (await page.locator('.dig-root:visible .' + name).count() > 0) found.push(name.replace('dig-body-', ''))
  }
  const rail = await page.locator('.dig-rail-vertical').count() > 0 ? 'vertical' : 'horizontal'
  return {
    width: root === null ? 0 : Math.round(root.width),
    height: root === null ? 0 : Math.round(root.height),
    chrome: found.join('+') === '' ? 'none' : found.join('+'),
    rail: rail,
  }
}

/* Width decides the chrome (invariant 7), so the sweep drives width: the panel
   lives in the right-sidebar dock, and its pane tracks the window. */
/* 744 and 446 are the panel widths from issue #60: one long branch badge must
   keep the graph column aligned, and the subject must reach the right edge. */
const WIDTHS = [1600, 1440, 1280, 1120, 980, 860, 760, 744, 660, 560, 460, 446, 380]
const rows = []

try {
  overview = prepareOverview()
  const monitor = overview === null ? null : await installOverviewMonitor(page)
  await enterSession()
  await openPanel()

  /* The host answers asynchronously; wait for the first commit row so the
     counts below describe loaded data rather than the loading skeleton. A
     repository with no commit at all still has a branch row, so this timeout
     is only the failure path and reports the real state below. */
  try {
    await page.locator('.dig-root:visible .dig-commit').first().waitFor({ state: 'visible', timeout: 25000 })
  } catch (error) { void error }
  const data = await dataChrome()
  if (data === null) {
    log('FAILED: no visible .dig-root — the panel never mounted')
    process.exitCode = 1
  } else {
    log('data: repo=' + JSON.stringify(data.repo)
      + ', branches=' + data.branches + ' ' + JSON.stringify(data.branchNames)
      + ', commits=' + data.commits + ' ' + JSON.stringify(data.commitSubjects)
      + ', changes=' + data.changes + ' ' + JSON.stringify(data.changeFiles)
      + (data.empty.length === 0 ? '' : ', empty=' + JSON.stringify(data.empty)))
    if (data.branches === 0) {
      log('FAILED: no branch rows — the panel is not bound to the probe repository (set DIG_PROBE_WORKSPACE/DIG_PROBE_SESSION_ID)')
      process.exitCode = 1
    }
    if (data.commits === 0) {
      log('FAILED: no commit rows — the history pane never rendered')
      process.exitCode = 1
    }
  }

  if (overview !== null) {
    const overviewReport = await runOverview({ page, fixtures: overview, monitor, outDir, log })
    if (overviewReport.status !== 'PASS') process.exitCode = 1
  } else {
    log('overview NOT RUN: set DIG_PROBE_OVERVIEW=1 for real repository regression')
  }

  for (const width of WIDTHS) {
    await page.setViewportSize({ width: width, height: 1000 })
    await settle(900)
    const state = await chromeOf()
    rows.push({ requested: width, actual: state.width, state: state })
    await page.locator('.dig-root').first().screenshot({ path: join(outDir, 'w' + String(width).padStart(4, '0') + '.png') })
    const head = await headerOverflow()
    log('viewport ' + width + ' → panel ' + state.width + 'px, chrome=' + state.chrome + ', rail=' + state.rail
      + (head === null ? '' : ', changes-header ' + head.width + 'px bleed=' + head.bleed
        + ' lastIconRight=' + head.lastIcon + ' paneRight=' + head.parentRight))
    if (head !== null && (head.bleed > 1 || (head.lastIcon !== null && head.lastIcon > head.parentRight + 1))) {
      log('FAILED: the changes header clips its toolbar (panel ' + state.width + 'px wide)')
      process.exitCode = 1
    }
    const history = await commitRowLayout()
    if (history !== null) {
      log('  history rows=' + history.count + ' graphLeft=' + history.graphLeft + ' graphSpread=' + history.graphSpread
        + ' author=' + history.authorWidth + ' authorSpread=' + history.authorSpread
        + ' subjectWidthMin=' + history.subjectWidth + ' subjectGapMax=' + history.subjectGap
        + ' clipped=' + history.clipped + ' fill=' + history.fill)
      if (history.graphSpread > 1.5) {
        log('FAILED: graph lanes drift horizontally across commit rows (spread ' + history.graphSpread + 'px at panel ' + state.width + 'px)')
        process.exitCode = 1
      }
      if (history.authorSpread > 1.5) {
        log('FAILED: the author column changes width between commit rows (spread ' + history.authorSpread + 'px at panel ' + state.width + 'px)')
        process.exitCode = 1
      }
      if (history.fill === true) {
        log('FAILED: a trailing .dig-commit-fill still competes with the subject for free space')
        process.exitCode = 1
      }
      if (history.subjectGap > 1.5) {
        log('FAILED: the commit subject leaves ' + history.subjectGap + 'px of blank space to its right (panel ' + state.width + 'px)')
        process.exitCode = 1
      }
    }
  }

  console.log('\nviewport | panel | chrome            | rail')
  console.log('---------|-------|-------------------|----------')
  for (const row of rows) {
    console.log(
      String(row.requested).padStart(8) + ' |' +
      String(row.actual).padStart(6) + ' | ' +
      row.state.chrome.padEnd(17) + ' | ' + row.state.rail,
    )
  }
  const widths = rows.map((row) => row.actual)
  if (new Set(widths).size === 1) {
    log('WARNING: the panel width never changed — the dock ignored the viewport sweep')
    process.exitCode = 1
  }

  if (pageErrors.length > 0) {
    log('FAILED: the panel raised ' + pageErrors.length + ' uncaught error(s) — the chrome crashed')
    for (const line of pageErrors.slice(0, 5)) log('  ' + line.slice(0, 200))
    process.exitCode = 1
  }
} finally {
  try { await browser.close() }
  finally { cleanupOverview(overview) }
}
