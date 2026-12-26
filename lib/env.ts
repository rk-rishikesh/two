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

const HIPPIUS = ['HIPPIUS_BUCKET', 'HIPPIUS_ACCESS_KEY', 'HIPPIUS_SECRET_KEY', 'MEDIA_KEY']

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

  /** What the operator wrote. `provider` is what comes of it. */
  get llmProvider() {
    return read('LLM_PROVIDER')?.toLowerCase()
  },
  get provider(): string | undefined {
    return env.llmProvider ?? (env.chutesApiKey ? 'chutes' : undefined)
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
  get safetyModel() {
    return read('SAFETY_MODEL')
  },
  /** Residents living their own lives. */
  get townLife(): boolean {
    return read('TOWN_LIFE')?.toLowerCase() !== 'off'
  },
  /** Replies said out loud. On with Chutes, unless turned off. */
  get voiceNotes(): boolean {
    return env.provider === 'chutes' && Boolean(env.chutesApiKey) && read('VOICE_NOTES')?.toLowerCase() !== 'off'
  },
  /** Pictures drawn for the moment. On with Chutes, unless turned off. Without them, people send the ones that come with the app. */
  get newPictures(): boolean {
    return env.provider === 'chutes' && Boolean(env.chutesApiKey) && read('NEW_PICTURES')?.toLowerCase() !== 'off'
  },
  /** Where drawn pictures are kept, and what they are encrypted with. Without it they stay on this server's disk. */
  get hippius(): { bucket: { name: string; accessKey: string; secretKey: string }; mediaKey: string } | undefined {
    const [name, accessKey, secretKey, mediaKey] = HIPPIUS.map(read)
    return name && accessKey && secretKey && mediaKey && !env.hippiusProblem ? { bucket: { name, accessKey, secretKey }, mediaKey } : undefined
  },
  /** What is wrong with the settings, for whoever runs the server. Undefined when they are right, or when Hippius is not wanted. */
  get hippiusProblem(): string | undefined {
    const [name, accessKey, secretKey, mediaKey] = HIPPIUS.map(read)
    if (!name && !accessKey && !secretKey) return undefined
    const missing = HIPPIUS.filter((setting) => !read(setting))
    if (missing.length) return `${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not set.`
    if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(name!)) return 'HIPPIUS_BUCKET is not a bucket name. Those are 3 to 63 small letters, digits and dashes, without spaces.'
    if (mediaKey!.length < 32) return 'MEDIA_KEY must be at least 32 random characters.'
    return undefined
  },
  get runpodEndpoint() {
    return read('RUNPOD_ENDPOINT_ID')
  },
  get paymentsMode(): 'stub' | 'off' {
    const mode = read('PAYMENTS_MODE')?.toLowerCase()
    if (mode === 'stub') return 'stub'
    if (mode === 'off') return 'off'
    return isProduction ? 'off' : 'stub'
  },
}
