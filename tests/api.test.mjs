/**
 * dsh-ide-git — API integration test.
 *
 * Drives the real host-half route against a throwaway git repository created in
 * the OS temp dir: parses (porcelain -z / numstat -z / log record format),
 * mutations (stage / unstage / commit / branch / tag), and every guard
 * (confirm, ref injection, path escape, method lookup, trust fence).
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync, chmodSync, realpathSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { execFileSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { apply, repoScanCache, REPOS_CACHE_TTL_MS } from '../src/index.js'
import { gitLog, parsePorcelain, untrackedStatsOf, UNTRACKED_STATS_LIMITS } from '../src/host/git.js'

let repo = ''
let route = null
let connectionRoutes = null

const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' })

function call(method, payload, headers, httpMethod = 'POST') {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter()
    req.method = httpMethod
    req.url = '/dsh-ide-git/api/' + method
    req.headers = Object.assign({ host: '127.0.0.1:3080', 'content-type': 'application/json' }, headers)
    req.destroy = () => {}
    const res = {
      statusCode: 0,
      writeHead(status) { this.statusCode = status },
      end(text) {
        try { resolve({ status: this.statusCode, body: JSON.parse(text) }) } catch (error) { reject(error) }
      },
    }
    void route.handler(req, res)
    req.emit('data', Buffer.from(JSON.stringify(payload === undefined ? {} : payload)))
    req.emit('end')
  })
}

before(() => {
  connectionRoutes = new Map()
  const connection = {
    fetch: {
      register: (spec) => {
        connectionRoutes.set(spec.path, spec)
        return () => { connectionRoutes.delete(spec.path) }
      },
    },
  }
  const ctx = {
    effect: (fn) => fn(),
    webServer: { register: (spec) => { route = spec; return () => {} } },
    inject: (capabilities, callback) => {
      if (capabilities.includes('connection') === true) {
        callback({ get: (name) => (name === 'connection' ? connection : undefined), effect: (fn) => fn() })
      }
    },
  }
  apply(ctx)
  assert.equal(route.kind, 'prefix')
  assert.equal(route.path, '/dsh-ide-git/api')

  repo = mkdtempSync(join(tmpdir(), 'dsh-ide-git-api-'))
  git('init', '-q', '-b', 'main')
  // Fixture isolation: Windows Git for Windows ships a system-level
  // core.autocrlf=true that rewrites LF to CRLF on every checkout/restore,
  // which breaks byte-exact assertions on files written back by the
  // discard/undo round-trip. The throwaway repo must not inherit any host
  // line-ending policy.
  git('config', 'core.autocrlf', 'false')
  git('config', 'core.eol', 'lf')
  git('config', 'user.name', 'Check')
  git('config', 'user.email', 'check@example.com')
  writeFileSync(join(repo, 'a.txt'), 'one\n')
  git('add', '-A')
  git('commit', '-q', '-m', 'first')
  writeFileSync(join(repo, 'a.txt'), 'one\ntwo\n')
  mkdirSync(join(repo, 'sub'))
  writeFileSync(join(repo, 'sub', 'b.txt'), 'bee\n')
  git('add', '-A')
  git('commit', '-q', '-m', 'second\n\nbody line')
  git('tag', 'v1')
  git('checkout', '-q', '-b', 'feature')
  writeFileSync(join(repo, 'c.txt'), 'see\n')
  git('add', '-A')
  git('commit', '-q', '-m', 'third on feature')
  git('checkout', '-q', 'main')
  writeFileSync(join(repo, 'a.txt'), 'one\ntwo\nthree\n')
  writeFileSync(join(repo, 'untracked.txt'), 'new\n')
  writeFileSync(join(repo, 'staged.txt'), 'staged\n')
  git('add', 'staged.txt')
})

after(() => {
  if (repo !== '') rmSync(repo, { recursive: true, force: true })
})

test('summary classifies staged / unstaged / untracked with diffstats', async () => {
  const { status, body } = await call('summary', { cwd: repo })
  assert.equal(status, 200)
  assert.equal(body.ok, true)
  assert.equal(body.data.branch, 'main')
  assert.equal(body.data.detached, false)
  assert.deepEqual(body.data.changes.staged.map((file) => file.path), ['staged.txt'])
  const unstaged = body.data.changes.unstaged.map((file) => file.path)
  assert.deepEqual(unstaged, ['a.txt'])
  assert.equal(body.data.changes.unstaged[0].additions, 1)
  assert.deepEqual(body.data.changes.untracked.map((file) => file.path), ['untracked.txt'])
  assert.equal(body.data.changes.untracked[0].additions, 1)
  assert.equal(body.data.changes.untracked[0].deletions, 0)
  assert.equal(body.data.changes.untracked[0].binary, false)
  assert.ok(Array.isArray(body.data.worktrees))
  assert.equal(body.data.worktrees.length, 1)
  // v0.18.7: HEAD hash — the client's poll diffs it to notice OUTSIDE
  // commits/checkouts and re-pull branches + history on its own.
  assert.match(body.data.head, /^[0-9a-f]{40}$/)
  assert.equal(body.data.head, git('rev-parse', 'HEAD').trim())
})

test('summary with stats: false defers the diffstats, stats delivers phase two (issue #11)', async () => {
  const deferred = await call('summary', { cwd: repo, stats: false })
  assert.equal(deferred.status, 200)
  assert.equal(deferred.body.data.statsDeferred, true)
  // Rows are complete without the numbers; stats simply read as 0 until the merge.
  assert.deepEqual(deferred.body.data.changes.staged.map((file) => file.path), ['staged.txt'])
  assert.equal(deferred.body.data.changes.unstaged[0].additions, 0)
  assert.equal(deferred.body.data.changes.unstaged[0].deletions, 0)
  // A summary without the flag keeps the legacy single-phase shape.
  const full = await call('summary', { cwd: repo })
  assert.equal(full.body.data.statsDeferred, false)
  assert.equal(full.body.data.changes.unstaged[0].additions, 1)
  assert.equal(full.body.data.changes.untracked[0].additions, 1)

  const second = await call('stats', { cwd: repo })
  assert.equal(second.status, 200)
  assert.equal(second.body.ok, true)
  const unstaged = second.body.data.unstaged.filter((row) => row[0] === 'a.txt')
  assert.equal(unstaged.length, 1)
  assert.equal(unstaged[0][1], 1)
  assert.equal(unstaged[0][2], 0)
  assert.equal(unstaged[0][3], false)
  const staged = second.body.data.staged.filter((row) => row[0] === 'staged.txt')
  assert.equal(staged.length, 1)
  assert.equal(staged[0][1], 1)
  const untracked = second.body.data.untracked.filter((row) => row[0] === 'untracked.txt')
  assert.equal(untracked.length, 1)
  assert.deepEqual(untracked[0], ['untracked.txt', 1, 0, false])
})

test('untracked files report added lines before and after staging (issue #56)', async () => {
  await withChangesFixture(async (root, run) => {
    writeFileSync(join(root, 'lines.txt'), 'a\nb\nc')
    writeFileSync(join(root, 'empty.txt'), '')
    writeFileSync(join(root, 'nul.bin'), Buffer.from([0x61, 0x00, 0x62, 0x0a]))
    writeFileSync(join(root, 'big.txt'), 'x\n'.repeat(1024 * 1024 / 2 + 8))
    writeFileSync(join(root, '带 空格.txt'), 'one\ntwo\n')
    mkdirSync(join(root, 'nested'))
    writeFileSync(join(root, 'nested', 'deep.txt'), 'd\n')
    mkdirSync(join(root, 'nested-repo'))
    execFileSync('git', ['init', '-q'], { cwd: join(root, 'nested-repo'), encoding: 'utf8' })
    writeFileSync(join(root, 'nested-repo', 'inner.txt'), 'in\n')
    if (process.platform !== 'win32') {
      symlinkSync('lines.txt', join(root, 'link.txt'))
      symlinkSync('missing-target.txt', join(root, 'dangling.txt'))
      writeFileSync(join(root, 'odd\tname\n.txt'), 'o\n')
    }
    if (process.platform !== 'win32' && typeof process.getuid === 'function' && process.getuid() !== 0) {
      writeFileSync(join(root, 'locked.txt'), 'secret\n')
      chmodSync(join(root, 'locked.txt'), 0o000)
    }

    const full = await call('summary', { cwd: root })
    assert.equal(full.status, 200)
    const untracked = new Map(full.body.data.changes.untracked.map((row) => [row.path, row]))
    const expectAdd = (file, additions, binary = false) => {
      const row = untracked.get(file)
      assert.ok(row !== undefined, 'untracked row missing: ' + file)
      assert.equal(row.additions, additions, 'additions for ' + file)
      assert.equal(row.deletions, 0, 'deletions for ' + file)
      assert.equal(row.binary, binary, 'binary flag for ' + file)
    }
    expectAdd('lines.txt', 3)
    expectAdd('empty.txt', 0)
    expectAdd('nul.bin', 0, true)
    expectAdd('big.txt', 0)
    expectAdd('带 空格.txt', 2)
    expectAdd('nested/deep.txt', 1)
    if (process.platform !== 'win32') {
      expectAdd('link.txt', 0)
      expectAdd('dangling.txt', 0)
      expectAdd('odd\tname\n.txt', 1)
      if (untracked.has('locked.txt') === true) expectAdd('locked.txt', 0)
    }
    assert.ok(untracked.has('nested-repo/'), 'a nested repository is reported as an untracked directory')
    expectAdd('nested-repo/', 0)

    const deferred = await call('summary', { cwd: root, stats: false })
    assert.equal(deferred.status, 200)
    assert.equal(deferred.body.data.changes.untracked.find((row) => row.path === 'lines.txt').additions, 0)

    const stats = await call('stats', { cwd: root })
    assert.equal(stats.status, 200)
    const rows = new Map(stats.body.data.untracked.map((row) => [row[0], row]))
    assert.deepEqual(rows.get('lines.txt'), ['lines.txt', 3, 0, false])
    assert.deepEqual(rows.get('nul.bin'), ['nul.bin', 0, 0, true])
    assert.deepEqual(rows.get('带 空格.txt'), ['带 空格.txt', 2, 0, false])
    assert.equal(rows.has('big.txt'), false)
    if (process.platform !== 'win32') {
      assert.equal(rows.has('link.txt'), false)
      assert.deepEqual(rows.get('odd\tname\n.txt'), ['odd\tname\n.txt', 1, 0, false])
      assert.equal(rows.has('dangling.txt'), false)
    }

    run('add', '--', 'lines.txt')
    const staged = await call('summary', { cwd: root })
    const stagedRow = staged.body.data.changes.staged.find((row) => row.path === 'lines.txt')
    assert.equal(stagedRow.additions, 3)
    assert.equal(stagedRow.deletions, 0)
    assert.equal(staged.body.data.changes.untracked.some((row) => row.path === 'lines.txt'), false)
    const stagedStats = await call('stats', { cwd: root })
    assert.deepEqual(stagedStats.body.data.staged.find((row) => row[0] === 'lines.txt'), ['lines.txt', 3, 0, false])
    assert.equal(stagedStats.body.data.untracked.some((row) => row[0] === 'lines.txt'), false)

    run('commit', '-q', '-m', 'add lines')
    const cleanStats = await call('stats', { cwd: root })
    assert.equal(cleanStats.body.data.staged.some((row) => row[0] === 'lines.txt'), false)
    assert.equal(cleanStats.body.data.untracked.some((row) => row[0] === 'lines.txt'), false)
  })
})

test('untracked stats enforce file, per-file and total byte limits and skip non-regular paths (issue #56)', async () => {
  assert.equal(UNTRACKED_STATS_LIMITS.files, 1000)
  assert.equal(UNTRACKED_STATS_LIMITS.fileBytes, 1024 * 1024)
  assert.equal(UNTRACKED_STATS_LIMITS.totalBytes, 8 * 1024 * 1024)
  const root = mkdtempSync(join(tmpdir(), 'dig-untracked-stats-'))
  try {
    writeFileSync(join(root, 'a.txt'), 'a\nb\n')
    writeFileSync(join(root, 'b.txt'), 'c\n')
    writeFileSync(join(root, 'c.txt'), 'd\n')
    writeFileSync(join(root, 'six.txt'), '12345\n')
    mkdirSync(join(root, 'dir'))
    if (process.platform !== 'win32') symlinkSync('a.txt', join(root, 'link.txt'))
    const paths = ['a.txt', 'b.txt', 'c.txt', 'six.txt', 'dir', 'link.txt', '../escape.txt']
    const base = { files: 10, fileBytes: 1024, totalBytes: 1024, concurrency: 1 }
    const all = await untrackedStatsOf(root, paths, base)
    assert.deepEqual([...all.keys()].sort(), ['a.txt', 'b.txt', 'c.txt', 'six.txt'])
    assert.deepEqual(all.get('a.txt'), { additions: 2, deletions: 0, binary: false })
    assert.deepEqual(all.get('six.txt'), { additions: 1, deletions: 0, binary: false })
    const limitedFiles = await untrackedStatsOf(root, ['a.txt', 'b.txt', 'c.txt'], Object.assign({}, base, { files: 2 }))
    assert.deepEqual([...limitedFiles.keys()].sort(), ['a.txt', 'b.txt'])
    const limitedFileBytes = await untrackedStatsOf(root, ['a.txt', 'six.txt'], Object.assign({}, base, { fileBytes: 4 }))
    assert.deepEqual([...limitedFileBytes.keys()], ['a.txt'])
    const limitedTotal = await untrackedStatsOf(root, ['a.txt', 'b.txt', 'c.txt'], Object.assign({}, base, { totalBytes: 6 }))
    assert.deepEqual([...limitedTotal.keys()], ['a.txt', 'b.txt'])
    assert.deepEqual([...await untrackedStatsOf(root, [])], [])
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

// Each changes fixture owns its index and line-ending policy. These tests run
// sequentially so gitLog captures only the request under measurement.
async function withChangesFixture(work, { unborn = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'dig-changes-'))
  const run = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  try {
    run('init', '-q', '-b', 'main')
    for (const [key, value] of Object.entries({ 'user.name': 'Changes Test', 'user.email': 'changes@example.invalid', 'core.autocrlf': 'false', 'core.eol': 'lf', 'commit.gpgsign': 'false', 'core.hooksPath': join(root, 'no-hooks') })) run('config', key, value)
    if (!unborn) {
      writeFileSync(join(root, 'base.txt'), 'base\n')
      run('add', '-A')
      run('commit', '-q', '-m', 'baseline')
    }
    return await work(root, run)
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) }
}

const changesStatusCommand = 'status --porcelain=v1 -z --untracked-files=all'
function assertChangesShape(data, root) {
  assert.deepEqual(Object.keys(data).sort(), ['changes', 'cwd', 'repoRoot', 'statsDeferred'])
  // macOS resolves /var → /private/var through git's --show-toplevel, so
  // compare canonical paths; the explicit-root branch keeps the caller's spelling.
  assert.equal(realpathSync(data.repoRoot), realpathSync(root))
  assert.equal(data.statsDeferred, true)
  assert.deepEqual(Object.keys(data.changes).sort(), ['conflicted', 'ignored', 'ignoredTruncated', 'staged', 'unstaged', 'untracked'])
  assert.deepEqual(data.changes.ignored, [])
  assert.equal(data.changes.ignoredTruncated, false)
  for (const group of ['staged', 'unstaged', 'untracked', 'conflicted']) {
    for (const row of data.changes[group]) {
      assert.equal(row.additions, 0)
      assert.equal(row.deletions, 0)
      assert.equal(row.binary, false, 'false means no binary statistics were read')
      assert.equal(typeof row.index, 'string')
      assert.equal(typeof row.worktree, 'string')
    }
  }
}

async function readChanges(root, extra = {}, commands = [changesStatusCommand]) {
  gitLog.length = 0
  const result = await call('changes', { cwd: root, repoRoot: root, ...extra })
  const actualCommands = gitLog.map((entry) => entry.argv)
  assert.deepEqual(actualCommands, commands)
  assert.equal(result.status, 200, JSON.stringify(result.body))
  assert.equal(result.body.ok, true)
  assertChangesShape(result.body.data, root)
  return result.body.data
}

async function equivalentChanges(root, extra = {}) {
  const reference = await call('summary', { cwd: root, repoRoot: root, stats: false, ignored: false })
  assert.equal(reference.status, 200, JSON.stringify(reference.body))
  const data = await readChanges(root, extra)
  assert.deepEqual(data.changes, reference.body.data.changes)
  return data
}

test('changes returns only deferred status groups for a clean repository in one git call', async () => {
  await withChangesFixture(async (root) => {
    const data = await equivalentChanges(root)
    assert.equal(data.cwd, root)
    for (const group of ['staged', 'unstaged', 'untracked', 'conflicted']) assert.deepEqual(data.changes[group], [])
  })
})

test('changes preserves mixed MM/add/delete/rename/binary and special-name rows', async () => {
  await withChangesFixture(async (root, run) => {
    const tracked = ['both.txt', 'delete.txt', 'rename before.txt', '中文 空格.txt', 'binary.bin']
    for (const file of tracked) writeFileSync(join(root, file), file === 'binary.bin' ? Buffer.from([0, 1, 2]) : 'before ' + file + '\n')
    run('add', '-A'); run('commit', '-q', '-m', 'tracked fixtures')
    writeFileSync(join(root, 'both.txt'), 'staged\n'); run('add', 'both.txt')
    writeFileSync(join(root, 'both.txt'), 'worktree\n')
    run('rm', '-q', 'delete.txt')
    run('mv', 'rename before.txt', 'rename after.txt')
    writeFileSync(join(root, 'added.txt'), 'added\n'); run('add', 'added.txt')
    writeFileSync(join(root, '中文 空格.txt'), 'changed\n')
    writeFileSync(join(root, 'binary.bin'), Buffer.from([0, 9, 8]))
    mkdirSync(join(root, 'nested', 'deeper'), { recursive: true })
    writeFileSync(join(root, 'nested', 'deeper', 'new file.txt'), 'new\n')
    if (process.platform !== 'win32') {
      writeFileSync(join(root, 'tab\tname.txt'), 'tab\n')
      writeFileSync(join(root, 'line\nname.txt'), 'line\n')
    }
    const { changes } = await equivalentChanges(root)
    const both = changes.staged.find((row) => row.path === 'both.txt')
    assert.equal(both.index, 'M'); assert.equal(both.worktree, 'M')
    assert.deepEqual(changes.unstaged.find((row) => row.path === 'both.txt'), both)
    const rename = changes.staged.find((row) => row.path === 'rename after.txt')
    assert.equal(rename.origPath, 'rename before.txt'); assert.equal(rename.index, 'R'); assert.equal(rename.worktree, ' ')
    assert.equal(changes.staged.find((row) => row.path === 'added.txt').index, 'A')
    assert.equal(changes.staged.find((row) => row.path === 'delete.txt').index, 'D')
    assert.equal(changes.unstaged.find((row) => row.path === 'binary.bin').binary, false)
    assert(changes.unstaged.some((row) => row.path === '中文 空格.txt'))
    assert(changes.untracked.some((row) => row.path === 'nested/deeper/new file.txt'))
    for (const row of changes.staged.filter((item) => item !== rename)) assert(!Object.hasOwn(row, 'origPath'))
    if (process.platform !== 'win32') for (const path of ['tab\tname.txt', 'line\nname.txt']) assert(changes.untracked.some((row) => row.path === path))
  })
})

test('changes hides untracked .DS_Store but keeps tracked edits and similar names (issue #45)', async () => {
  await withChangesFixture(async (root, run) => {
    // Clear any global macOS excludes so the fixture actually reports .DS_Store.
    const excludes = join(root, '.git', 'empty-excludes')
    writeFileSync(excludes, '')
    run('config', 'core.excludesFile', excludes)
    mkdirSync(join(root, 'nested'), { recursive: true })
    writeFileSync(join(root, '.DS_Store'), 'root metadata\n')
    writeFileSync(join(root, 'nested', '.DS_Store'), 'nested metadata\n')
    writeFileSync(join(root, 'notes.DS_Store'), 'not the exact metadata name\n')
    const before = await equivalentChanges(root)
    assert.deepEqual(before.changes.untracked.map((row) => row.path).sort(), ['notes.DS_Store'])
    run('add', '.DS_Store', 'nested/.DS_Store')
    run('commit', '-q', '-m', 'track Finder metadata')
    writeFileSync(join(root, '.DS_Store'), 'root metadata changed\n')
    writeFileSync(join(root, 'nested', '.DS_Store'), 'nested metadata changed\n')
    const after = await equivalentChanges(root)
    assert.deepEqual(after.changes.unstaged.map((row) => row.path).sort(), ['.DS_Store', 'nested/.DS_Store'])
    assert.deepEqual(after.changes.untracked.map((row) => row.path), ['notes.DS_Store'])
  })
})

test('changes shared porcelain parser preserves NUL-delimited control names and rename sources', () => {
  const rows = parsePorcelain('R  new\t中文.txt\0old\nname.txt\0?? nested/line\nname.txt\0')
  assert.deepEqual(rows, [
    { x: 'R', y: ' ', path: 'new\t中文.txt', origPath: 'old\nname.txt' },
    { x: '?', y: '?', path: 'nested/line\nname.txt', origPath: undefined },
  ])
})

test('changes puts a real merge conflict only in conflicted', async () => {
  await withChangesFixture(async (root, run) => {
    run('checkout', '-q', '-b', 'topic')
    writeFileSync(join(root, 'base.txt'), 'topic\n'); run('commit', '-qam', 'topic')
    run('checkout', '-q', 'main')
    writeFileSync(join(root, 'base.txt'), 'main\n'); run('commit', '-qam', 'main')
    assert.throws(() => run('merge', '--no-edit', 'topic'), (error) => error.status === 1)
    const { changes } = await equivalentChanges(root)
    assert.deepEqual(changes.conflicted.map((row) => [row.path, row.index, row.worktree]), [['base.txt', 'U', 'U']])
    assert.deepEqual(changes.staged, []); assert.deepEqual(changes.unstaged, [])
  })
})

test('changes does not cap nested untracked files or read ignored/statistics opt-ins', async () => {
  await withChangesFixture(async (root, run) => {
    writeFileSync(join(root, '.gitignore'), 'ignored/\n')
    run('add', '.gitignore'); run('commit', '-q', '-m', 'ignore')
    mkdirSync(join(root, 'ignored')); writeFileSync(join(root, 'ignored', 'hidden.txt'), 'hidden\n')
    mkdirSync(join(root, 'nested'))
    for (let index = 0; index < 513; index += 1) writeFileSync(join(root, 'nested', String(index).padStart(3, '0') + '.txt'), 'new\n')
    const data = await equivalentChanges(root, { stats: true, ignored: true })
    assert.equal(data.changes.untracked.length, 513)
    assert(data.changes.untracked.every((row) => row.path.startsWith('nested/') && row.path.endsWith('.txt')))
  })
})

test('summary only labels detached HEAD with an exact lightweight or annotated tag', async () => {
  await withChangesFixture(async (root, run) => {
    const read = async () => (await call('summary', { cwd: root, stats: false })).body.data
    run('tag', 'v1')
    assert.equal((await read()).headTag, '')
    run('checkout', '-q', '--detach', 'HEAD')
    const tip = await read()
    assert.equal(tip.branch, 'HEAD')
    assert.equal(tip.detached, true)
    assert.equal(tip.headTag, 'v1')
    run('commit', '--allow-empty', '-m', 'past the tag')
    assert.equal((await read()).headTag, '')
    run('tag', '-a', 'v2', '-m', 'release')
    assert.equal((await read()).headTag, 'v2')
  })
})

test('changes supports detached HEAD without reading HEAD or branches', async () => {
  await withChangesFixture(async (root, run) => {
    run('checkout', '-q', '--detach', 'HEAD')
    writeFileSync(join(root, 'base.txt'), 'detached edit\n')
    const data = await equivalentChanges(root)
    assert.deepEqual(data.changes.unstaged.map((row) => row.path), ['base.txt'])
  })
})

test('changes supports an unborn repository before and after staging', async () => {
  await withChangesFixture(async (root, run) => {
    const empty = await readChanges(root)
    for (const group of ['staged', 'unstaged', 'untracked', 'conflicted']) assert.deepEqual(empty.changes[group], [])
    writeFileSync(join(root, 'added.txt'), 'added\n'); run('add', 'added.txt')
    writeFileSync(join(root, 'new.txt'), 'new\n')
    const data = await readChanges(root)
    assert.deepEqual(data.changes.staged.map((row) => [row.path, row.index, row.worktree]), [['added.txt', 'A', ' ']])
    assert.deepEqual(data.changes.untracked.map((row) => row.path), ['new.txt'])
  }, { unborn: true })
})

test('changes resolves a subdirectory root and keeps explicit-root precedence', async () => {
  await withChangesFixture(async (root) => {
    const child = join(root, 'sub'); mkdirSync(child)
    writeFileSync(join(root, 'base.txt'), 'changed\n')
    const data = await readChanges(root, { cwd: child, repoRoot: undefined }, ['rev-parse --show-toplevel', changesStatusCommand])
    assert.equal(data.cwd, child)
    assert.deepEqual(data.changes.unstaged.map((row) => row.path), ['base.txt'])
    const explicit = await readChanges(root, { cwd: tmpdir() })
    assert.equal(explicit.cwd, tmpdir())
    assert.deepEqual(explicit.changes, data.changes)
  })
})

test('changes rejects invalid paths and preserves existing non-repository/spawn error codes', async () => {
  await withChangesFixture(async (root) => {
    for (const payload of [{}, { cwd: '' }, { cwd: 'relative' }, { cwd: '', repoRoot: root }, { cwd: root, repoRoot: '' }, { cwd: root, repoRoot: 'relative' }]) {
      gitLog.length = 0
      const result = await call('changes', payload)
      assert.equal(result.status, 400, JSON.stringify(payload)); assert.equal(result.body.error.code, 'bad-request')
      assert.deepEqual(gitLog, [])
    }
    const outside = mkdtempSync(join(tmpdir(), 'dig-changes-outside-'))
    try {
      for (const [payload, code, status, commands] of [
        [{ cwd: outside }, 'not-a-repo', 409, ['rev-parse --show-toplevel']],
        [{ cwd: root, repoRoot: outside }, 'git-failed', 409, [changesStatusCommand]],
        [{ cwd: root, repoRoot: join(outside, 'missing') }, 'git-missing', 500, []],
      ]) {
        gitLog.length = 0
        const result = await call('changes', payload)
        assert.equal(result.status, status, JSON.stringify(result.body)); assert.equal(result.body.error.code, code)
        assert.deepEqual(gitLog.map((entry) => entry.argv), commands)
        assert.equal(result.body.data, undefined)
      }
    } finally { rmSync(outside, { recursive: true, force: true }) }
  })
})

test('changes uses the common trust fence and real POST method guard before git', async () => {
  await withChangesFixture(async (root) => {
    for (const headers of [{ host: '127.0.0.1:3080' }, { host: 'localhost:3080' }, { host: 'example.invalid', 'sec-fetch-site': 'same-origin' }, { host: 'example.invalid', 'sec-fetch-site': 'same-site' }]) {
      const result = await call('changes', { cwd: root, repoRoot: root }, headers)
      assert.equal(result.status, 200)
    }
    for (const [headers, verb, status, code] of [
      [{ host: 'evil.invalid', 'sec-fetch-site': 'cross-site' }, 'POST', 403, 'forbidden'],
      [{ host: 'evil.invalid', 'sec-fetch-site': 'cross-site' }, 'GET', 403, 'forbidden'],
      [{ host: '127.0.0.1:3080' }, 'GET', 405, 'method-error'],
    ]) {
      gitLog.length = 0
      const result = await call('changes', { cwd: root, repoRoot: root }, headers, verb)
      assert.equal(result.status, status); assert.equal(result.body.error.code, code)
      assert.deepEqual(gitLog, [])
    }
  })
})

test('changes preserves the executor timeout response instead of returning empty groups', async (t) => {
  await withChangesFixture(async (root) => {
    // Node runs the fixture's `status` script with the git flags as script args.
    // Advance only JS timers; exercise the real spawn/timeout/HTTP error path.
    writeFileSync(join(root, 'status'), 'setInterval(() => {}, 1000)\n')
    const previous = process.env.DSH_IDE_GIT_BIN
    process.env.DSH_IDE_GIT_BIN = process.execPath
    t.mock.timers.enable({ apis: ['setTimeout'] })
    try {
      gitLog.length = 0
      const pending = call('changes', { cwd: root, repoRoot: root })
      await new Promise(setImmediate)
      t.mock.timers.tick(30000)
      const result = await pending
      assert.equal(result.status, 504)
      assert.equal(result.body.error.code, 'git-timeout')
      assert.equal(result.body.data, undefined)
      assert.deepEqual(gitLog.map((entry) => [entry.argv, entry.code]), [[changesStatusCommand, 'timeout']])
    } finally {
      t.mock.timers.reset()
      if (previous === undefined) delete process.env.DSH_IDE_GIT_BIN
      else process.env.DSH_IDE_GIT_BIN = previous
    }
  })
})

test('gitLogs records runs and clone validates its inputs (v0.15 more-menu)', async () => {
  /* Earlier tests clear the ring and leave their own exit codes behind, so
     produce one completed run first: this test must not depend on which test
     ran before it (a mocked timeout would otherwise leave `code: 'timeout'`). */
  await call('branches', { cwd: repo })
  const logs = await call('gitLogs', {})
  assert.equal(logs.status, 200)
  assert.ok(Array.isArray(logs.body.data.entries))
  assert.ok(logs.body.data.entries.length > 0)
  const last = logs.body.data.entries[logs.body.data.entries.length - 1]
  assert.equal(typeof last.argv, 'string')
  assert.equal(typeof last.code, 'number')
  assert.equal(typeof last.at, 'string')

  // A local path is a valid clone source — fast, offline, and proves the happy path.
  const target = join(tmpdir(), 'dig-clone-' + String(process.pid))
  const cloned = await call('clone', { url: repo, dir: target })
  assert.equal(cloned.status, 200)
  assert.equal(cloned.body.ok, true)
  assert.ok(existsSync(join(target, '.git')))
  rmSync(target, { recursive: true, force: true })

  const badUrl = await call('clone', { url: '', dir: join(tmpdir(), 'x') })
  assert.notEqual(badUrl.status, 200)
  const badDir = await call('clone', { url: repo, dir: 'relative/path' })
  assert.notEqual(badDir.status, 200)
  const flagUrl = await call('clone', { url: '--upload-pack=evil', dir: join(tmpdir(), 'x') })
  assert.notEqual(flagUrl.status, 200)
})

test('branches reports locals, remotes, tags and HEAD', async () => {
  const { body } = await call('branches', { cwd: repo })
  const names = body.data.local.map((entry) => entry.name)
  assert.ok(names.includes('main'))
  assert.ok(names.includes('feature'))
  const head = body.data.local.filter((entry) => entry.head === true)
  assert.equal(head.length, 1)
  assert.equal(head[0].name, 'main')
  assert.deepEqual(body.data.tags.map((tag) => tag.name), ['v1'])
  assert.ok(Array.isArray(body.data.remotes))
})

test('first publish resolves the remote and branch, including branch-only batch pushes', async () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-ide-git-publish-'))
  const local = join(root, 'local')
  const at = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  const push = (options) => call('push', { cwd: local, confirm: true, ...options })
  try {
    at(root, 'init', '-q', '-b', 'main', local)
    at(local, 'config', 'push.autoSetupRemote', 'false')
    at(local, '-c', 'user.name=Check', '-c', 'user.email=check@example.com', 'commit', '-qm', 'base', '--allow-empty')
    assert.match((await push({ setUpstream: true })).body.error.message, /no remote/)
    for (const name of ['backup', 'origin']) {
      const bare = join(root, name + '.git')
      at(root, 'init', '-q', '--bare', bare)
      at(local, 'remote', 'add', name, bare)
    }
    gitLog.length = 0
    assert.equal((await push({ setUpstream: true })).status, 200)
    assert.ok(gitLog.some(({ argv }) => argv === 'push --set-upstream origin main'))
    assert.equal(at(local, 'rev-parse', '--abbrev-ref', '@{u}'), 'origin/main')
    assert.equal(at(join(root, 'origin.git'), 'rev-parse', 'refs/heads/main'), at(local, 'rev-parse', 'HEAD'))
    at(local, 'branch', 'topic')
    assert.equal((await push({ branch: 'topic', setUpstream: true })).status, 200)
    assert.equal((await push({ branch: 'topic' })).status, 200)
    assert.equal(at(local, 'rev-parse', '--abbrev-ref', 'topic@{u}'), 'origin/topic')
    assert.equal((await push({ remote: 'backup', branch: 'main', setUpstream: true })).status, 200)
    assert.equal(at(local, 'rev-parse', '--abbrev-ref', '@{u}'), 'backup/main')
    at(local, 'remote', 'remove', 'origin')
    assert.equal((await push({ branch: 'topic', setUpstream: true })).status, 200)
    assert.equal(at(local, 'rev-parse', '--abbrev-ref', 'topic@{u}'), 'backup/topic')
    at(local, 'checkout', '-qb', 'publish')
    const commitAndPush = (message) => call('commit', { cwd: local, message, paths: ['file'], push: true, confirm: true })
    writeFileSync(join(local, 'file'), 'publish')
    at(local, 'config', 'user.name', 'Check')
    at(local, 'config', 'user.email', 'check@example.com')
    assert.equal((await commitAndPush('publish')).body.data.pushed, true)
    assert.equal(at(local, 'rev-parse', '--abbrev-ref', '@{u}'), 'backup/publish')
    at(local, 'remote', 'remove', 'backup')
    writeFileSync(join(local, 'file'), 'local only')
    const partial = await commitAndPush('local only')
    assert.equal(partial.body.data.pushed, false)
    assert.match(partial.body.data.pushError, /no remote/)
    assert.equal(at(local, 'log', '-1', '--format=%s'), 'local only')
    at(local, 'checkout', '-q', '--detach')
    assert.match((await push({ setUpstream: true })).body.error.message, /detached HEAD/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('branches reports upstream ahead/behind from %(upstream:track) without rev-list', async () => {
  const at = (cwd, ...args) => execFileSync('git', [
    '-c', 'core.autocrlf=false',
    '-c', 'user.name=Check',
    '-c', 'user.email=check@example.com',
    ...args,
  ], { cwd, encoding: 'utf8' })
  const root = mkdtempSync(join(tmpdir(), 'dsh-ide-git-track-'))
  const origin = join(root, 'origin.git')
  const local = join(root, 'local')
  const peer = join(root, 'peer')
  const rowOf = (body, name) => body.data.local.find((row) => row.name === name)
  const topicOf = (body) => rowOf(body, 'topic')
  try {
    at(root, 'init', '-q', '--bare', '-b', 'main', origin)
    at(root, 'clone', '-q', origin, local)
    writeFileSync(join(local, 'base.txt'), 'base\n')
    at(local, 'add', '-A')
    at(local, 'commit', '-q', '-m', 'base')
    at(local, 'push', '-q', '-u', 'origin', 'main')
    at(local, 'checkout', '-q', '-b', 'topic')
    writeFileSync(join(local, 'topic.txt'), 'topic\n')
    at(local, 'add', '-A')
    at(local, 'commit', '-q', '-m', 'topic change')
    at(local, 'push', '-q', '-u', 'origin', 'topic')
    at(local, 'tag', 'v1')
    at(local, 'push', '-q', 'origin', 'v1')

    const clean = await call('branches', { cwd: local })
    assert.equal(topicOf(clean.body).ahead, 0)
    assert.equal(topicOf(clean.body).behind, 0)
    assert.equal(topicOf(clean.body).upstream, 'origin/topic')
    assert.equal(rowOf(clean.body, 'main').ahead, 0)
    assert.equal(rowOf(clean.body, 'main').behind, 0)

    writeFileSync(join(local, 'local.txt'), 'local\n')
    at(local, 'add', '-A')
    at(local, 'commit', '-q', '-m', 'local change')
    const ahead = await call('branches', { cwd: local })
    assert.equal(topicOf(ahead.body).ahead, 1)
    assert.equal(topicOf(ahead.body).behind, 0)

    at(local, 'push', '-q', 'origin', 'topic')
    at(root, 'clone', '-q', origin, peer)
    at(peer, 'checkout', '-q', 'topic')
    writeFileSync(join(peer, 'peer.txt'), 'peer\n')
    at(peer, 'add', '-A')
    at(peer, 'commit', '-q', '-m', 'peer change')
    at(peer, 'push', '-q', 'origin', 'topic')
    at(local, 'fetch', '-q')
    const behind = await call('branches', { cwd: local })
    assert.equal(topicOf(behind.body).ahead, 0)
    assert.equal(topicOf(behind.body).behind, 1)

    writeFileSync(join(local, 'local2.txt'), 'local2\n')
    at(local, 'add', '-A')
    at(local, 'commit', '-q', '-m', 'local change 2')
    writeFileSync(join(local, 'local3.txt'), 'local3\n')
    at(local, 'add', '-A')
    at(local, 'commit', '-q', '-m', 'local change 3')

    gitLog.length = 0
    const diverged = await call('branches', { cwd: local })
    assert.equal(topicOf(diverged.body).ahead, 2)
    assert.equal(topicOf(diverged.body).behind, 1)
    assert.ok(gitLog.every((entry) => !entry.argv.startsWith('rev-list')))
    assert.equal(gitLog.filter((entry) => entry.argv.startsWith('for-each-ref')).length, 1)

    // A deleted upstream reads 0/0 under [gone] but keeps its name.
    at(local, 'push', '-q', 'origin', '--delete', 'topic')
    at(local, 'fetch', '-q', '--prune')
    const gone = await call('branches', { cwd: local })
    assert.equal(topicOf(gone.body).ahead, 0)
    assert.equal(topicOf(gone.body).behind, 0)
    assert.equal(topicOf(gone.body).upstream, 'origin/topic')

    // Tag rows carry no ahead/behind fields.
    for (const row of gone.body.data.tags) {
      assert.equal(row.ahead, undefined)
      assert.equal(row.behind, undefined)
    }
  } finally {
    for (const dir of [origin, local, peer]) {
      if (existsSync(dir)) rmSync(dir, { recursive: true, force: true })
    }
    if (existsSync(root)) rmSync(root, { recursive: true, force: true })
  }
})

test('log parses hash, parents and paginates', async () => {
  const first = await call('log', { cwd: repo, limit: 1 })
  assert.equal(first.body.data.commits.length, 1)
  assert.equal(first.body.data.hasMore, true)
  const head = first.body.data.commits[0]
  assert.equal(head.parents.length, 1)
  assert.match(head.hash, /^[0-9a-f]{40}$/)
  assert.ok(head.refs.some((ref) => ref.includes('HEAD')))
  const rest = await call('log', { cwd: repo, limit: 10, rev: 'v1' })
  assert.equal(rest.body.data.commits[0].subject, 'second')
  assert.equal(rest.body.data.hasMore, false)
})

test('log widens to every branch + remote when asked (issue #25)', async () => {
  const head = await call('log', { cwd: repo, limit: 20 })
  assert.ok(
    head.body.data.commits.some((commit) => commit.subject === 'third on feature') === false,
    'the default HEAD view must not smuggle in the unrelated branch',
  )
  const all = await call('log', { cwd: repo, limit: 20, allBranches: true })
  assert.equal(all.status, 200)
  assert.ok(
    all.body.data.commits.some((commit) => commit.subject === 'third on feature'),
    'allBranches must surface commits that are not in HEAD history',
  )
})

test('merge modes keep --no-ff / --no-commit and can be aborted (issue #25)', async () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-ide-git-merge-'))
  const at = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' })
  try {
    at(root, 'init', '-q', '-b', 'main')
    at(root, 'config', 'user.name', 'Check')
    at(root, 'config', 'user.email', 'check@example.com')
    writeFileSync(join(root, 'base.txt'), 'base\n')
    at(root, 'add', '-A')
    at(root, 'commit', '-q', '-m', 'base')
    at(root, 'checkout', '-q', '-b', 'topic')
    writeFileSync(join(root, 'topic.txt'), 'topic\n')
    at(root, 'add', '-A')
    at(root, 'commit', '-q', '-m', 'topic change')
    at(root, 'checkout', '-q', 'main')
    writeFileSync(join(root, 'main.txt'), 'main\n')
    at(root, 'add', '-A')
    at(root, 'commit', '-q', '-m', 'main change')
    const before = at(root, 'rev-parse', 'HEAD').trim()

    // --no-ff --no-commit: the merge is prepared, HEAD does not move, and the
    // operation marker lets the panel offer Abort merge.
    const stopped = await call('merge', { cwd: root, branch: 'topic', noFf: true, noCommit: true })
    assert.equal(stopped.status, 200)
    assert.equal(stopped.body.data.conflicted, false)
    assert.equal(at(root, 'rev-parse', 'HEAD').trim(), before, '--no-commit must not move HEAD')
    assert.equal((await call('summary', { cwd: root })).body.data.operation, 'merge')
    assert.ok((await call('summary', { cwd: root })).body.data.changes.staged.some((file) => file.path === 'topic.txt'))

    const aborted = await call('mergeAbort', { cwd: root })
    assert.equal(aborted.status, 200)
    assert.equal((await call('summary', { cwd: root })).body.data.operation, null)
    assert.equal(at(root, 'rev-parse', 'HEAD').trim(), before)
    assert.equal((await call('mergeAbort', { cwd: root })).status, 409, 'nothing to abort must be named, not ignored')

    // --squash stages the changes without a commit and without MERGE_HEAD.
    const squashed = await call('merge', { cwd: root, branch: 'topic', squash: true })
    assert.equal(squashed.status, 200)
    assert.equal((await call('summary', { cwd: root })).body.data.operation, null)
    assert.ok((await call('summary', { cwd: root })).body.data.changes.staged.some((file) => file.path === 'topic.txt'))
    at(root, 'reset', '--hard', '-q', before)

    // --no-ff always leaves a two-parent merge commit, even when a fast-forward
    // would have been possible for the files involved.
    const merged = await call('merge', { cwd: root, branch: 'topic', noFf: true })
    assert.equal(merged.status, 200)
    assert.notEqual(at(root, 'rev-parse', 'HEAD').trim(), before)
    const parents = at(root, 'rev-list', '--parents', '-n', '1', 'HEAD').trim().split(/\s+/)
    assert.equal(parents.length, 3, 'a --no-ff merge commit has two parents')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('commitDetail returns body and per-file numstat', async () => {
  // v1 is tagged on the second commit — a stable anchor that earlier tests
  // (which add commits) cannot move.
  const hash = git('rev-parse', 'v1').trim()
  const { body } = await call('commitDetail', { cwd: repo, hash })
  assert.equal(body.data.subject, 'second')
  assert.equal(body.data.body.trim(), 'body line')
  const paths = body.data.files.map((file) => file.path)
  assert.ok(paths.includes('sub/b.txt'))
})

test('commitFile returns byte-exact blobs for binary previews and fences unsafe paths', async () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-ide-git-file-'))
  const at = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' })
  try {
    at(root, 'init', '-q', '-b', 'main')
    at(root, 'config', 'user.name', 'Check')
    at(root, 'config', 'user.email', 'check@example.com')
    const image = Buffer.from([0, 1, 2, 127, 128, 254, 255, 10])
    writeFileSync(join(root, 'pixel.bin'), image)
    writeFileSync(join(root, 'note.txt'), 'hello\n')
    writeFileSync(join(root, 'big.bin'), Buffer.alloc(4 * 1024 * 1024 + 1, 7))
    at(root, 'add', '-A')
    at(root, 'commit', '-q', '-m', 'assets')
    const hash = at(root, 'rev-parse', 'HEAD').trim()

    const binary = await call('commitFile', { cwd: root, hash, path: 'pixel.bin' })
    assert.equal(binary.status, 200)
    assert.equal(binary.body.data.path, 'pixel.bin')
    assert.equal(binary.body.data.size, image.length)
    assert.equal(binary.body.data.truncated, false)
    assert.deepEqual(Buffer.from(binary.body.data.base64, 'base64'), image)

    const text = await call('commitFile', { cwd: root, hash, path: 'note.txt' })
    assert.equal(Buffer.from(text.body.data.base64, 'base64').toString('utf8'), 'hello\n')

    const tooLarge = await call('commitFile', { cwd: root, hash, path: 'big.bin' })
    assert.equal(tooLarge.status, 200)
    assert.equal(tooLarge.body.data.truncated, true)
    assert.equal(Object.hasOwn(tooLarge.body.data, 'base64'), false, 'oversized blobs are never sent')

    const missing = await call('commitFile', { cwd: root, hash, path: 'absent.png' })
    assert.equal(missing.status, 200)
    assert.equal(missing.body.data.missing, true)

    for (const path of ['../outside.png', '/etc/passwd', 'a/../../escape.png', 'work\\..\\outside.png']) {
      const escaped = await call('commitFile', { cwd: root, hash, path })
      assert.equal(escaped.body.ok, false, 'commitFile rejects ' + path)
      assert.equal(escaped.body.error.code, 'bad-request')
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('diff returns a unified patch and rejects escaping paths', async () => {
  const ok = await call('diff', { cwd: repo, path: 'a.txt' })
  assert.match(ok.body.data.patch, /\+three/)
  const escaped = await call('diff', { cwd: repo, path: '../../etc/passwd' })
  assert.equal(escaped.body.ok, false)
  assert.equal(escaped.body.error.code, 'bad-request')
})

test('diff renders untracked files as a new-file patch and fences --no-index escapes', async () => {
  // The pre-fix behavior stays byte-identical for callers that do not opt in.
  const legacy = await call('diff', { cwd: repo, path: 'untracked.txt' })
  assert.equal(legacy.body.ok, true)
  assert.equal(legacy.body.data.patch, '')
  // untracked: true rides a --no-index /dev/null patch so the preview is not blank.
  const ok = await call('diff', { cwd: repo, path: 'untracked.txt', untracked: true })
  assert.equal(ok.body.ok, true)
  assert.match(ok.body.data.patch, /new file mode/)
  assert.match(ok.body.data.patch, /^\+new$/m)
  // the header lines are rewritten repository-relative, not the absolute path
  assert.match(ok.body.data.patch, /^\+\+\+ b\/untracked\.txt$/m)
  assert.equal(ok.body.data.patch.includes(repo), false)
  // --no-index reads the file for real, so an absolute path must not escape.
  const absEscape = await call('diff', { cwd: repo, path: '/etc/hosts', untracked: true })
  assert.equal(absEscape.body.ok, false)
  assert.equal(absEscape.body.error.code, 'bad-request')
  const relEscape = await call('diff', { cwd: repo, path: '../../../etc/passwd', untracked: true })
  assert.equal(relEscape.body.ok, false)
})

test('a non-ASCII file keeps its literal path in the patch header (issue #31)', async () => {
  const name = '原型.txt'
  const absolute = join(repo, name)
  writeFileSync(absolute, '原型\n')
  try {
    const { body } = await call('diff', { cwd: repo, path: name, untracked: true })
    assert.equal(body.ok, true)
    // The HOST must neutralise core.quotePath for every git call: a quoted
    // header ("b/5-\345\216\237.txt") breaks every downstream consumer that
    // treats the header as a path.
    assert.match(body.data.patch, /^\+\+\+ b\/原型\.txt$/m)
    assert.doesNotMatch(body.data.patch, /\\[0-7]{3}/, 'the header must not be C-escaped')
  } finally {
    rmSync(absolute, { force: true })
  }
})

test('diff renders a merge commit against its first parent (issue #32)', async () => {
  const mergeRepo = mkdtempSync(join(tmpdir(), 'dsh-ide-git-merge-'))
  const run = (...args) => execFileSync('git', args, { cwd: mergeRepo, encoding: 'utf8' })
  try {
    run('init', '-q', '-b', 'main')
    run('config', 'user.name', 'Check')
    run('config', 'user.email', 'check@example.com')
    writeFileSync(join(mergeRepo, 'base.txt'), 'base\n')
    run('add', '-A')
    run('commit', '-q', '-m', 'base')
    run('checkout', '-q', '-b', 'side')
    writeFileSync(join(mergeRepo, 'side.txt'), 'from side\n')
    run('add', '-A')
    run('commit', '-q', '-m', 'side work')
    run('checkout', '-q', 'main')
    writeFileSync(join(mergeRepo, 'main.txt'), 'from main\n')
    run('add', '-A')
    run('commit', '-q', '-m', 'main work')
    run('merge', '-q', '--no-ff', '-m', 'merge side', 'side')
    const hash = run('rev-parse', 'HEAD').trim()
    const { body } = await call('diff', { cwd: mergeRepo, hash })
    assert.equal(body.ok, true)
    // Git prints no patch for a merge without -m; the first-parent diff is
    // the change the merge introduced relative to the checked-out line.
    assert.ok(body.data.patch.includes('side.txt'))
    assert.ok(body.data.patch.includes('+from side'))
  } finally {
    rmSync(mergeRepo, { recursive: true, force: true })
  }
})

test('stage, unstage and commit move files through the index', async () => {
  const staged = await call('stage', { cwd: repo, paths: ['a.txt'] })
  assert.equal(staged.body.ok, true)
  const after = await call('summary', { cwd: repo })
  assert.deepEqual(after.body.data.changes.staged.map((file) => file.path).sort(), ['a.txt', 'staged.txt'])
  const unstaged = await call('unstage', { cwd: repo, paths: ['a.txt'] })
  assert.equal(unstaged.body.ok, true)
  const committed = await call('commit', { cwd: repo, message: 'check commit' })
  assert.equal(committed.body.ok, true)
  assert.match(committed.body.data.output, /check commit/)
})

test('branch and tag lifecycle works and compare reports the delta', async () => {
  const created = await call('checkout', { cwd: repo, branch: 'tmp-check', create: true })
  assert.equal(created.body.data.created, true)
  const back = await call('checkout', { cwd: repo, branch: 'main' })
  assert.equal(back.body.data.branch, 'main')
  const renamed = await call('branchRename', { cwd: repo, from: 'tmp-check', to: 'tmp-renamed' })
  assert.equal(renamed.body.data.to, 'tmp-renamed')
  const deleted = await call('branchDelete', { cwd: repo, name: 'tmp-renamed' })
  assert.equal(deleted.body.data.force, false)
  const hash = git('rev-parse', 'HEAD~1').trim()
  await call('tagCreate', { cwd: repo, name: 'v2', hash })
  assert.ok((await call('branches', { cwd: repo })).body.data.tags.some((tag) => tag.name === 'v2'))
  await call('tagDelete', { cwd: repo, name: 'v2' })
  const compared = await call('compare', { cwd: repo, base: 'main', head: 'feature' })
  assert.deepEqual(compared.body.data.files.map((file) => file.path), ['c.txt'])
  assert.equal(compared.body.data.commits.length, 1)
})

test('branchDelete asks for a second confirmation on unmerged branches', async () => {
  git('checkout', '-q', '-b', 'unmerged-api')
  writeFileSync(join(repo, 'unmerged.txt'), 'kept only on this branch\n')
  git('add', 'unmerged.txt')
  git('commit', '-q', '-m', 'unmerged work')
  git('checkout', '-q', 'main')
  const refused = await call('branchDelete', { cwd: repo, name: 'unmerged-api' })
  assert.equal(refused.status, 409)
  assert.equal(refused.body.error.code, 'branch-unmerged')
  assert.notEqual(git('branch', '--list', 'unmerged-api').trim(), '', 'the refused delete leaves the branch alone')
  const forced = await call('branchDelete', { cwd: repo, name: 'unmerged-api', force: true, confirm: true })
  assert.equal(forced.status, 200)
  assert.equal(forced.body.data.force, true)
  assert.equal(git('branch', '--list', 'unmerged-api').trim(), '')
})

test('a batch with one unmerged branch refuses before deleting any of them', async () => {
  git('branch', 'merged-api', 'HEAD')
  git('checkout', '-q', '-b', 'batch-unmerged-api')
  writeFileSync(join(repo, 'batch-unmerged.txt'), 'only here\n')
  git('add', 'batch-unmerged.txt')
  git('commit', '-q', '-m', 'batch unmerged work')
  git('checkout', '-q', 'main')
  const refused = await call('branchDelete', { cwd: repo, names: ['merged-api', 'batch-unmerged-api'] })
  assert.equal(refused.status, 409)
  assert.equal(refused.body.error.code, 'branch-unmerged')
  assert.notEqual(git('branch', '--list', 'merged-api').trim(), '', 'the merged entry is not deleted before the refusal')
  assert.notEqual(git('branch', '--list', 'batch-unmerged-api').trim(), '', 'the unmerged entry survives the refusal')
  const forced = await call('branchDelete', { cwd: repo, names: ['merged-api', 'batch-unmerged-api'], force: true, confirm: true })
  assert.equal(forced.status, 200)
  assert.equal(git('branch', '--list', 'merged-api').trim(), '')
  assert.equal(git('branch', '--list', 'batch-unmerged-api').trim(), '')
})

test('stash push / list / apply / drop round-trips', async () => {
  writeFileSync(join(repo, 'a.txt'), 'one\ntwo\nthree\nfour\n')
  const pushed = await call('stashPush', { cwd: repo, message: 'api-check' })
  assert.equal(pushed.body.ok, true)
  const listed = await call('stashList', { cwd: repo })
  assert.equal(listed.body.data.stashes.length, 1)
  assert.match(listed.body.data.stashes[0].subject, /api-check/)
  const applied = await call('stashApply', { cwd: repo, ref: 'stash@{0}' })
  assert.equal(applied.body.ok, true)
  const dropped = await call('stashDrop', { cwd: repo, ref: 'stash@{0}', confirm: true })
  assert.equal(dropped.body.ok, true)
  assert.equal((await call('stashList', { cwd: repo })).body.data.stashes.length, 0)
})

test('destructive methods refuse without confirm', async () => {
  assert.equal((await call('push', { cwd: repo })).body.error.message, 'push requires confirm: true')
  assert.equal((await call('reset', { cwd: repo, hash: 'HEAD', mode: 'hard' })).body.error.message, 'hard reset requires confirm: true')
  assert.equal((await call('branchDelete', { cwd: repo, name: 'feature', force: true })).body.error.message, 'force delete requires confirm: true')
  assert.equal((await call('stashDrop', { cwd: repo, ref: 'stash@{0}' })).body.error.message, 'dropping a stash requires confirm: true')
})

test('argument validation blocks ref injection', async () => {
  const injected = await call('checkout', { cwd: repo, branch: '--force' })
  assert.equal(injected.body.error.code, 'bad-request')
  const relative = await call('summary', { cwd: 'relative/path' })
  assert.equal(relative.body.error.message, 'cwd must be an absolute path')
  const unknown = await call('nope', { cwd: repo })
  assert.equal(unknown.status, 404)
  assert.equal(unknown.body.error.code, 'not-found')
})

test('trust fence refuses cross-site requests and accepts same-origin remote hosts (issue #20: plain-HTTP LAN sends no Sec-Fetch-*)', async () => {
  const hostile = await call('summary', { cwd: repo }, { host: 'evil.example.com', 'sec-fetch-site': 'cross-site' })
  assert.equal(hostile.status, 403)
  assert.equal(hostile.body.error.code, 'forbidden')
  const remote = await call('summary', { cwd: repo }, { host: 'remote.example.com', 'sec-fetch-site': 'same-origin' })
  assert.equal(remote.body.ok, true)
  const noHost = await call('summary', { cwd: repo }, { host: '' })
  assert.equal(noHost.status, 403)
  // A page served over plain HTTP from a LAN address is not a secure context,
  // so Chrome/Edge send NO Sec-Fetch-* header on its own same-origin calls
  // (issue #20: the git panel answered 403 there). Origin and Referer are
  // forbidden headers a page cannot forge; comparing either against Host
  // restores the fence.
  const lanHost = '192.168.100.100:3080'
  const sameOrigin = await call('summary', { cwd: repo }, { host: lanHost, origin: 'http://' + lanHost })
  assert.equal(sameOrigin.body.ok, true, 'a same-origin Origin admits the LAN page')
  const sameReferer = await call('summary', { cwd: repo }, { host: lanHost, referer: 'http://' + lanHost + '/session/x' })
  assert.equal(sameReferer.body.ok, true, 'a same-origin Referer admits the LAN page')
  // Scheme-default ports normalize on both sides.
  const httpDefault = await call('summary', { cwd: repo }, { host: 'git.example.com', origin: 'http://git.example.com' })
  assert.equal(httpDefault.body.ok, true, 'an implicit Host port matches the http default')
  const httpsDefault = await call('summary', { cwd: repo }, { host: 'git.example.com', origin: 'https://git.example.com' })
  assert.equal(httpsDefault.body.ok, true, 'an implicit Host port also matches the https default')
  const crossOrigin = await call('summary', { cwd: repo }, { host: lanHost, origin: 'http://198.51.100.7:3080' })
  assert.equal(crossOrigin.status, 403, 'a foreign origin never passes')
  const crossReferer = await call('summary', { cwd: repo }, { host: lanHost, referer: 'https://evil.example.net/session' })
  assert.equal(crossReferer.status, 403, 'a foreign referer never passes')
  const nullOrigin = await call('summary', { cwd: repo }, { host: lanHost, origin: 'null' })
  assert.equal(nullOrigin.status, 403, 'the opaque null origin is not same-origin')
  const portMismatch = await call('summary', { cwd: repo }, { host: 'git.example.com:3080', origin: 'http://git.example.com:3081' })
  assert.equal(portMismatch.status, 403, 'a different port is a different origin')
  const bare = await call('summary', { cwd: repo }, { host: lanHost })
  assert.equal(bare.status, 403, 'no same-origin signal at all stays refused')
})

test('branch delete is reversible through the undo stack', async () => {
  git('branch', 'doomed', 'HEAD')
  const head = git('rev-parse', 'doomed').trim()
  const removed = await call('branchDelete', { cwd: repo, name: 'doomed' })
  assert.equal(removed.status, 200)
  assert.equal(removed.body.data.hash, head)
  assert.ok(removed.body.data.undo !== undefined, 'a delete must hand back an undo handle')
  assert.equal(git('branch', '--list', 'doomed').trim(), '')
  const listed = await call('undoList', { cwd: repo })
  assert.ok(listed.body.data.items.some((entry) => entry.id === removed.body.data.undo.id))
  const undone = await call('undoApply', { cwd: repo, id: removed.body.data.undo.id })
  assert.equal(undone.status, 200)
  assert.equal(undone.body.data.kind, 'branch-delete')
  assert.equal(git('rev-parse', 'doomed').trim(), head)
  // One-shot: the same handle cannot be replayed.
  const again = await call('undoApply', { cwd: repo, id: removed.body.data.undo.id })
  assert.equal(again.status, 409)
  assert.equal(again.body.error.code, 'undo-gone')
  git('branch', '-q', '-D', 'doomed')
})

test('undo refuses when the branch name is taken again', async () => {
  git('branch', 'redo', 'HEAD')
  const removed = await call('branchDelete', { cwd: repo, name: 'redo' })
  git('branch', 'redo', 'HEAD')
  const conflict = await call('undoApply', { cwd: repo, id: removed.body.data.undo.id })
  assert.equal(conflict.status, 409)
  assert.equal(conflict.body.error.code, 'undo-conflict')
  git('branch', '-q', '-D', 'redo')
})

test('multi-select batch: branch/tag delete accept arrays and stay reversible', async () => {
  git('branch', 'batch-a', 'HEAD')
  git('branch', 'batch-b', 'HEAD')
  const removed = await call('branchDelete', { cwd: repo, names: ['batch-a', 'batch-b'] })
  assert.equal(removed.status, 200)
  assert.deepEqual(removed.body.data.names, ['batch-a', 'batch-b'])
  assert.equal(git('branch', '--list', 'batch-a').trim(), '')
  assert.equal(git('branch', '--list', 'batch-b').trim(), '')
  // ONE handle restores BOTH branches.
  const undone = await call('undoApply', { cwd: repo, id: removed.body.data.undo.id })
  assert.equal(undone.status, 200)
  const base = git('rev-parse', 'HEAD').trim()
  assert.equal(git('rev-parse', 'batch-a').trim(), base)
  assert.equal(git('rev-parse', 'batch-b').trim(), base)
  git('branch', '-q', '-D', 'batch-a', 'batch-b')
  // The checked-out branch is refused even inside a batch.
  const current = git('rev-parse', '--abbrev-ref', 'HEAD').trim()
  const refused = await call('branchDelete', { cwd: repo, names: ['batch-a', current] })
  assert.equal(refused.status, 409)
  assert.equal(refused.body.error.code, 'protected-branch')
  // Ref names inside a batch go through the same guard.
  const injected = await call('branchDelete', { cwd: repo, names: ['--force'] })
  assert.equal(injected.body.error.code, 'bad-request')

  git('tag', 'batch-t1', 'HEAD')
  git('tag', 'batch-t2', 'HEAD')
  const tags = await call('tagDelete', { cwd: repo, names: ['batch-t1', 'batch-t2'] })
  assert.equal(tags.status, 200)
  assert.deepEqual(tags.body.data.names, ['batch-t1', 'batch-t2'])
  assert.equal(git('tag', '--list', 'batch-t1').trim(), '')
  assert.equal(git('tag', '--list', 'batch-t2').trim(), '')
})

test('multi-select batch: cherry-pick expands hashes to one git call', async () => {
  // A well-formed but unknown hash proves the array reaches git (git-failed),
  // while a ref-injection attempt is stopped by the per-item guard (bad-request).
  const missing = await call('cherryPick', { cwd: repo, hashes: ['deadbeefdeadbeefdeadbeefdeadbeefdeadbeef'] })
  assert.equal(missing.status, 409)
  assert.equal(missing.body.error.code, 'git-failed')
  const injected = await call('cherryPick', { cwd: repo, hashes: ['HEAD; rm -rf /'] })
  assert.equal(injected.body.error.code, 'bad-request')
})

test('fetch accepts a refspec and fast-forwards a NON-checked-out branch (v0.18.5)', async () => {
  // A bare throwaway origin makes "pull a branch that is not HEAD" testable:
  // git pull would merge into HEAD, so the rail's batch pull uses
  // `fetch origin dev:dev` to fast-forward the local branch in place.
  const originRoot = mkdtempSync(join(tmpdir(), 'dsh-ide-git-origin-'))
  const originPath = join(originRoot, 'origin.git')
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', originPath])
  execFileSync('git', ['remote', 'add', 'origin', originPath], { cwd: repo })
  git('push', '-q', 'origin', 'main')
  git('branch', 'pullme', 'HEAD')
  git('push', '-q', 'origin', 'pullme')
  const stale = git('rev-parse', 'pullme').trim()
  // Advance origin/pullme past the local branch; HEAD stays on main.
  git('commit', '-q', '--allow-empty', '-m', 'ahead on origin')
  git('push', '-q', 'origin', 'main:pullme')
  assert.notEqual(git('rev-parse', 'origin/pullme').trim(), stale)
  const fetched = await call('fetch', { cwd: repo, remote: 'origin', branch: 'pullme:pullme' })
  assert.equal(fetched.status, 200)
  assert.equal(git('rev-parse', 'pullme').trim(), git('rev-parse', 'origin/pullme').trim())
  // A NON-fast-forward target is refused by git (surfaces as git-failed) —
  // that refusal is the safety property the rail's batch pull relies on.
  const tree = git('rev-parse', 'HEAD^{tree}').trim()
  const diverged = execFileSync('git', ['commit-tree', tree, '-m', 'diverged'], { cwd: repo, encoding: 'utf8' }).trim()
  execFileSync('git', ['update-ref', 'refs/heads/pullme', diverged], { cwd: repo })
  const rejected = await call('fetch', { cwd: repo, remote: 'origin', branch: 'pullme:pullme' })
  assert.equal(rejected.status, 409)
  assert.equal(rejected.body.error.code, 'git-failed')
  // Injection through the refspec hits the same guard as every other ref.
  const injected = await call('fetch', { cwd: repo, remote: 'origin', branch: 'main; rm -rf /' })
  assert.equal(injected.body.error.code, 'bad-request')
  execFileSync('git', ['branch', '-q', '-D', 'pullme'], { cwd: repo })
  execFileSync('git', ['remote', 'remove', 'origin'], { cwd: repo })
  rmSync(originRoot, { recursive: true, force: true })
})

test('pull defaults to merge and names the push/pull failures users hit (v0.24.0)', async () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-ide-git-sync-'))
  const origin = join(root, 'origin.git')
  const local = join(root, 'local')
  const peer = join(root, 'peer')
  const at = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' })
  try {
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
    const seed = join(root, 'seed')
    execFileSync('git', ['init', '-q', '-b', 'main', seed])
    at(seed, 'config', 'user.name', 'Check')
    at(seed, 'config', 'user.email', 'check@example.com')
    writeFileSync(join(seed, 'base.txt'), 'base\n')
    at(seed, 'add', '-A')
    at(seed, 'commit', '-q', '-m', 'base')
    at(seed, 'remote', 'add', 'origin', origin)
    at(seed, 'push', '-q', '-u', 'origin', 'main')
    execFileSync('git', ['clone', '-q', origin, local])
    execFileSync('git', ['clone', '-q', origin, peer])
    for (const dir of [local, peer]) {
      at(dir, 'config', 'user.name', 'Check')
      at(dir, 'config', 'user.email', 'check@example.com')
    }

    // A clean divergence (different files) is exactly the case the old
    // --ff-only default answered with "Not possible to fast-forward".
    writeFileSync(join(peer, 'peer.txt'), 'peer\n')
    at(peer, 'add', '-A')
    at(peer, 'commit', '-q', '-m', 'peer change')
    at(peer, 'push', '-q', 'origin', 'main')
    writeFileSync(join(local, 'local.txt'), 'local\n')
    at(local, 'add', '-A')
    at(local, 'commit', '-q', '-m', 'local change')
    const pulled = await call('pull', { cwd: local })
    assert.equal(pulled.status, 200)
    assert.equal(pulled.body.data.mode, 'merge', 'pull must default to merge')
    const log = at(local, 'log', '--format=%s')
    assert.match(log, /peer change/)
    assert.match(log, /local change/)

    // A behind-tip push is named, not left as raw git output.
    writeFileSync(join(peer, 'ahead.txt'), 'ahead\n')
    at(peer, 'add', '-A')
    at(peer, 'commit', '-q', '-m', 'peer ahead')
    at(peer, 'push', '-q', 'origin', 'main')
    const rejected = await call('push', { cwd: local, confirm: true })
    assert.equal(rejected.status, 409)
    assert.equal(rejected.body.error.code, 'push-rejected')

    // Catch up, then make both sides touch the same file: the explicit
    // --ff-only check names the divergence, and the default merge names the
    // conflict instead of returning a wall of git output.
    await call('pull', { cwd: local })
    writeFileSync(join(peer, 'same.txt'), 'peer\n')
    at(peer, 'add', '-A')
    at(peer, 'commit', '-q', '-m', 'peer same file')
    at(peer, 'push', '-q', 'origin', 'main')
    writeFileSync(join(local, 'same.txt'), 'local\n')
    at(local, 'add', '-A')
    at(local, 'commit', '-q', '-m', 'local same file')
    const diverged = await call('pull', { cwd: local, mode: 'ff-only' })
    assert.equal(diverged.status, 409)
    assert.equal(diverged.body.error.code, 'pull-diverged')
    const conflicted = await call('pull', { cwd: local })
    assert.equal(conflicted.status, 409)
    assert.equal(conflicted.body.error.code, 'pull-conflict')
    at(local, 'merge', '--abort')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the checked-out branch and protected branches are guarded', async () => {
  const current = await call('branchDelete', { cwd: repo, name: 'main', confirm: true })
  assert.equal(current.status, 409)
  assert.equal(current.body.error.code, 'protected-branch')
  git('branch', 'master', 'HEAD')
  const guarded = await call('branchDelete', { cwd: repo, name: 'master' })
  assert.equal(guarded.status, 400)
  assert.match(guarded.body.error.message, /requires confirm: true/)
  const allowed = await call('branchDelete', { cwd: repo, name: 'master', confirm: true })
  assert.equal(allowed.status, 200)
})

test('discard refuses to target the repository root', async () => {
  writeFileSync(join(repo, 'keep-me.txt'), 'x\n')
  const refused = await call('discard', { cwd: repo, paths: ['.'], untracked: true, confirm: true })
  assert.equal(refused.status, 400)
  assert.equal(refused.body.error.message, 'paths is required')
  assert.ok(existsSync(join(repo, 'keep-me.txt')), 'a refused discard must not delete anything')
  rmSync(join(repo, 'keep-me.txt'), { force: true })
})

test('summary reports an in-progress git operation', async () => {
  assert.equal((await call('summary', { cwd: repo })).body.data.operation, null)
  const marker = join(repo, '.git', 'MERGE_HEAD')
  writeFileSync(marker, git('rev-parse', 'HEAD'))
  assert.equal((await call('summary', { cwd: repo })).body.data.operation, 'merge')
  rmSync(marker, { force: true })
  assert.equal((await call('summary', { cwd: repo })).body.data.operation, null)
})

test('a dropped stash can be restored from the undo stack', async () => {
  writeFileSync(join(repo, 'a.txt'), 'one\ntwo\nthree\nfour\nfive\n')
  await call('stashPush', { cwd: repo, message: 'undo-check' })
  assert.equal((await call('stashList', { cwd: repo })).body.data.stashes.length, 1)
  const dropped = await call('stashDrop', { cwd: repo, ref: 'stash@{0}', confirm: true })
  assert.equal(dropped.status, 200)
  assert.ok(dropped.body.data.undo !== undefined)
  assert.equal((await call('stashList', { cwd: repo })).body.data.stashes.length, 0)
  const undone = await call('undoApply', { cwd: repo, id: dropped.body.data.undo.id })
  assert.equal(undone.status, 200)
  assert.equal((await call('stashList', { cwd: repo })).body.data.stashes.length, 1)
  git('stash', 'clear')
})

test('discarding a tracked file hands back an undo that puts the bytes back', async () => {
  const target = join(repo, 'undo-discard.txt')
  writeFileSync(target, 'committed\n')
  git('add', 'undo-discard.txt')
  git('commit', '-q', '-m', 'add undo-discard')
  writeFileSync(target, 'dirty edit\n')
  const discarded = await call('discard', { cwd: repo, paths: ['undo-discard.txt'] })
  assert.equal(discarded.status, 200)
  assert.equal(readFileSync(target, 'utf8'), 'committed\n')
  assert.ok(discarded.body.data.undo !== undefined, 'a discard must hand back an undo handle')
  const undone = await call('undoApply', { cwd: repo, id: discarded.body.data.undo.id })
  assert.equal(undone.status, 200)
  assert.equal(undone.body.data.kind, 'discard')
  assert.equal(readFileSync(target, 'utf8'), 'dirty edit\n')
  // One-shot, exactly like the delete handles.
  const again = await call('undoApply', { cwd: repo, id: discarded.body.data.undo.id })
  assert.equal(again.status, 409)
  assert.equal(again.body.error.code, 'undo-gone')
})

test('discarding an untracked file can be undone too', async () => {
  const target = join(repo, 'untracked-note.txt')
  writeFileSync(target, 'scratch\n')
  const discarded = await call('discard', { cwd: repo, paths: ['untracked-note.txt'], untracked: true, confirm: true })
  assert.equal(discarded.status, 200)
  assert.equal(existsSync(target), false, 'clean really deletes the file')
  assert.ok(discarded.body.data.undo !== undefined)
  const undone = await call('undoApply', { cwd: repo, id: discarded.body.data.undo.id })
  assert.equal(undone.status, 200)
  assert.equal(readFileSync(target, 'utf8'), 'scratch\n')
  rmSync(target, { force: true })
})

test('a file deleted in the working tree is undone back to absent', async () => {
  const target = join(repo, 'gone.txt')
  writeFileSync(target, 'committed\n')
  git('add', 'gone.txt')
  git('commit', '-q', '-m', 'add gone')
  rmSync(target)
  const discarded = await call('discard', { cwd: repo, paths: ['gone.txt'] })
  assert.equal(discarded.status, 200)
  assert.equal(existsSync(target), true, 'checkout brings the committed file back')
  const undone = await call('undoApply', { cwd: repo, id: discarded.body.data.undo.id })
  assert.equal(undone.status, 200)
  assert.equal(existsSync(target), false, 'undoing restores the deletion, not the file')
})

test('the discard undo refuses once the file changed again', async () => {
  const target = join(repo, 'undo-conflict.txt')
  writeFileSync(target, 'first\n')
  git('add', 'undo-conflict.txt')
  git('commit', '-q', '-m', 'add undo-conflict')
  writeFileSync(target, 'second\n')
  const discarded = await call('discard', { cwd: repo, paths: ['undo-conflict.txt'] })
  assert.equal(discarded.status, 200)
  // The user typed something new after the discard: writing the old bytes back
  // would silently destroy it, so the undo has to refuse.
  writeFileSync(target, 'third\n')
  const conflict = await call('undoApply', { cwd: repo, id: discarded.body.data.undo.id })
  assert.equal(conflict.status, 409)
  assert.equal(conflict.body.error.code, 'undo-conflict')
  assert.equal(readFileSync(target, 'utf8'), 'third\n')
})

test('a discard too large to snapshot still happens, just without an undo handle', async () => {
  const target = join(repo, 'huge-untracked.bin')
  writeFileSync(target, Buffer.alloc(5 * 1024 * 1024, 7))
  const discarded = await call('discard', { cwd: repo, paths: ['huge-untracked.bin'], untracked: true, confirm: true })
  assert.equal(discarded.status, 200)
  assert.equal(existsSync(target), false)
  // No handle is better than a handle that would fail later: the panel says so.
  assert.equal(discarded.body.data.undo, undefined)
  assert.equal(discarded.body.data.undoBlocked, true)
})

test('discard really reverts staged, staged-new and conflicted rows', async () => {
  // A row's group changes what git must do: a staged file needs the INDEX reset
  // too (checkout -- alone leaves it staged), a staged addition has no HEAD blob
  // to check out, and an unmerged path rejects a plain checkout. Keep this on a
  // throwaway repo so the shared fixture's history stays untouched.
  const other = mkdtempSync(join(tmpdir(), 'dsh-ide-git-discard-'))
  const ogit = (...args) => execFileSync('git', args, { cwd: other, encoding: 'utf8' })
  try {
    ogit('init', '-q', '-b', 'main')
    ogit('config', 'user.name', 'Check')
    ogit('config', 'user.email', 'check@example.com')
    writeFileSync(join(other, 'base.txt'), 'base\n')
    ogit('add', '-A')
    ogit('commit', '-q', '-m', 'base')

    writeFileSync(join(other, 'base.txt'), 'staged\n')
    ogit('add', 'base.txt')
    assert.equal(ogit('status', '--porcelain', '--', 'base.txt'), 'M  base.txt\n')
    let result = await call('discard', { cwd: other, paths: ['base.txt'], confirm: true })
    assert.equal(result.status, 200)
    assert.equal(readFileSync(join(other, 'base.txt'), 'utf8'), 'base\n')
    assert.equal(ogit('status', '--porcelain', '--', 'base.txt'), '')

    writeFileSync(join(other, 'new.txt'), 'new\n')
    ogit('add', 'new.txt')
    assert.equal(ogit('status', '--porcelain', '--', 'new.txt'), 'A  new.txt\n')
    result = await call('discard', { cwd: other, paths: ['new.txt'], confirm: true })
    assert.equal(result.status, 200)
    assert.equal(existsSync(join(other, 'new.txt')), false)
    assert.equal(ogit('status', '--porcelain', '--', 'new.txt'), '')

    ogit('checkout', '-q', '-b', 'side')
    writeFileSync(join(other, 'base.txt'), 'side\n')
    ogit('commit', '-q', '-a', '-m', 'side')
    ogit('checkout', '-q', 'main')
    writeFileSync(join(other, 'base.txt'), 'main\n')
    ogit('commit', '-q', '-a', '-m', 'main')
    assert.throws(() => ogit('merge', 'side'))
    assert.equal(ogit('status', '--porcelain', '--', 'base.txt'), 'UU base.txt\n')
    result = await call('discard', { cwd: other, paths: ['base.txt'], confirm: true })
    assert.equal(result.status, 200)
    assert.equal(readFileSync(join(other, 'base.txt'), 'utf8'), 'main\n')
    assert.equal(ogit('status', '--porcelain', '--', 'base.txt'), '')
  } finally {
    rmSync(other, { recursive: true, force: true })
  }
})

test('discard follows the source side of a staged rename', async () => {
  // The panel keys a rename by its destination path only. Discarding just that
  // path removes the addition but leaves the staged deletion of the source, so
  // the host must expand the row back to both sides. Case-only renames also
  // share one inode on a case-insensitive filesystem: bringing the source back
  // and then removing the destination would delete the restored file.
  const other = mkdtempSync(join(tmpdir(), 'dsh-ide-git-rename-'))
  const ogit = (...args) => execFileSync('git', args, { cwd: other, encoding: 'utf8' })
  try {
    ogit('init', '-q', '-b', 'main')
    ogit('config', 'user.name', 'Check')
    ogit('config', 'user.email', 'check@example.com')
    writeFileSync(join(other, 'case.txt'), 'case\n')
    ogit('add', '-A')
    ogit('commit', '-q', '-m', 'base')

    ogit('mv', 'case.txt', 'CASE.txt')
    assert.match(ogit('status', '--porcelain'), /^R  case\.txt -> CASE\.txt$/m)
    let result = await call('discard', { cwd: other, paths: ['CASE.txt'], confirm: true })
    assert.equal(result.status, 200)
    assert.equal(ogit('status', '--porcelain'), '')
    assert.equal(readFileSync(join(other, 'case.txt'), 'utf8'), 'case\n')
    assert.equal(ogit('ls-files'), 'case.txt\n')

    writeFileSync(join(other, 'normal.txt'), 'normal\n')
    ogit('add', 'normal.txt')
    ogit('commit', '-q', '-m', 'normal')
    ogit('mv', 'normal.txt', 'renamed.txt')
    result = await call('discard', { cwd: other, paths: ['renamed.txt'], confirm: true })
    assert.equal(result.status, 200)
    assert.equal(ogit('status', '--porcelain'), '')
    assert.equal(readFileSync(join(other, 'normal.txt'), 'utf8'), 'normal\n')
    assert.equal(existsSync(join(other, 'renamed.txt')), false)
  } finally {
    rmSync(other, { recursive: true, force: true })
  }
})

test('ignored files show up only when the panel asks for them', async () => {
  writeFileSync(join(repo, '.gitignore'), 'ignored-dir/\nignored-note.txt\n')
  mkdirSync(join(repo, 'ignored-dir'), { recursive: true })
  writeFileSync(join(repo, 'ignored-dir', 'junk.txt'), 'x\n')
  writeFileSync(join(repo, 'ignored-note.txt'), 'x\n')
  const plain = await call('summary', { cwd: repo })
  assert.deepEqual(plain.body.data.changes.ignored, [], 'ignored files stay out of the default summary')
  const asked = await call('summary', { cwd: repo, ignored: true })
  const paths = asked.body.data.changes.ignored.map((file) => file.path)
  // --ignored=traditional reports the directory itself, not every file inside it.
  assert.ok(paths.includes('ignored-dir/'), 'ignored directory as one entry: ' + JSON.stringify(paths))
  assert.ok(paths.includes('ignored-note.txt'))
  assert.equal(asked.body.data.changes.untracked.some((file) => file.path.indexOf('ignored') === 0), false,
    'nothing ignored may leak into the groups the panel stages from')
  rmSync(join(repo, 'ignored-dir'), { recursive: true, force: true })
  rmSync(join(repo, 'ignored-note.txt'), { force: true })
  rmSync(join(repo, '.gitignore'), { force: true })
})

test('only ANOTHER working tree marks a branch as occupied', async () => {
  // `git worktree list` includes the checkout the repository lives in, so a naive
  // read flags the CURRENT branch as occupied by its own working tree.
  const linked = join(tmpdir(), 'dsh-ide-git-wt-' + Date.now())
  git('worktree', 'add', '-q', '-b', 'wt-branch', linked)
  try {
    const data = await call('branches', { cwd: repo })
    const current = data.body.data.local.find((entry) => entry.name === data.body.data.branch)
    const other = data.body.data.local.find((entry) => entry.name === 'wt-branch')
    assert.ok(current !== undefined && other !== undefined, 'both branches are listed')
    assert.equal(current.worktree, null, 'the checkout the panel is looking at is not occupied')
    assert.ok(other.worktree !== null && other.worktree.indexOf('dsh-ide-git-wt-') >= 0,
      'the linked checkout marks its own branch: ' + JSON.stringify(other.worktree))
  } finally {
    git('worktree', 'remove', '--force', linked)
    git('branch', '-D', 'wt-branch')
    rmSync(linked, { recursive: true, force: true })
  }
})


test('worktrees: create on a new branch, attach an existing branch, reject bad input', async () => {
  const baseDir = mkdtempSync(join(tmpdir(), 'dsh-ide-git-wt-add-'))
  // The space is deliberate: git worktree list --porcelain -z must keep a
  // path with a space in one record, not split it across lines.
  const targetNew = join(baseDir, 'wt one')
  const targetExisting = join(baseDir, 'wt two')
  const cleanup = () => {
    for (const target of [targetNew, targetExisting]) {
      if (existsSync(target) === false) continue
      try { git('worktree', 'remove', '--force', target) } catch (error) { void error }
    }
    try { git('branch', '-D', 'wt/new') } catch (error) { void error }
    git('worktree', 'prune')
    rmSync(baseDir, { recursive: true, force: true })
  }
  try {
    const created = await call('worktreeAdd', { cwd: repo, path: targetNew, branch: 'wt/new', createBranch: true })
    assert.equal(created.status, 200)
    assert.equal(created.body.data.created, true)
    assert.equal(created.body.data.branch, 'wt/new')
    assert.equal(existsSync(join(targetNew, 'a.txt')), true, 'the new checkout got the repository contents')

    const listed = await call('summary', { cwd: repo })
    const row = listed.body.data.worktrees.find((entry) => entry.branch === 'wt/new')
    assert.ok(row !== undefined, 'summary lists the new worktree')
    assert.equal(row.current, false)
    assert.equal(row.primary, false)
    assert.equal(row.detached, false)
    assert.equal(row.path.endsWith('wt one'), true, 'path with a space survives porcelain -z: ' + row.path)

    const existing = await call('worktreeAdd', { cwd: repo, path: targetExisting, branch: 'feature', createBranch: false })
    assert.equal(existing.status, 200)
    assert.equal(existing.body.data.created, false)
    assert.equal(existsSync(join(targetExisting, 'c.txt')), true, 'the existing branch was checked out')

    const duplicate = await call('worktreeAdd', { cwd: repo, path: targetNew, branch: 'wt/other', createBranch: true })
    assert.equal(duplicate.status, 409)
    assert.equal(duplicate.body.error.code, 'worktree-exists')

    const invalid = await call('worktreeAdd', { cwd: repo, path: join(baseDir, 'invalid'), branch: 'bad..name', createBranch: true })
    assert.equal(invalid.status, 400)
    assert.match(invalid.body.error.message, /invalid branch name/)
    assert.equal(existsSync(join(baseDir, 'invalid')), false, 'a rejected branch never creates a checkout')
  } finally {
    cleanup()
  }
})

test('worktrees: removal guards confirm, current/primary, locked and dirty trees', async () => {
  const baseDir = mkdtempSync(join(tmpdir(), 'dsh-ide-git-wt-remove-'))
  const dirtyTree = join(baseDir, 'wt dirty')
  const lockedTree = join(baseDir, 'wt locked')
  const cleanup = () => {
    for (const target of [dirtyTree, lockedTree]) {
      if (existsSync(target) === false) continue
      try { git('worktree', 'remove', '--force', target) } catch (error) { void error }
    }
    for (const branch of ['wt/dirty', 'wt/locked']) {
      try { git('branch', '-D', branch) } catch (error) { void error }
    }
    git('worktree', 'prune')
    rmSync(baseDir, { recursive: true, force: true })
  }
  try {
    const created = await call('worktreeAdd', { cwd: repo, path: dirtyTree, branch: 'wt/dirty', createBranch: true })
    assert.equal(created.status, 200)
    writeFileSync(join(dirtyTree, 'scratch.txt'), 'scratch\n')

    const noConfirm = await call('worktreeRemove', { cwd: repo, path: dirtyTree })
    assert.equal(noConfirm.status, 400)

    const current = await call('worktreeRemove', { cwd: repo, path: repo, confirm: true })
    assert.equal(current.status, 409)
    assert.equal(current.body.error.code, 'protected-worktree')

    const dirty = await call('worktreeRemove', { cwd: repo, path: dirtyTree, confirm: true })
    assert.equal(dirty.status, 409)
    assert.equal(dirty.body.error.code, 'worktree-dirty')
    assert.equal(existsSync(dirtyTree), true, 'a refused removal leaves the checkout in place')

    const forced = await call('worktreeRemove', { cwd: repo, path: dirtyTree, confirm: true, force: true })
    assert.equal(forced.status, 200)
    assert.equal(forced.body.data.forced, true)
    assert.equal(forced.body.data.dirty, true)
    assert.equal(existsSync(dirtyTree), false, 'force removal deletes the dirty checkout')

    const lockedCreated = await call('worktreeAdd', { cwd: repo, path: lockedTree, branch: 'wt/locked', createBranch: true })
    assert.equal(lockedCreated.status, 200)
    git('worktree', 'lock', lockedTree)
    const locked = await call('worktreeRemove', { cwd: repo, path: lockedTree, confirm: true })
    assert.equal(locked.status, 409)
    assert.equal(locked.body.error.code, 'worktree-locked')
    git('worktree', 'unlock', lockedTree)
    const unlocked = await call('worktreeRemove', { cwd: repo, path: lockedTree, confirm: true })
    assert.equal(unlocked.status, 200)
    assert.equal(existsSync(lockedTree), false)
  } finally {
    cleanup()
  }
})

test('worktrees: prune forgets a directory deleted outside the panel', async () => {
  const baseDir = mkdtempSync(join(tmpdir(), 'dsh-ide-git-wt-prune-'))
  const target = join(baseDir, 'wt gone')
  try {
    const created = await call('worktreeAdd', { cwd: repo, path: target, branch: 'wt/gone', createBranch: true })
    assert.equal(created.status, 200)
    rmSync(target, { recursive: true, force: true })

    const stale = await call('summary', { cwd: repo })
    const row = stale.body.data.worktrees.find((entry) => entry.branch === 'wt/gone')
    assert.ok(row !== undefined, 'the stale admin record is still listed')
    assert.equal(row.prunable, true)

    const refused = await call('worktreePrune', { cwd: repo })
    assert.equal(refused.status, 400)

    const pruned = await call('worktreePrune', { cwd: repo, confirm: true })
    assert.equal(pruned.status, 200)

    const after = await call('summary', { cwd: repo })
    assert.equal(after.body.data.worktrees.some((entry) => entry.branch === 'wt/gone'), false,
      'prune drops the record of the missing checkout')
  } finally {
    try { git('worktree', 'prune') } catch (error) { void error }
    try { git('branch', '-D', 'wt/gone') } catch (error) { void error }
    rmSync(baseDir, { recursive: true, force: true })
  }
})

/* ============================== ai commit message (issue #6) ============================== */

/** Drive one commit-message call against a fake llm/sessions pair. */
async function withServices(llm, sessions, run) {
  let route = null
  let dispose = null
  const ctx = {
    effect: (fn) => fn(),
    webServer: { register: (spec) => { route = spec; return () => {} } },
    inject: (capabilities, callback) => {
      if (capabilities.includes('connection') === true) return
      assert.deepEqual(capabilities, ['llm', 'sessions'])
      callback({
        get: (name) => (name === 'llm' ? llm : (name === 'sessions' ? sessions : undefined)),
        /* The service handle is module state: releasing it here keeps one test's
           fake model out of the next test's host. */
        effect: (fn) => { dispose = fn() },
      })
    },
  }
  apply(ctx)
  const call = (method, payload) => new Promise((resolve, reject) => {
    const req = new EventEmitter()
    req.method = 'POST'
    req.url = '/dsh-ide-git/api/' + method
    req.headers = { host: '127.0.0.1:3080', 'content-type': 'application/json' }
    req.destroy = () => {}
    const res = {
      statusCode: 0,
      writeHead(status) { this.statusCode = status },
      end(text) { try { resolve({ status: this.statusCode, body: JSON.parse(text) }) } catch (error) { reject(error) } },
    }
    void route.handler(req, res)
    req.emit('data', Buffer.from(JSON.stringify(payload === undefined ? {} : payload)))
    req.emit('end')
  })
  try {
    return await run(call)
  } finally {
    if (typeof dispose === 'function') dispose()
  }
}

const chunksOf = (list) => (async function* generate() { for (const chunk of list) yield chunk })()
/* The default capability answer mirrors a real DeepSeek route: off and high
   efforts, high as the adapter default — the exact combination issue #7 tripped
   over (an unset effort resolves to reasoning ON, and the old hardcoded 512
   budget covered reasoning + message together). */
const fakeLlm = (chunks, seen, info) => ({
  listProviders: () => [{ id: 'deepseek-official', name: 'DeepSeek' }],
  listModels: async (provider) => (provider === 'deepseek-official' ? [{ provider, id: 'deepseek-flash', name: 'Flash' }] : []),
  resolveModelInfo: async (provider, model) => (info === undefined
    ? { provider, id: model, name: model, reasoning: { efforts: [{ id: 'off', name: 'Off' }, { id: 'high', name: 'High' }], defaultEffort: 'high' } }
    : info),
  stream: (options) => { if (seen !== undefined) seen.push(options); return chunksOf(chunks) },
})
const fakeSessions = (config) => ({ list: () => [{ id: 'sess-1', requestHeader: () => ({ config }) }] })

test('commit-message: the accepted stream decides success, never silence', async () => {
  writeFileSync(join(repo, 'ai-subject.txt'), 'ai commit input\n')
  git('add', 'ai-subject.txt')
  const seen = []
  const llm = fakeLlm([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: 'feat: add the ai subject file\n\n' },
    { type: 'text-delta', index: 0, text: 'It exists so the message has something to describe.' },
    { type: 'finish', reason: { kind: 'stop' } },
  ], seen)
  const result = await withServices(llm, fakeSessions({ provider: 'deepseek-official', model: 'deepseek-flash' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.equal(result.status, 200, JSON.stringify(result.body))
  assert.match(result.body.data.message, /^feat: add the ai subject file/)
  assert.equal(result.body.data.provider, 'deepseek-official')
  assert.equal(result.body.data.routeSource, 'session')
  assert.ok(result.body.data.input.files >= 1, 'the change set reached the model')
  // The user's own text is DATA in the message, never the system instruction.
  assert.ok(seen.length === 1)
  assert.ok(!seen[0].system.includes('Conventional Commits'), 'a user instruction must not become the system prompt')
  assert.equal(seen[0].provider, 'deepseek-official')
  assert.equal(seen[0].model, 'deepseek-flash')
  // Issue #7: the unset default asks for no reasoning, and the output cap is
  // the model's own configuration, never a hardcoded number.
  assert.equal(seen[0].reasoningEffort, 'off', 'an unset effort asks for off when the route offers it')
  assert.equal(seen[0].maxTokens, undefined, 'no hardcoded output cap is sent')
  assert.equal(result.body.data.reasoningEffort, 'off', 'the response reports the effort actually sent')
})

test('commit-message: the user prompt is appended as data and capped', async () => {
  const seen = []
  const llm = fakeLlm([{ type: 'text-delta', index: 0, text: 'chore: x' }, { type: 'finish', reason: { kind: 'stop' } }], seen)
  const long = 'A'.repeat(3000)
  const result = await withServices(llm, fakeSessions({ provider: 'deepseek-official', model: 'deepseek-flash' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1', prompt: long }))
  assert.equal(result.status, 200)
  assert.equal(result.body.data.promptTruncated, true)
  const text = seen[0].messages[0].content[0].text
  assert.ok(text.includes('A'.repeat(2000)), 'the prompt is appended to the user message')
  assert.ok(!text.includes('A'.repeat(2001)), 'the prompt is capped at the documented limit')
  assert.match(seen[0].system, /commit messages/, 'the built-in rules stay in the system prompt')
})

/* A workspace can hold several sibling repositories, so the session cwd is not
   necessarily a repository itself. Every other git call carries the picked one
   as `repoRoot`; commit-message resolved its root from `cwd` alone and answered
   not-a-repo, which made the AI message the one action that could not work in a
   multi-repo workspace while the rest of the panel did. */
test('commit-message: the picked repository travels as repoRoot in a multi-repo workspace', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'dsh-ide-git-ws-'))
  const picked = mkdtempSync(join(tmpdir(), 'dsh-ide-git-picked-'))
  try {
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: picked })
    execFileSync('git', ['config', 'core.autocrlf', 'false'], { cwd: picked })
    execFileSync('git', ['config', 'user.name', 'Check'], { cwd: picked })
    execFileSync('git', ['config', 'user.email', 'check@example.com'], { cwd: picked })
    writeFileSync(join(picked, 'a.txt'), 'one\n')
    execFileSync('git', ['add', '-A'], { cwd: picked })
    execFileSync('git', ['commit', '-q', '-m', 'first'], { cwd: picked })

    const seen = []
    const llm = fakeLlm([{ type: 'finish', reason: { kind: 'stop' } }], seen)
    await withServices(llm, fakeSessions({ provider: 'deepseek-official', model: 'deepseek-flash' }), async (call) => {
      /* The picked repository wins over the cwd. A clean repository stops at
         "nothing to describe" — before the model is reached, so the fake stream
         stays unused and what the assertion measures is the resolved root. */
      const withRoot = await call('commit-message', { cwd: workspace, repoRoot: picked, sessionId: 'sess-1' })
      assert.equal(withRoot.status, 400, JSON.stringify(withRoot.body))
      assert.match(withRoot.body.error.message, /nothing to describe/)

      /* Without a picked repository the guard stays honest: a cwd outside every
         repository is still reported as not-a-repo, never silently guessed. */
      const withoutRoot = await call('commit-message', { cwd: workspace, sessionId: 'sess-1' })
      assert.equal(withoutRoot.status, 409, JSON.stringify(withoutRoot.body))
      assert.equal(withoutRoot.body.error.code, 'not-a-repo')
    })
    assert.equal(seen.length, 0, 'a clean repository never reaches the model')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
    rmSync(picked, { recursive: true, force: true })
  }
})

/* A fresh file the user has not staged yet is still a change the panel lists
   under "untracked" — the two tracked diffs are empty for it, so the button
   used to answer "nothing to describe" while the file sat right there in the
   change list. The untracked patch is sent like any other new file. */
test('commit-message: untracked new files are described, not answered with nothing to describe', async () => {
  const fresh = mkdtempSync(join(tmpdir(), 'dsh-ide-git-untracked-'))
  try {
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: fresh })
    execFileSync('git', ['config', 'core.autocrlf', 'false'], { cwd: fresh })
    execFileSync('git', ['config', 'user.name', 'Check'], { cwd: fresh })
    execFileSync('git', ['config', 'user.email', 'check@example.com'], { cwd: fresh })
    writeFileSync(join(fresh, 'a.txt'), 'one\n')
    execFileSync('git', ['add', '-A'], { cwd: fresh })
    execFileSync('git', ['commit', '-q', '-m', 'first'], { cwd: fresh })
    writeFileSync(join(fresh, 'brand-new.txt'), 'never staged before\n')

    const seen = []
    const llm = fakeLlm([
      { type: 'text-delta', index: 0, text: 'feat: add brand-new.txt' },
      { type: 'finish', reason: { kind: 'stop' } },
    ], seen)
    const result = await withServices(llm, fakeSessions({ provider: 'deepseek-official', model: 'deepseek-flash' }), (call) => call('commit-message', { cwd: fresh, sessionId: 'sess-1' }))
    assert.equal(result.status, 200, JSON.stringify(result.body))
    assert.equal(result.body.data.message, 'feat: add brand-new.txt')
    assert.ok(result.body.data.input.files >= 1, 'the untracked file reached the model')
    assert.equal(seen.length, 1, 'the model was called once')
    const text = seen[0].messages[0].content[0].text
    assert.match(text, /brand-new\.txt/, 'the untracked file name is part of the change set')
    assert.match(text, /never staged before/, 'the untracked file content is part of the change set')
  } finally {
    rmSync(fresh, { recursive: true, force: true })
  }
})

test('commit-message: an error finish is a failure with the provider text, not an empty message', async () => {
  const failure = { code: 'NO_CREDENTIAL', message: 'no API key for provider route "deepseek-official"; store DEEPSEEK_API_KEY' }
  const llm = fakeLlm([{ type: 'finish', reason: { kind: 'error', failure } }])
  const result = await withServices(llm, fakeSessions({ provider: 'deepseek-official', model: 'deepseek-flash' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.equal(result.status, 502)
  assert.equal(result.body.error.code, 'llm-error')
  assert.match(result.body.error.message, /no API key for provider route/)
})

/* Issue #36: the panel's model capsule writes the SESSION route, while a fixed
   commitModel in the settings card bypasses it (commitRouteOf -> 'setting').
   A bare provider error then reads as "the model I just picked is broken",
   which is exactly the report that came in. Every failure now names the
   route it really used and where that route came from. */
test('commit-message: a failure names the route it used and where it came from (issue #36)', async () => {
  const failure = { code: 'AUTH', message: '401: {"message":"密钥无效或已失效，请重新登录","type":"authentication_error","code":"invalid_api_key"}', status: 401 }
  const llm = fakeLlm([{ type: 'finish', reason: { kind: 'error', failure } }])
  /* A fixed route in the settings card wins over the session route. */
  const pinned = await withServices(llm, fakeSessions({ provider: 'other', model: 'some-model' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1', model: 'deepseek-official/deepseek-flash' }))
  assert.equal(pinned.status, 502)
  assert.equal(pinned.body.error.code, 'llm-error')
  assert.match(pinned.body.error.message, /^\[deepseek-official\/deepseek-flash \(setting\)\] /, 'the pinned route is named, not the session one')
  assert.match(pinned.body.error.message, /invalid_api_key/, 'the provider text survives verbatim')
  /* No pinned model: the session route is named, source 'session'. */
  const followed = await withServices(llm, fakeSessions({ provider: 'other', model: 'some-model' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.match(followed.body.error.message, /^\[other\/some-model \(session\)\] /, 'the session route is named when nothing is pinned')
})

test('commit-message: aborted, truncated and finish-less streams all fail loud', async () => {
  const aborted = await withServices(fakeLlm([{ type: 'finish', reason: { kind: 'aborted', failure: { code: 'ABORTED', message: 'user cancelled' } } }]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.equal(aborted.body.error.code, 'llm-aborted')
  const cut = await withServices(fakeLlm([{ type: 'text-delta', index: 0, text: 'feat: half' }, { type: 'finish', reason: { kind: 'max-tokens' } }]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.equal(cut.status, 502)
  assert.equal(cut.body.error.code, 'llm-unfinished')
  /* Issue #7's exact signature: the budget (reasoning included) ran out
     mid-thought, so there is no message text at all — and the failure says
     what happened instead of a bare finish kind. */
  const burnt = await withServices(fakeLlm([{ type: 'reasoning-delta', index: 0, text: 'thinking and thinking' }, { type: 'finish', reason: { kind: 'max-tokens' } }]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.equal(burnt.status, 502)
  assert.equal(burnt.body.error.code, 'llm-unfinished')
  assert.match(burnt.body.error.message, /reasoning spent the whole output budget/, 'the diagnosis names the reasoning burn')
  const silent = await withServices(fakeLlm([{ type: 'text-delta', index: 0, text: 'feat: no finish' }]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.equal(silent.status, 502)
  assert.equal(silent.body.error.code, 'llm-no-finish')
  const empty = await withServices(fakeLlm([{ type: 'text-delta', index: 0, text: '   ' }, { type: 'finish', reason: { kind: 'stop' } }]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.equal(empty.status, 502)
  assert.equal(empty.body.error.code, 'empty-output')
})

test('commit-message: a thrown adapter failure is still a loud failure', async () => {
  const llm = {
    listProviders: () => [{ id: 'p' }],
    listModels: async () => [],
    stream: () => (async function* generate() { throw new Error('adapter exploded') })(),
  }
  const result = await withServices(llm, fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.equal(result.status, 500)
  assert.match(result.body.error.message, /adapter exploded/)
})

test('commit-message: a blank session falls back to the served models; unknown provider and unknown model are refused with a next step', async () => {
  // Issue #19: 'no-route' used to kill the panel button on a fresh session.
  // The host now falls back to the first served provider/model, and the
  // response admits it through routeSource: 'fallback'.
  writeFileSync(join(repo, 'ai-fallback.txt'), 'fallback probe\n')
  git('add', 'ai-fallback.txt')
  const seen = []
  const fallback = await withServices(fakeLlm([{ type: 'text-delta', index: 0, text: 'chore: fallback' }, { type: 'finish', reason: { kind: 'stop' } }], seen), { list: () => [{ id: 'sess-1', requestHeader: () => ({ config: {} }) }] }, (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.equal(fallback.status, 200, JSON.stringify(fallback.body))
  assert.equal(fallback.body.data.routeSource, 'fallback', 'the response names the fallback route')
  assert.equal(seen[0].provider, 'deepseek-official', 'the fallback serves the first provider')
  assert.equal(seen[0].model, 'deepseek-flash', 'the fallback serves that provider\'s first model')
  // And when the host serves nothing at all, the refusal still names a next step.
  const noModels = await withServices({ listProviders: () => [], listModels: async () => [] }, { list: () => [{ id: 'sess-1', requestHeader: () => ({ config: {} }) }] }, (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
  assert.equal(noModels.status, 502)
  assert.equal(noModels.body.error.code, 'no-models')
  assert.match(noModels.body.error.message, /pick a model/, 'the refusal carries the old next step')
  const noSession = await withServices(fakeLlm([{ type: 'finish', reason: { kind: 'stop' } }]), { list: () => [] }, (call) => call('commit-message', { cwd: repo, sessionId: 'ghost' }))
  assert.equal(noSession.body.error.code, 'no-session')
  const badShape = await withServices(fakeLlm([]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-message', { cwd: repo, sessionId: 's', model: 'deepseek-flash' }))
  assert.equal(badShape.status, 400)
  assert.match(badShape.body.error.message, /provider\/model/)
  const badProvider = await withServices(fakeLlm([]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-message', { cwd: repo, sessionId: 's', model: 'nope/x' }))
  assert.equal(badProvider.body.error.code, 'unknown-provider')
  const badModel = await withServices(fakeLlm([]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-message', { cwd: repo, sessionId: 's', model: 'deepseek-official/nope' }))
  assert.equal(badModel.body.error.code, 'unknown-model')
  assert.match(badModel.body.error.message, /deepseek-flash/, 'the refusal names a model that does exist')
})

test('commit-message: the reasoning default is off when offered, and never assumed', async () => {
  writeFileSync(join(repo, 'ai-effort.txt'), 'reasoning default probe\n')
  git('add', 'ai-effort.txt')
  // Offered -> asked for off; the cap stays the model's own configuration.
  {
    const seen = []
    const llm = fakeLlm([{ type: 'text-delta', index: 0, text: 'chore: x' }, { type: 'finish', reason: { kind: 'stop' } }], seen)
    const result = await withServices(llm, fakeSessions({ provider: 'deepseek-official', model: 'deepseek-flash' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
    assert.equal(result.status, 200, JSON.stringify(result.body))
    assert.equal(seen[0].reasoningEffort, 'off')
    assert.equal(seen[0].maxTokens, undefined)
  }
  // Not offered on the route -> nothing sent: the adapter default stands (a
  // blind 'off' would be rejected by the runtime's efforts validation).
  {
    const seen = []
    const llm = fakeLlm([{ type: 'text-delta', index: 0, text: 'chore: x' }, { type: 'finish', reason: { kind: 'stop' } }], seen, { provider: 'deepseek-official', id: 'deepseek-flash', name: 'Flash', reasoning: { efforts: [{ id: 'high', name: 'High' }] } })
    const result = await withServices(llm, fakeSessions({ provider: 'deepseek-official', model: 'deepseek-flash' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
    assert.equal(result.status, 200, JSON.stringify(result.body))
    assert.equal(seen[0].reasoningEffort, undefined, 'no off on the route: the effort is left to the adapter')
    assert.equal(result.body.data.reasoningEffort, null)
  }
  // The user's explicit choice always wins.
  {
    const seen = []
    const llm = fakeLlm([{ type: 'text-delta', index: 0, text: 'chore: x' }, { type: 'finish', reason: { kind: 'stop' } }], seen)
    const result = await withServices(llm, fakeSessions({ provider: 'deepseek-official', model: 'deepseek-flash' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1', reasoningEffort: 'low' }))
    assert.equal(result.status, 200, JSON.stringify(result.body))
    assert.equal(seen[0].reasoningEffort, 'low', 'the explicit effort wins')
    assert.equal(result.body.data.reasoningEffort, 'low')
  }
  // A capability lookup that fails is a preference that could not be applied,
  // never a failed generation.
  {
    const seen = []
    const llm = {
      listProviders: () => [{ id: 'deepseek-official', name: 'DeepSeek' }],
      listModels: async () => [],
      resolveModelInfo: async () => { throw new Error('capability lookup down') },
      stream: (options) => { seen.push(options); return chunksOf([{ type: 'text-delta', index: 0, text: 'chore: x' }, { type: 'finish', reason: { kind: 'stop' } }]) },
    }
    const result = await withServices(llm, fakeSessions({ provider: 'deepseek-official', model: 'deepseek-flash' }), (call) => call('commit-message', { cwd: repo, sessionId: 'sess-1' }))
    assert.equal(result.status, 200, JSON.stringify(result.body))
    assert.equal(seen[0].reasoningEffort, undefined, 'a failed lookup leaves the effort to the adapter')
  }
})

test('commit-models and commit-efforts feed the settings card pickers', async () => {
  const catalog = await withServices(fakeLlm([]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-models', {}))
  assert.equal(catalog.status, 200, JSON.stringify(catalog.body))
  assert.equal(catalog.body.data.providers.length, 1)
  assert.equal(catalog.body.data.providers[0].id, 'deepseek-official')
  assert.equal(catalog.body.data.providers[0].name, 'DeepSeek')
  assert.deepEqual(catalog.body.data.providers[0].models.map((row) => row.id), ['deepseek-flash'])
  const efforts = await withServices(fakeLlm([]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-efforts', { model: 'deepseek-official/deepseek-flash' }))
  assert.equal(efforts.status, 200, JSON.stringify(efforts.body))
  assert.deepEqual(efforts.body.data.efforts.map((row) => row.id), ['off', 'high'])
  assert.equal(efforts.body.data.defaultEffort, 'high')
  const badShape = await withServices(fakeLlm([]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-efforts', { model: 'nope' }))
  assert.equal(badShape.status, 400)
  assert.match(badShape.body.error.message, /provider\/model/)
  const badProvider = await withServices(fakeLlm([]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-efforts', { model: 'ghost/x' }))
  assert.equal(badProvider.body.error.code, 'unknown-provider')
  /* The picker is a convenience, not a gate: a capability lookup that fails
     answers an EMPTY list (the browser keeps its text field), not an error. */
  const broken = {
    listProviders: () => [{ id: 'deepseek-official', name: 'DeepSeek' }],
    listModels: async () => [],
    resolveModelInfo: async () => { throw new Error('capability lookup down') },
    stream: () => chunksOf([]),
  }
  const quiet = await withServices(broken, fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-efforts', { model: 'deepseek-official/deepseek-flash' }))
  assert.equal(quiet.status, 200, JSON.stringify(quiet.body))
  assert.deepEqual(quiet.body.data.efforts, [])
})

test('commit-message: a host without llm/sessions answers no-host-service instead of hanging', async () => {
  let route = null
  apply({ effect: (fn) => fn(), webServer: { register: (spec) => { route = spec; return () => {} } } })
  const response = await new Promise((resolve, reject) => {
    const req = new EventEmitter()
    req.method = 'POST'
    req.url = '/dsh-ide-git/api/commit-message'
    req.headers = { host: '127.0.0.1:3080', 'content-type': 'application/json' }
    req.destroy = () => {}
    const res = { statusCode: 0, writeHead(status) { this.statusCode = status }, end(text) { try { resolve({ status: this.statusCode, body: JSON.parse(text) }) } catch (error) { reject(error) } } }
    void route.handler(req, res)
    req.emit('data', Buffer.from(JSON.stringify({ cwd: repo, sessionId: 'sess-1' })))
    req.emit('end')
  })
  assert.equal(response.status, 501)
  assert.equal(response.body.error.code, 'no-host-service')
})

test('commit-message: concurrent calls are serialized by one single-flight guard', async () => {
  let release = null
  const gate = new Promise((resolve) => { release = resolve })
  const llm = {
    listProviders: () => [{ id: 'p' }],
    listModels: async () => [],
    stream: () => (async function* generate() {
      await gate
      yield { type: 'text-delta', index: 0, text: 'feat: slow' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    })(),
  }
  const result = await withServices(llm, fakeSessions({ provider: 'p', model: 'm' }), async (call) => {
    const first = call('commit-message', { cwd: repo, sessionId: 'sess-1' })
    /* Let the model call take its time; the second click must be refused while
       the first is still in flight, and this timer is what ends the first. */
    setTimeout(() => { release() }, 400)
    await new Promise((resolve) => setTimeout(resolve, 120))
    const second = await call('commit-message', { cwd: repo, sessionId: 'sess-1' })
    return { first: await first, second }
  })
  assert.equal(result.second.status, 409)
  assert.equal(result.second.body.error.code, 'busy')
  assert.equal(result.first.status, 200)
})

test('commit-message: four simultaneous clicks spend the model exactly once', async () => {
  // DEF-3: the single-flight window used to open only around the stream, so the
  // route lookup, the git reads and the model call all sat outside it and four
  // simultaneous requests each reached the provider (4x200, measured 3/3 rounds).
  let providerCalls = 0
  let release = null
  const gate = new Promise((resolve) => { release = resolve })
  const llm = {
    listProviders: () => [{ id: 'p' }],
    listModels: async () => [],
    stream: () => {
      providerCalls += 1
      return (async function* generate() {
        await gate
        yield { type: 'text-delta', index: 0, text: 'feat: once' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  const statuses = await withServices(llm, fakeSessions({ provider: 'p', model: 'm' }), async (call) => {
    const inflight = [
      call('commit-message', { cwd: repo, sessionId: 'sess-1' }),
      call('commit-message', { cwd: repo, sessionId: 'sess-1' }),
      call('commit-message', { cwd: repo, sessionId: 'sess-1' }),
      call('commit-message', { cwd: repo, sessionId: 'sess-1' }),
    ]
    await new Promise((resolve) => setTimeout(resolve, 150))
    release()
    const settled = await Promise.all(inflight)
    return settled.map((row) => row.status)
  })
  assert.equal(statuses.filter((status) => status === 200).length, 1, 'exactly one request may generate')
  assert.equal(statuses.filter((status) => status === 409).length, 3, 'the rest are refused as busy')
  assert.equal(providerCalls, 1, 'the provider is called once, not four times')
})

test('commit-message: a lock file is not a describable change, and says so', async () => {
  const lockRepo = mkdtempSync(join(tmpdir(), 'dsh-ide-git-lock-'))
  const lockGit = (...args) => execFileSync('git', args, { cwd: lockRepo, encoding: 'utf8' })
  lockGit('init', '-q', '-b', 'main')
  lockGit('config', 'user.email', 't@example.com')
  lockGit('config', 'user.name', 't')
  writeFileSync(join(lockRepo, 'README.md'), 'base\n')
  lockGit('add', 'README.md')
  lockGit('commit', '-qm', 'init')
  writeFileSync(join(lockRepo, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n')
  lockGit('add', 'pnpm-lock.yaml')
  const result = await withServices(fakeLlm([{ type: 'finish', reason: { kind: 'stop' } }]), fakeSessions({ provider: 'p', model: 'm' }), (call) => call('commit-message', { cwd: lockRepo, sessionId: 'sess-1' }))
  assert.equal(result.status, 400, JSON.stringify(result.body))
  assert.equal(result.body.error.code, 'only-ignored-changes')
  assert.match(result.body.error.message, /lock files or binary/)
  rmSync(lockRepo, { recursive: true, force: true })
})

/* ============================== repos discovery cache ==============================
 * The host caches one discovery pass per cwd (the client re-POSTs `repos` on
 * every panel mount, and a scan spawns a git process per checkout). The tests
 * drive the real route and seed `repoScanCache` directly: a row no scan could
 * ever produce (`/ghost/...`) is the hard evidence of WHERE an answer came
 * from. Pinning TTL to 0 is not expressible against an ESM binding, but the
 * freshness test is `Date.now() - at < REPOS_CACHE_TTL_MS` — an entry whose
 * `at` already lies past the window behaves exactly like a TTL of 0, where
 * every write expires immediately and every call rescans. */

test('repos reports the enclosing checkout when cwd is a subdirectory (issue #30)', async () => {
  const top = git('rev-parse', '--show-toplevel').trim()
  const { body } = await call('repos', { cwd: join(repo, 'sub') })
  assert.equal(body.ok, true)
  assert.equal(body.data.isRepo, true, 'a cwd inside the worktree is still a repository member')
  const workspace = body.data.repos.find((row) => row.kind === 'workspace')
  assert.ok(workspace !== undefined, 'the checkout itself is listed, not just the subdirectory')
  assert.equal(workspace.path, top, 'the workspace row carries the top level, which is what diff paths are relative to')
})

test('openRepo validates an absolute checkout and extraPaths appends one manual row (issue #29)', async () => {
  const other = mkdtempSync(join(tmpdir(), 'dsh-ide-git-manual-'))
  const plain = mkdtempSync(join(tmpdir(), 'dsh-ide-git-notrepo-'))
  const run = (...args) => execFileSync('git', args, { cwd: other, encoding: 'utf8' })
  try {
    run('init', '-q', '-b', 'main')
    run('config', 'user.name', 'Check')
    run('config', 'user.email', 'check@example.com')
    writeFileSync(join(other, 'manual.txt'), 'manual\n')
    run('add', '-A')
    run('commit', '-q', '-m', 'manual repo')
    const top = run('rev-parse', '--show-toplevel').trim()
    const opened = await call('openRepo', { path: other })
    assert.equal(opened.status, 200)
    assert.equal(opened.body.data.repo.kind, 'manual')
    assert.equal(opened.body.data.repo.path, top)
    assert.equal(opened.body.data.repo.branch, 'main')
    const relativeOpened = await call('openRepo', { path: relative(repo, other), cwd: repo })
    assert.equal(relativeOpened.status, 200, JSON.stringify(relativeOpened.body))
    assert.equal(relativeOpened.body.data.repo.path, top, 'a relative path is anchored at the session cwd and resolves the top level')
    mkdirSync(join(other, 'sub'))
    const subdirOpened = await call('openRepo', { path: 'sub', cwd: other })
    assert.equal(subdirOpened.status, 200, JSON.stringify(subdirOpened.body))
    assert.equal(subdirOpened.body.data.repo.path, top, 'a relative subdirectory still returns the repository top level')
    const missingCwd = await call('openRepo', { path: 'sub' })
    assert.equal(missingCwd.status, 400)
    assert.equal(missingCwd.body.error.message, 'cwd is required for a relative path')
    const invalid = await call('openRepo', { path: plain })
    assert.equal(invalid.status, 409)
    assert.equal(invalid.body.error.code, 'not-a-repo')
    const listed = await call('repos', { cwd: repo, extraPaths: [other, other] })
    assert.equal(listed.body.ok, true)
    const manual = listed.body.data.repos.filter((row) => row.kind === 'manual')
    assert.equal(manual.length, 1, 'the same manual path is appended once')
    assert.equal(manual[0].path, top)
    assert.equal(listed.body.data.isRepo, true, 'isRepo still describes cwd, not the extra row')
  } finally {
    rmSync(other, { recursive: true, force: true })
    rmSync(plain, { recursive: true, force: true })
  }
})

test('repos serves a warm cache entry as-is and marks the answer cached', async () => {
  const ghost = { path: '/ghost/from-cache', name: 'from-cache', label: 'from-cache', branch: null, kind: 'workspace' }
  repoScanCache.set(repo, { at: Date.now(), rows: [{ ...ghost }] })
  try {
    const { body } = await call('repos', { cwd: repo })
    assert.equal(body.ok, true)
    assert.equal(body.data.cached, true, 'a fresh entry must be answered from the cache')
    assert.deepEqual(body.data.repos, [ghost], 'the cached rows come back without any scan')
    assert.equal(body.data.isRepo, true, 'isRepo is derived from the cached rows like from a scan')
  } finally {
    repoScanCache.delete(repo)
  }
})

test('an expired entry forces a real scan, and the scan repopulates the cache', async () => {
  const stale = { path: '/ghost/stale', name: 'stale', label: 'stale', branch: null, kind: 'nested' }
  repoScanCache.set(repo, { at: Date.now() - REPOS_CACHE_TTL_MS - 1, rows: [stale] })
  execFileSync('git', ['remote', 'add', 'origin', '/somewhere/renamed-away.git'], { cwd: repo })
  try {
    const first = await call('repos', { cwd: repo })
    assert.equal(first.body.ok, true)
    assert.equal(first.body.data.cached, undefined, 'an expired entry must not be answered as cached')
    assert.ok(first.body.data.repos.every((row) => row.path !== '/ghost/stale'), 'the stale rows are gone')
    const self = first.body.data.repos.find((row) => row.kind === 'workspace')
    assert.ok(self !== undefined, 'the fixture repository itself is discovered')
    assert.equal(first.body.data.isRepo, true)
    // v0.19.2: the scan also carries the origin-derived repository name, so the
    // picker can lead with it (a clone whose folder was renamed still shows the
    // repository's own name) — here the URL leaf, without the .git tail.
    assert.equal(self.origin, 'renamed-away', 'the row carries the origin URL basename as its repository name')
    // The fresh scan was written back: the immediate next call hits the cache.
    const second = await call('repos', { cwd: repo })
    assert.equal(second.body.data.cached, true, 'the repopulated entry serves the next call')
    assert.deepEqual(second.body.data.repos.map((row) => row.path), first.body.data.repos.map((row) => row.path))
  } finally {
    execFileSync('git', ['remote', 'remove', 'origin'], { cwd: repo })
    repoScanCache.delete(repo)
  }
})

test('REPOS_CACHE_TTL_MS stays the documented 15-second window', () => {
  assert.equal(REPOS_CACHE_TTL_MS, 15000)
})

test('concurrent cold scans share one walk instead of scanning the workspace twice (issue #33)', async () => {
  /* Count real git child processes through the host's own runGit ring buffer
     (gitLog.push runs on child close, BEFORE runGit resolves — so once both
     calls settle every spawned git of those scans is recorded). This is
     platform-neutral: the previous /bin/sh wrapper script could not be exec'd
     by CreateProcess on Windows (spawn EFTYPE -> git-missing). Two calls fired
     in the same tick both enter repos() before the first git child can exit,
     which deterministically exercises the in-flight coalescing window. */
  repoScanCache.delete(repo)
  gitLog.length = 0
  const solo = await call('repos', { cwd: repo })
  assert.equal(solo.body.ok, true)
  const onePass = gitLog.length
  assert.ok(onePass > 0, 'the scan really spawned git children')

  repoScanCache.delete(repo)
  gitLog.length = 0
  const [first, second] = await Promise.all([call('repos', { cwd: repo }), call('repos', { cwd: repo })])
  const concurrentSpawns = gitLog.length
  assert.equal(first.body.ok, true)
  assert.equal(second.body.ok, true)
  assert.deepEqual(second.body.data.repos, first.body.data.repos, 'both callers get the same answer')
  assert.ok(concurrentSpawns > 0, 'the concurrent scan really spawned git children')
  assert.ok(concurrentSpawns <= onePass,
    'a concurrent scan reuses the running walk instead of walking twice (' + concurrentSpawns + ' vs ' + onePass + ')')
  repoScanCache.delete(repo)
})

test('diagnostics names live git children and never leaks their argv (load trace)', async () => {
  await call('summary', { cwd: repo })
  const { status, body } = await call('diagnostics', {})
  assert.equal(status, 200)
  assert.equal(body.ok, true)
  assert.equal(body.data.pid, process.pid, 'the route runs in the host process')
  assert.ok(Number.isFinite(body.data.uptimeMs) && body.data.uptimeMs >= 0)
  assert.ok(Number.isFinite(body.data.now))
  assert.ok(Array.isArray(body.data.active))
  assert.equal(body.data.active.length, 0, 'settled git children leave the registry')
  for (const entry of body.data.active) {
    assert.deepEqual(Object.keys(entry).sort(), ['command', 'cwd', 'elapsedMs'])
  }
})

test('gitignoreAdd anchors, escapes and stays idempotent', async () => {
  writeFileSync(join(repo, '.gitignore'), 'first')
  const added = await call('gitignoreAdd', { cwd: repo, path: 'sub/b.txt' })
  assert.equal(added.status, 200)
  assert.deepEqual(added.body.data, { path: '/sub/b.txt', added: true, directory: false })
  assert.equal(readFileSync(join(repo, '.gitignore'), 'utf8'), 'first\n/sub/b.txt\n',
    'a file without a trailing newline still gets its own line')

  const duplicate = await call('gitignoreAdd', { cwd: repo, path: 'sub/b.txt' })
  assert.equal(duplicate.status, 200)
  assert.equal(duplicate.body.data.added, false)
  assert.equal(duplicate.body.data.path, '/sub/b.txt')
  assert.equal(readFileSync(join(repo, '.gitignore'), 'utf8'), 'first\n/sub/b.txt\n',
    'the same path never lands twice')

  const folder = await call('gitignoreAdd', { cwd: repo, path: 'sub', directory: true })
  assert.equal(folder.status, 200)
  assert.deepEqual(folder.body.data, { path: '/sub/', added: true, directory: true })

  const weird = await call('gitignoreAdd', { cwd: repo, path: 'weird#name?.txt' })
  assert.equal(weird.status, 200)
  assert.equal(weird.body.data.path, '/weird\\#name\\?.txt')
  assert.ok(readFileSync(join(repo, '.gitignore'), 'utf8').includes('/weird\\#name\\?.txt\n'))

  const dotted = await call('gitignoreAdd', { cwd: repo, path: './sub//b.txt' })
  assert.equal(dotted.status, 200)
  assert.equal(dotted.body.data.added, false, 'the normalized path is the same pattern')

  const absolute = await call('gitignoreAdd', { cwd: repo, path: join(repo, 'x.txt') })
  assert.equal(absolute.status, 400)
  assert.equal(absolute.body.ok, false)

  const escaping = await call('gitignoreAdd', { cwd: repo, path: '../outside.txt' })
  assert.equal(escaping.status, 400)
  assert.equal(escaping.body.ok, false)

  writeFileSync(join(repo, '.gitignore'), 'a\r\nb\r\n')
  const crlf = await call('gitignoreAdd', { cwd: repo, path: 'crlf.txt' })
  assert.equal(crlf.status, 200)
  assert.equal(readFileSync(join(repo, '.gitignore'), 'utf8'), 'a\r\nb\r\n/crlf.txt\r\n',
    'a CRLF .gitignore keeps its own line ending')
})

/* ============================== remote (Connection Fetch) routes ============================== */

test('every API method is mirrored as an exact Connection Fetch route', async () => {
  assert.ok(connectionRoutes instanceof Map)
  const paths = [...connectionRoutes.keys()].sort()
  assert.ok(paths.length > 40, 'the whole method table is registered')
  assert.ok(paths.includes('/api/dsh-ide-git/summary'))
  assert.ok(paths.includes('/api/dsh-ide-git/commit-message'))
  for (const [path, spec] of connectionRoutes) {
    assert.equal(spec.path, path)
    assert.deepEqual(spec.methods, ['POST'])
    assert.equal(spec.requestBody, 'buffered', 'remote plugins only forward buffered Fetch routes')
    assert.equal(typeof spec.fetch, 'function')
    assert.match(path, /^\/api\/dsh-ide-git\/[A-Za-z0-9_$.-]+$/, 'exact Fetch route path segments')
  }
  const spec = connectionRoutes.get('/api/dsh-ide-git/summary')
  const viaFetch = await spec.fetch(new Request('http://127.0.0.1/api/dsh-ide-git/summary', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ cwd: repo }),
  }))
  assert.equal(viaFetch.status, 200)
  assert.match(viaFetch.headers.get('content-type'), /^application\/json/)
  const fetchBody = await viaFetch.json()
  const legacy = await call('summary', { cwd: repo })
  assert.deepEqual(fetchBody, legacy.body, 'both transports share the same dispatch envelope')

  const bad = await spec.fetch(new Request('http://127.0.0.1/api/dsh-ide-git/summary', { method: 'POST', body: 'not json' }))
  assert.equal(bad.status, 400)
  const badBody = await bad.json()
  assert.equal(badBody.ok, false)
  assert.equal(badBody.error.code, 'bad-request')

  const empty = await spec.fetch(new Request('http://127.0.0.1/api/dsh-ide-git/summary', { method: 'POST' }))
  assert.equal(empty.status, 400, 'an empty body is parsed as {} and then hits the cwd guard')
  const emptyBody = await empty.json()
  assert.equal(emptyBody.error.message, 'cwd is required')
})
