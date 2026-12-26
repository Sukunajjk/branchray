import type { Endpoint } from './model'

export function joinPath(prefix: string, fragment: string) {
  return '/' + [prefix, fragment].join('/').split('/').filter(Boolean).join('/')
}

export function routeShape(path: string) {
  return path.replace(/\{[^}]+\}/g, '{}')
}

export function routeKey(route: Endpoint) {
  return route.method + ' ' + routeShape(route.url)
}

/** Match literal segments before parameters. Ties remain unresolved. */
export function matchRoute(routes: Endpoint[], method: string, path: string) {
  if (/^[a-z]+:\/\//i.test(path) || path.startsWith('//')) return undefined
  const segments = path.split(/[?#]/)[0].split('/').filter(Boolean)
  let best: Endpoint | undefined
  let bestScore = -Infinity
  for (const route of routes) {
    if (route.method !== method) continue
    const pattern = route.url.split('/').filter(Boolean)
    if (segments.length > pattern.length) continue
    let score = 0
    let matched = true
    for (let i = 0; i < pattern.length; i++) {
      const part = pattern[i]
      if (/^\{[^}]+\}$/.test(part)) {
        if (!segments[i] && !part.endsWith('?}')) matched = false
        if (!segments[i]) score--
      } else if (segments[i] === part) score += 2
      else matched = false
      if (!matched) break
    }
    if (!matched || score < bestScore) continue
    best = score === bestScore ? undefined : route
    bestScore = score
  }
  return best
}

export function routeGroup(route: Endpoint) {
  const pieces = route.url
    .split('/')
    .filter((part) => part && part !== 'api' && !/^v\d+$/i.test(part) && !part.startsWith('{'))
  const segment = pieces[0] ?? 'Root'
  return segment.charAt(0).toUpperCase() + segment.slice(1).replaceAll(/[-_]/g, ' ')
}
