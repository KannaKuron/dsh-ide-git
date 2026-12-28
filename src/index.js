/**
 * dsh-ide-git — host entry. The implementation lives under src/host/: this file
 * only re-exports the public surface and wires the HTTP route plus the optional
 * llm/sessions services used by the AI commit-message button.
 *
 *   POST /api/dsh-ide-git/<method>   -> { ok: true, data } | { ok: false, error }  (Connection Fetch route)
 *   POST /dsh-ide-git/api/<method>   -> same envelope                              (legacy prefix route)
 */
import { Config } from './host/config.js'
import { handle, ROUTE_PREFIX, fetchRoutes } from './host/http.js'
import { setCommitServices } from './host/commit-message.js'

export { Config }
export { repoScanCache, REPOS_CACHE_TTL_MS } from './host/repos.js'

export const name = 'dsh-ide-git'
export const inject = ['webServer']

export function apply(ctx) {
  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: ROUTE_PREFIX, handler: handle }),
    'dsh-ide-git: /dsh-ide-git/api git routes',
  )
  /* Exact Fetch routes on the authenticated /api channel. Remote plugins
     (ds-harness-remote) only discover and forward exact Fetch routes, not the
     prefix route above, so these are what makes the Git panel work while this
     host is reached through a remote connection. The prefix route stays for
     older clients and proxies. */
  if (typeof ctx.inject === 'function') {
    ctx.inject(['connection'], (injected) => {
      const connection = injected.get('connection')
      const registry = connection === undefined || connection === null ? undefined : connection.fetch
      if (registry === undefined || registry === null || typeof registry.register !== 'function') return
      for (const route of fetchRoutes()) {
        injected.effect(() => {
          const dispose = registry.register(route)
          return () => {
            if (typeof dispose !== 'function') return
            const pending = dispose()
            if (pending !== undefined && pending !== null && typeof pending.catch === 'function') pending.catch(() => {})
          }
        }, 'dsh-ide-git: ' + route.path + ' Fetch route')
      }
    })
  }
  /* AI commit message (issue #6). `llm` and `sessions` are injected HERE and not
     in `export const inject`: a composition without them must still load the
     whole plugin, it just answers commit-message with no-host-service. */
  if (typeof ctx.inject !== 'function') return
  ctx.inject(['llm', 'sessions'], (injected) => {
    const llm = injected.get('llm')
    const sessions = injected.get('sessions')
    if (llm === undefined || llm === null || sessions === undefined || sessions === null) return
    injected.effect(() => {
      setCommitServices({ llm: llm, sessions: sessions })
      return () => { setCommitServices(null) }
    }, 'dsh-ide-git: ai commit message')
  })
}
