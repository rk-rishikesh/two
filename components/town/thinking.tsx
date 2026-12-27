'use client'

import { AudioLines, Brain, Brush, Coins, Cpu, Play, ShieldCheck, Sparkles, X, Zap, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import type { CSSProperties } from 'react'
import { Dialog, useOverlays } from '@/components/overlays'
import { useThinking, useThoughts } from '@/lib/client/data'
import type { ThoughtDto } from '@/lib/types'

const short = (model: string) => model.split('/').at(-1)!.replace(/-TEE$/, '')
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`
const count = (value: number) => value.toLocaleString('en-US')
/** These are small enough that two decimals would say nothing. */
const dollars = (usd: number) => (usd === 0 ? '$0' : usd < 0.000001 ? '<$0.000001' : `$${usd.toFixed(usd >= 1 ? 2 : usd >= 0.01 ? 4 : 6)}`)
const JOBS: Record<string, string> = { life: 'Town life', mystery: 'The Weekly Case', friendly: 'Conversation', friendlyMoment: 'Conversation', town: 'Town', people: 'New resident', safety: 'Safety check', look: 'Picture check', draw: 'New picture', voice: 'Voice note' }
const WHY: Record<string, string> = { rate_limited: 'was too busy', unavailable: 'did not answer', model_unavailable: 'was not there', timeout: 'took too long', empty: 'said nothing', budget: 'was over the daily limit', stopped: 'was stopped' }
const why = (error: string | null) => WHY[error ?? ''] ?? 'failed'

export function ThinkingButton() {
  const { open } = useOverlays()
  return (
    <button type="button" onClick={() => open({ kind: 'thinking' })} aria-label="Who is thinking?" className="glass relative grid size-11 place-items-center rounded-full">
      <Cpu aria-hidden className="size-5" />
    </button>
  )
}

/** One line under a scene or an answer: which model, how long, how much. */
export function ThoughtLine({ about, onOpen }: { about: { scene: string } | { question: string }; onOpen: () => void }) {
  const { data: thoughts } = useThoughts(about)
  const last = thoughts?.findLast(({ ok }) => ok)
  if (!thoughts || !last) return null
  const lost = thoughts.filter(({ ok }) => !ok)
  const cost = thoughts.some(({ usd }) => usd !== null) ? thoughts.reduce((total, { usd }) => total + (usd ?? 0), 0) : null
  const tokens = thoughts.reduce((total, { inputTokens, outputTokens }) => total + inputTokens + outputTokens, 0)
  return (
    <button type="button" onClick={onOpen} data-testid="thought-line" className="mb-2 flex w-full items-start gap-2 text-left text-xs leading-relaxed text-muted hover:text-fg">
      <Cpu aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <span>
        {last.stoodIn && lost.length > 0 && <span className="text-lit">{short(lost.at(-1)!.model)} {why(lost.at(-1)!.error)}, so another model took over. </span>}
        {short(last.model)} · {seconds(last.tookMs)} · {count(tokens)} tokens{cost !== null && ` · ${dollars(cost)}`}
      </span>
    </button>
  )
}

/** The machine room of the clock tower, open to everybody: what thinks for the town, how fast, and for how much. */
export function Thinking({ onClose }: { onClose: () => void }) {
  const { data, error } = useThinking()
  const { open } = useOverlays()
  const busiest = Math.max(1, ...(data?.models.map(({ calls }) => calls) ?? []))
  return (
    <Dialog label="Who is thinking?" onClose={onClose} size="full" className="overflow-clip bg-ink">
      <Image src="/media/town/engine.webp" alt="" fill loading="eager" sizes="(max-width: 1023px) 180vh, 100vw" className="object-cover" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#070a16] via-[#070a16]/55 to-[#070a16]/45" />
      <div className="scroll-area absolute inset-0">
        <div className="mx-auto flex min-h-full max-w-[96rem] flex-col gap-8 px-4 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)] lg:gap-10 lg:px-14 lg:pt-10 lg:pb-14">
          <header className="max-w-3xl pr-14 [text-shadow:0_2px_14px_black]">
            <h2 className="text-4xl leading-none font-extrabold tracking-tight lg:text-6xl">Who is thinking?</h2>
            {data && (
              <p className="mt-3 text-[0.9375rem] leading-relaxed text-white/85 lg:text-lg">
                {data.subnet ? `The residents think on Chutes, subnet ${data.subnet} of Bittensor.` : data.provider ? `The residents think through ${data.provider.replace(/^./, (letter) => letter.toUpperCase())}.` : 'No model is connected, so the residents keep to their routines.'} Every call is counted here. What was said is not kept with it.{data.hippius && ' New pictures are encrypted and kept with Hippius, subnet 75.'}
              </p>
            )}
          </header>
          {!data ? (
            <p role="status" className="text-xl font-bold">{error ? 'This didn’t load. Close it and try again.' : 'Counting…'}</p>
          ) : (
            <>
              <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:gap-14">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:flex-wrap sm:items-end sm:gap-x-10">
                  <Figure icon={Brain} name="Calls today" value={count(data.today.calls)} large />
                  <Figure icon={Sparkles} name="Tokens" value={count(data.today.tokens)} />
                  <Figure icon={Coins} name="Cost" value={dollars(data.today.usd)} />
                  <Figure icon={ShieldCheck} name="Saved by a second model" value={count(data.today.rescued)} />
                </dl>
                {data.budget && (
                  <section aria-label="Daily limits" className="min-w-0 flex-1 space-y-4 lg:max-w-xl lg:min-w-80">
                    <Power name="Town life" {...data.budget.town} />
                    <Power name="Everything" {...data.budget.all} />
                  </section>
                )}
              </div>

              <section aria-label="Models today">
                <h3 className="text-2xl font-extrabold tracking-tight [text-shadow:0_2px_10px_black]">Models today</h3>
                {data.models.length ? (
                  <ul className="scroll-area -mx-4 mt-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 lg:-mx-14 lg:px-14">
                    {data.models.map((model, index) => <Mind key={model.model} {...model} index={index} share={model.calls / busiest} />)}
                  </ul>
                ) : (
                  <p className="mt-2 text-white/75">Nobody has had to think yet today.</p>
                )}
              </section>

              {data.recent.length > 0 && (
                <section aria-label="The town, just now">
                  <h3 className="text-2xl font-extrabold tracking-tight">The town, just now</h3>
                  <ul className="mt-3 gap-x-12 lg:columns-2">
                    {data.recent.map((thought) => <Thought key={thought.id} thought={thought} onOpen={thought.scene && thought.ok ? () => open({ kind: 'scene', id: thought.scene! }) : undefined} />)}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className="hud absolute top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 z-10 grid size-11 place-items-center rounded-full lg:top-6 lg:right-6 lg:size-12">
        <X aria-hidden className="size-6" />
      </button>
    </Dialog>
  )
}

function Figure({ icon: Icon, name, value, large }: { icon: LucideIcon; name: string; value: string; large?: boolean }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-white/80">
        <Icon aria-hidden className="size-4 shrink-0 text-lit" /> {name}
      </dt>
      <dd className={`stat-number leading-none font-extrabold tracking-tight tabular-nums ${large ? 'text-6xl lg:text-8xl' : 'text-3xl lg:text-5xl'}`}>{value}</dd>
    </div>
  )
}

const CELLS = 24

/** A power bar. The lit cells are what the town still has for today. */
function Power({ name, spent, limit }: { name: string; spent: number; limit: number }) {
  const share = limit > 0 ? Math.min(100, (spent / limit) * 100) : 100
  const left = Math.ceil(((100 - share) / 100) * CELLS)
  const color = share > 85 ? '#ff5a4d' : share > 60 ? '#ffb53d' : '#5fe0b0'
  return (
    <div>
      <p className="flex items-baseline justify-between gap-4 [text-shadow:0_1px_8px_black]">
        <span className="flex items-center gap-1.5 font-bold"><Zap aria-hidden className="size-4" style={{ color }} fill="currentColor" /> {name}</span>
        <span className="text-sm text-white/80 tabular-nums">{dollars(spent)} of ${limit.toFixed(2)} used</span>
      </p>
      <div role="meter" aria-label={`${name}, share of the daily limit`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)} className="mt-2 flex -skew-x-12 gap-1 rounded-md border border-white/20 bg-black/55 p-1.5">
        {Array.from({ length: CELLS }, (_, cell) => <span key={cell} className="h-4 flex-1 rounded-[2px]" style={cell < left ? { background: color, boxShadow: `0 0 9px ${color}` } : { background: 'rgb(255 255 255 / 0.09)' }} />)}
      </div>
    </div>
  )
}

const HUES = ['#e9b44c', '#5fc9ff', '#ff8fc0', '#8fe08a', '#b79bff', '#ff9a5f']
/** From here on nobody would call it fast. */
const SLOW_MS = 15_000

/** One model, as a character with its own strengths. */
function Mind({ model, calls, failed, tookMs, tokens, usd, share, index }: { model: string; calls: number; failed: number; tookMs: number; tokens: number; usd: number; share: number; index: number }) {
  const color = HUES[index % HUES.length]
  const answered = calls ? (calls - failed) / calls : 0
  const Icon = /image|flux/i.test(model) ? Brush : /kokoro/i.test(model) ? AudioLines : Brain
  return (
    <li aria-label={short(model)} title={model} className="mind relative flex w-72 shrink-0 snap-start scroll-ml-4 flex-col rounded-3xl p-5 lg:w-80 lg:scroll-ml-14" style={{ '--hue': color } as CSSProperties}>
      <div className="flex items-center gap-3.5">
        <span className="orb grid size-14 shrink-0 place-items-center rounded-full">
          <Icon aria-hidden className="size-7" />
        </span>
        <p className="min-w-0 text-lg leading-tight font-extrabold break-words">{short(model)}</p>
      </div>
      <dl className="mt-5 space-y-3">
        <Strength name="Work done" value={`${count(calls)} ${calls === 1 ? 'call' : 'calls'}`} share={share} />
        <Strength name="Answered" value={failed ? `${Math.round(answered * 100)}%, ${count(failed)} failed` : `${Math.round(answered * 100)}%`} share={answered} />
        <Strength name="Speed" value={calls > failed ? seconds(tookMs) : '–'} share={calls > failed ? Math.max(0.04, 1 - tookMs / SLOW_MS) : 0} />
      </dl>
      <p className="mt-5 flex justify-between text-sm text-white/80 tabular-nums">
        <span>{tokens ? `${count(tokens)} tokens` : 'No tokens'}</span>
        <span className="font-bold text-white">{dollars(usd)}</span>
      </p>
    </li>
  )
}

function Strength({ name, value, share }: { name: string; value: string; share: number }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <dt className="text-white/75">{name}</dt>
        <dd className="font-bold tabular-nums">{value}</dd>
      </div>
      <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/50">
        <motion.div className="h-full rounded-full bg-[var(--hue)] shadow-[0_0_10px_var(--hue)]" initial={{ width: 0 }} animate={{ width: `${share * 100}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} />
      </div>
    </div>
  )
}

function Thought({ thought: { job, model, ok, error, stoodIn, tookMs, inputTokens, outputTokens, usd, at }, onOpen }: { thought: ThoughtDto; onOpen?: () => void }) {
  return (
    <li className="flex break-inside-avoid items-center gap-3.5 py-2.5 text-[0.9375rem]">
      <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${ok ? 'bg-[#5fe0b0] shadow-[0_0_10px_#5fe0b0]' : 'bg-snap shadow-[0_0_10px_var(--color-snap)]'}`} />
      <p className="min-w-0 flex-1 leading-snug">
        <span className="block"><span className="font-bold">{JOBS[job] ?? 'Other'}</span> <span className="text-white/80">{short(model)} {ok ? (stoodIn ? 'took over' : '') : why(error)}</span></span>
        <span className="text-sm text-white/65 tabular-nums">
          {new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, {seconds(tookMs)}
          {ok && `${inputTokens + outputTokens ? `, ${count(inputTokens + outputTokens)} tokens` : ''}${usd === null ? '' : `, ${dollars(usd)}`}`}
        </span>
      </p>
      {onOpen && <button type="button" onClick={onOpen} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/12 px-4 text-sm font-bold transition-colors hover:bg-lit hover:text-ink"><Play aria-hidden className="size-3.5" fill="currentColor" /> Scene</button>}
    </li>
  )
}
