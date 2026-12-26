import 'server-only'
import { z } from 'zod'
import { env, isProduction } from '@/lib/env'
import { chutesRoutes } from './chutes'
import { antseedFreeRoutes, antseedRoutes, normalizeGateway } from './antseed'
import { FRIENDLY, modelsFor, type Job } from './jobs'
import { LlmError, type AiMode, type Target } from './types'

/**
 * Bring your own key. Known hosts only: a free-form URL here would let anyone point the server at
 * its own private network.
 */
export const byokSchema = z.discriminatedUnion('provider', [
  z.object({
    provider: z.enum(['openrouter', 'together']),
    apiKey: z.string().trim().min(8).max(300),
    model: z.string().trim().regex(/^[\w./:@-]{3,120}$/),
  }),
  z.object({
    provider: z.literal('runpod'),
    apiKey: z.string().trim().min(8).max(300),
    model: z.string().trim().regex(/^[\w./:@-]{3,120}$/),
    endpointId: z.string().trim().regex(/^[a-z0-9-]{6,60}$/i),
  }),
])
export type Byok = z.infer<typeof byokSchema>

const hosts = {
  openrouter: () => 'https://openrouter.ai/api/v1',
  together: () => 'https://api.together.xyz/v1',
  // The path segment is RunPod's name for the wire format. No request goes anywhere else.
  runpod: (endpointId: string) => `https://api.runpod.ai/v2/${encodeURIComponent(endpointId)}/openai/v1`,
}

export type Provider =
  | { kind: 'mock' }
  | { kind: 'http'; id: string; routes: (only?: readonly string[], job?: Job) => Promise<Target[]>; /** Only sellers charging nothing. */ freeRoutes?: (wanted: readonly string[]) => Promise<Target[]> }

const fixed = (id: string, baseUrl: string, apiKey: string | undefined, models: readonly string[]): Provider => ({
  kind: 'http',
  id,
  routes: async (only) => (only ?? models).map((model) => ({ provider: id, baseUrl, apiKey, model })),
})

export function resolveProvider(byok?: Byok): Provider {
  if (byok) {
    const url = byok.provider === 'runpod' ? hosts.runpod(byok.endpointId) : hosts[byok.provider]()
    return fixed(byok.provider, url, byok.apiKey, [byok.model])
  }

  const wanted = env.llmModels
  const chosen = env.provider
  switch (chosen) {
    case 'antseed': {
      const url = normalizeGateway(env.antseedGateway ?? 'http://localhost:8379/v1')
      const apiKey = env.antseedApiKey
      const models = wanted.length ? wanted : FRIENDLY
      return {
        kind: 'http',
        id: 'antseed',
        routes: async (only) =>
          (await antseedRoutes({ url, apiKey, wanted: only ?? models, maxOutputPrice: env.llmMaxOutputPrice })).map((model) => ({
            provider: 'antseed',
            baseUrl: url,
            apiKey,
            model,
          })),
        freeRoutes: async (free) => (await antseedFreeRoutes({ url, apiKey, wanted: free })).map((model) => ({ provider: 'antseed', baseUrl: url, apiKey, model })),
      }
    }
    case 'chutes':
      if (!env.chutesApiKey) throw new LlmError('not_configured', 'LLM_PROVIDER=chutes also needs CHUTES_API_KEY', true)
      return { kind: 'http', id: 'chutes', routes: (only, job) => chutesRoutes(only ?? modelsFor(job ?? 'friendly')!, job) }
    case 'openrouter':
    case 'together':
    case 'runpod': {
      const missing = !env.llmApiKey ? 'LLM_API_KEY' : !wanted.length ? 'LLM_MODELS' : chosen === 'runpod' && !env.runpodEndpoint ? 'RUNPOD_ENDPOINT_ID' : null
      if (missing) throw new LlmError('not_configured', `LLM_PROVIDER=${chosen} also needs ${missing}`, true)
      const url = chosen === 'runpod' ? hosts.runpod(env.runpodEndpoint!) : hosts[chosen]()
      return fixed(chosen, url, env.llmApiKey, wanted)
    }
    case 'mock':
      return { kind: 'mock' }
    case undefined:
      if (!isProduction) return { kind: 'mock' }
      throw new LlmError('not_configured', 'No AI provider is configured. Set CHUTES_API_KEY, or ANTSEED_GATEWAY and ANTSEED_API_KEY.', true)
    default:
      throw new LlmError('not_configured', `Unknown LLM_PROVIDER "${chosen}"`, true)
  }
}

export function aiMode(): AiMode {
  try {
    return resolveProvider().kind === 'mock' ? 'demo' : 'live'
  } catch {
    return 'off'
  }
}
