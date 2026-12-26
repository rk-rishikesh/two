import 'server-only'

const read = (name: string) => process.env[name]?.trim() || undefined

const list = (raw: string) =>
  raw
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)

/** A typo must not turn into "no limit". */
const dollars = (name: string, usual: number) => {
  const raw = read(name)
  if (raw === undefined) return usual
  const amount = Number(raw)
  return Number.isFinite(amount) && amount >= 0 ? amount : 0
}

export const isProduction = process.env.NODE_ENV === 'production'

/** Getters, so a missing variable only matters to the feature that needs it. */
export const env = {
  get sessionSecret(): string {
    const secret = read('SESSION_SECRET')
    if (secret && secret.length >= 16) return secret
    if (isProduction) throw new Error('Set SESSION_SECRET to at least 16 random characters.')
    return 'spirits-world-development-only'
  },
  get databaseUrl(): string {
    const url = read('DATABASE_URL')
    if (!url) throw new Error('DATABASE_URL is not set. Run `pnpm setup:local`, or see .env.example.')
    return url
  },
  /** Connections per process. Postgres takes 100 in all unless told otherwise. */
  get databasePool() {
    return Number(read('DATABASE_POOL')) || 10
  },

  get antseedGateway() {
    return read('ANTSEED_GATEWAY')
  },
  get antseedApiKey() {
    return read('ANTSEED_API_KEY')
  },
  /** What the operator wrote. `provider` is what comes of it. */
  get llmProvider() {
    return read('LLM_PROVIDER')?.toLowerCase()
  },
  get provider(): string | undefined {
    return env.llmProvider ?? (env.antseedGateway || env.antseedApiKey ? 'antseed' : env.chutesApiKey ? 'chutes' : undefined)
  },
  get chutesApiKey() {
    return read('CHUTES_API_KEY')
  },
  /** Most to spend on Chutes in a day (UTC), on everything together. */
  get chutesDailyUsd(): number {
    return dollars('CHUTES_DAILY_USD', 5)
  },
  /** The part of it the residents' own lives may use. */
  get townDailyUsd(): number {
    return dollars('TOWN_DAILY_USD', 1)
  },
  get llmApiKey() {
    return read('LLM_API_KEY')
  },
  get llmModels() {
    return list(read('LLM_MODELS') ?? '')
  },
  /** Undefined means no cap. Zero means free sellers only. */
  get llmMaxOutputPrice(): number | undefined {
    const raw = read('LLM_MAX_OUTPUT_USD_PER_M')
    if (raw === undefined) return undefined
    const cap = Number(raw)
    // A typo must not turn into "no limit".
    return Number.isFinite(cap) && cap >= 0 ? cap : 0
  },
  get safetyModel() {
    return read('SAFETY_MODEL')
  },
  /** Residents living their own lives. */
  get townLife(): boolean {
    return read('TOWN_LIFE')?.toLowerCase() !== 'off'
  },
  /** On wherever Antseed is, unless turned off or only free sellers are allowed. */
  get voiceNotes(): boolean {
    if (read('VOICE_NOTES')?.toLowerCase() === 'off' || env.llmMaxOutputPrice === 0) return false
    return !env.provider || env.provider === 'antseed'
  },
  get runpodEndpoint() {
    return read('RUNPOD_ENDPOINT_ID')
  },
  /** Empty, the default, means requested snaps come from the curated set and no image model is called. */
  get snapImageModels(): string[] {
    return list(read('SNAP_IMAGE_MODELS') ?? '')
  },
  /** Most to pay for one generated snap. Zero, the default, means free sellers only. */
  get snapImageMaxUsd(): number {
    const cap = Number(read('SNAP_IMAGE_MAX_USD') ?? 0)
    return Number.isFinite(cap) && cap >= 0 ? cap : 0
  },

  get paymentsMode(): 'stub' | 'off' {
    const mode = read('PAYMENTS_MODE')?.toLowerCase()
    if (mode === 'stub') return 'stub'
    if (mode === 'off') return 'off'
    return isProduction ? 'off' : 'stub'
  },
}
