import { cleanName, modelKey } from './models'

/**
 * Turns the wanted model names into things to call on an Antseed gateway.
 *
 * Sending a bare name lets the gateway pick the best seller and fail over between them. Sending
 * "<peerId>@<serviceId>" pins one seller, which is how a $0 or capped price is guaranteed.
 */

type Peer = {
  peerId: string
  serviceId: string
  protocols?: string[]
  inputUsdPerMillion?: number | null
  outputUsdPerMillion?: number | null
  minImageUsdPerImage?: number | null
  maxImageUsdPerImage?: number | null
  health?: { status?: string }
  freeTier?: { base?: { stakersOnly?: boolean } }
}
export type CatalogModel = { id: string; name?: string; aliases?: string[]; peers?: Peer[] }
type Kind = 'text' | 'image'

const FRESH_MS = 10 * 60_000
const RETRY_MS = 60_000

type Cache = { url: string; at: number; models: CatalogModel[] | null; loading: Promise<CatalogModel[] | null> | null }
const globalCache = globalThis as unknown as { antseedCatalogs?: Partial<Record<Kind, Cache>> }

export function normalizeGateway(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '')
  return /\/v\d+$/.test(trimmed) ? trimmed : `${trimmed}/v1`
}

async function load(url: string, kind: Kind, apiKey?: string): Promise<CatalogModel[] | null> {
  try {
    const response = await fetch(`${url}/models?type=${kind}`, {
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    })
    if (!response.ok) return null
    const body = (await response.json()) as { data?: CatalogModel[] }
    return Array.isArray(body.data) ? body.data : null
  } catch {
    return null
  }
}

/** The catalogue is large and slow, so a stale copy is served while a new one loads. */
function catalog(url: string, kind: Kind, apiKey?: string): Cache {
  const catalogs = (globalCache.antseedCatalogs ??= {})
  let cache = catalogs[kind]
  if (!cache || cache.url !== url) cache = catalogs[kind] = { url, at: 0, models: null, loading: null }
  const current = cache
  if (!current.loading && Date.now() - current.at > (current.models ? FRESH_MS : RETRY_MS)) {
    current.loading = load(url, kind, apiKey).then((models) => {
      current.models = models ?? current.models
      current.at = Date.now()
      current.loading = null
      return current.models
    })
  }
  return current
}

const pin = (peer: Peer) => `${peer.peerId.toLowerCase().replace(/^0x/, '')}@${peer.serviceId}`

/**
 * Loopback can be handed a seller to use. A gateway elsewhere may route by name alone, and pinning
 * there would send it something it answers 502 to. Pinning is the safer default only on our own.
 */
export const pinsPeers = (url: string) => {
  try {
    const { hostname } = new URL(url)
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]'
  } catch {
    return false
  }
}

function indexByName(models: CatalogModel[]): Map<string, CatalogModel> {
  const byKey = new Map<string, CatalogModel>()
  for (const model of models) {
    for (const name of [model.id, model.name, ...(model.aliases ?? [])]) {
      if (name && !byKey.has(modelKey(name))) byKey.set(modelKey(name), model)
    }
  }
  return byKey
}

export function routesFrom(models: CatalogModel[], wanted: readonly string[], maxOutputPrice?: number, pinSellers = true): string[] {
  const byKey = indexByName(models)
  const routes: string[] = []
  for (const name of wanted) {
    const model = byKey.get(modelKey(name))
    if (!model) continue
    const sellers = (model.peers ?? [])
      .filter((peer) => typeof peer.inputUsdPerMillion === 'number' && typeof peer.outputUsdPerMillion === 'number')
      .filter((peer) => !peer.freeTier?.base?.stakersOnly)
      .filter((peer) => !peer.protocols || peer.protocols.includes('openai-chat-completions'))
      .sort((a, b) => {
        const health = Number(b.health?.status === 'healthy') - Number(a.health?.status === 'healthy')
        return health || a.outputUsdPerMillion! - b.outputUsdPerMillion!
      })
    // A seller only where the gateway takes one, and only ever the ones known to fit the cap.
    const free = sellers.filter((peer) => peer.inputUsdPerMillion === 0 && peer.outputUsdPerMillion === 0)
    if (pinSellers) routes.push(...free.slice(0, 2).map(pin))
    else if (free.length) routes.push(model.id)

    if (maxOutputPrice === undefined) {
      routes.push(model.id)
    } else {
      const affordable = sellers.filter(
        (peer) => !free.includes(peer) && peer.outputUsdPerMillion! <= maxOutputPrice && peer.inputUsdPerMillion! <= maxOutputPrice,
      )
      if (pinSellers) routes.push(...affordable.slice(0, 2).map(pin))
      else if (affordable.length) routes.push(model.id)
    }
  }
  return [...new Set(routes)]
}

/** Every seller giving one of these away to anyone, whichever of its names it is listed under. */
export function freeRoutesFrom(models: CatalogModel[], wanted: readonly string[]): string[] {
  return wanted.flatMap((name) =>
    models
      .filter((model) => [model.id, model.name, ...(model.aliases ?? [])].some((alias) => alias && modelKey(alias) === modelKey(name)))
      .flatMap((model) => model.peers ?? [])
      .filter((peer) => peer.inputUsdPerMillion === 0 && peer.outputUsdPerMillion === 0 && !peer.freeTier?.base?.stakersOnly)
      .filter((peer) => !peer.protocols || peer.protocols.includes('openai-chat-completions'))
      .map(pin),
  ).filter((route, index, all) => all.indexOf(route) === index)
}

/** Pinned on our own gateway, so nothing can fail over to someone who charges. Empty when the prices are not known. */
export async function antseedFreeRoutes({ url, apiKey, wanted }: { url: string; apiKey?: string; wanted: readonly string[] }): Promise<string[]> {
  const cache = catalog(url, 'text', apiKey)
  const models = cache.models ?? (await cache.loading) ?? []
  if (pinsPeers(url)) return freeRoutesFrom(models, wanted)
  // A gateway elsewhere has no sellers to name. Only a model every one of its sellers gives away.
  return wanted.filter((name) => {
    const model = models.find((item) => [item.id, item.name, ...(item.aliases ?? [])].some((alias) => alias && modelKey(alias) === modelKey(name)))
    return model?.peers?.length && model.peers.every((peer) => peer.inputUsdPerMillion === 0 && peer.outputUsdPerMillion === 0 && !peer.freeTier?.base?.stakersOnly)
  }).map(cleanName)
}

export async function antseedRoutes(options: {
  url: string
  apiKey?: string
  wanted: readonly string[]
  maxOutputPrice?: number
}): Promise<string[]> {
  const { url, apiKey, wanted, maxOutputPrice } = options
  const cache = catalog(url, 'text', apiKey)
  // A price cap can only be honoured with prices in hand. Without one, the first chat after a
  // cold start goes out by name instead of waiting for the catalogue.
  const models = cache.models ?? (maxOutputPrice === undefined ? null : await cache.loading)
  if (models) return routesFrom(models, wanted, maxOutputPrice, pinsPeers(url))
  return maxOutputPrice === undefined ? wanted.map(cleanName) : []
}

/**
 * Sellers of the wanted image models that charge at most `maxUsd` per image, cheapest first. Pinned
 * on our own gateway, because an unpinned request there could fail over to someone dearer.
 */
export function imageRoutesFrom(models: CatalogModel[], wanted: readonly string[], maxUsd: number, pinSellers = true): string[] {
  const byKey = indexByName(models)
  const routes = wanted.flatMap((name) => {
    const model = byKey.get(modelKey(name))
    if (!model) return []
    const sellers = (model.peers ?? [])
      .filter((peer) => typeof peer.maxImageUsdPerImage === 'number' && peer.maxImageUsdPerImage <= maxUsd)
      .filter((peer) => !peer.protocols || peer.protocols.includes('openai-images'))
      .sort((a, b) => a.maxImageUsdPerImage! - b.maxImageUsdPerImage!)
    // Elsewhere the price is checked here, and the gateway is trusted to route by name.
    return pinSellers ? sellers.slice(0, 2).map(pin) : sellers.length ? [model.id] : []
  })
  return [...new Set(routes)]
}

export async function antseedImageRoutes(options: { url: string; apiKey?: string; wanted: readonly string[]; maxUsd: number }): Promise<string[]> {
  const cache = catalog(options.url, 'image', options.apiKey)
  let models = cache.models ?? (await cache.loading)
  if (!models) {
    cache.at = 0
    models = await catalog(options.url, 'image', options.apiKey).loading
  }
  if (!models) throw new Error('The gateway did not say what images cost')
  return imageRoutesFrom(models, options.wanted, options.maxUsd, pinsPeers(options.url))
}
