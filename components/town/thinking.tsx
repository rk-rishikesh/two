'use client'

import { Brain, Coins, Cpu, Hammer, MessageCircle, Play, ShieldCheck, X, Zap, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import { useState } from 'react'
import { Dialog, useOverlays } from '@/components/overlays'
import { useThinking, useThoughts } from '@/lib/client/data'
import type { ThinkingDto, ThoughtDto } from '@/lib/types'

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
    <button type="button" onClick={() => open({ kind: 'thinking' })} aria-label="The Clockwork" className="glass relative grid size-11 place-items-center rounded-full">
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

/** Every model is somebody. The first that fits; a stranger is the Traveller. */
const MINDS = [
  { is: /deepseek/i, look: 'talker', name: 'The Storyteller', does: 'Talks for the whole town: chats, scenes and the Weekly Case.', color: '#7a9672' },
  { is: /gemma.*26b/i, look: 'runner', name: 'The Messenger', does: 'On the go all day, so the residents have a day of their own.', color: '#5b7d9c' },
  { is: /gemma/i, look: 'inspector', name: 'The Inspector', does: 'Looks at every picture first, and steps in when somebody is out.', color: '#c06a52' },
  { is: /z-image/i, look: 'painter', name: 'The Painter', does: 'Makes up the pictures the residents post and send.', color: '#6d9488' },
  { is: /flux/i, look: 'sketcher', name: 'The Sketcher', does: 'Picks up a pencil when the Painter is busy.', color: '#5f7fa0' },
  { is: /kokoro/i, look: 'singer', name: 'The Voice', does: 'Says it out loud. Every voice note is theirs.', color: '#b8736d' },
  { is: /qwen.*image/i, look: 'snapper', name: 'The Photographer', does: 'Knows every face in town, so the photos are always of the same person.', color: '#8a6f9c' },
  { is: /qwen/i, look: 'keeper', name: 'The Lookout', does: 'A second pair of eyes on every picture.', color: '#c4923a' },
  { is: /./, look: 'traveller', name: 'The Traveller', does: 'Was passing through and lent a hand.', color: '#a5835a' },
] as const
const mindOf = (model: string) => MINDS.find(({ is }) => is.test(model)) ?? MINDS[MINDS.length - 1]
/** From here on nobody would call it fast. */
const SLOW_MS = 15_000

/** Out on the green, open to everybody: who thinks for the town, how well, and for how much. */
export function Thinking({ onClose }: { onClose: () => void }) {
  const { data, error } = useThinking()
  const { open } = useOverlays()
  const [picked, setPicked] = useState<string | null>(null)
  const model = data?.models.find((one) => one.model === picked) ?? data?.models[0]
  const mind = model && mindOf(model.model)
  const most = (key: 'calls' | 'tokens') => Math.max(1, ...(data?.models.map((one) => one[key]) ?? []))
  return (
    <Dialog label="The Clockwork" onClose={onClose} size="full" className="daylight overflow-clip">
      <div className="scroll-area absolute inset-0">
       <div className="relative min-h-full lg:h-full lg:min-h-[44rem]">
        <Image src="/media/minds/green.webp" alt="" fill loading="eager" sizes="(max-width: 1023px) 1050px, 100vw" className="object-cover object-bottom max-lg:!h-[37rem]" />
        <div aria-hidden className="daylight-wash absolute inset-0" />
        <div className="relative mx-auto min-h-full max-w-[100rem] px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)] lg:grid lg:h-full lg:grid-cols-[23rem_minmax(0,1fr)_23rem] lg:gap-x-6 lg:py-8 lg:pr-12 lg:pl-32">
          {!data || !model || !mind ? (
            <div className="pt-1 lg:col-span-3">
              <h2 className="text-lg font-bold">The Clockwork</h2>
              <p role="status" className="mt-24 text-3xl font-extrabold">{error ? 'This didn’t load. Close it and try again.' : data ? 'Nobody has had to think yet today.' : 'Fetching everybody…'}</p>
              {data && <Where data={data} />}
            </div>
          ) : (
            <>
              <ul aria-label="Everybody who thought today" className="scroll-area z-10 -mx-5 flex gap-2.5 overflow-x-auto px-5 pt-12 pb-1 max-lg:relative lg:absolute lg:inset-y-0 lg:left-8 lg:mx-0 lg:flex-col lg:justify-center lg:gap-3 lg:p-1">
                {data.models.map((one) => {
                  const { look, name, color } = mindOf(one.model)
                  const isOn = one === model
                  return (
                    <li key={one.model} className="shrink-0">
                      <button type="button" onClick={() => setPicked(one.model)} aria-pressed={isOn} aria-label={`${name}, ${short(one.model)}`} title={name} className="relative block size-14 overflow-hidden rounded-full border-[3px] bg-[#e4dcc6] transition-transform hover:scale-105" style={{ borderColor: isOn ? color : '#fffaf0' }}>
                        <Image src={`/media/minds/${look}-face.webp`} alt="" fill sizes="56px" className="object-cover" />
                      </button>
                    </li>
                  )
                })}
              </ul>

              <section aria-label={mind.name} className="contents">
                <div className="relative z-10 flex flex-col max-lg:pointer-events-none lg:col-start-1 lg:row-start-1">
                  <h2 className="text-sm font-bold text-muted max-lg:absolute max-lg:-top-[6.6rem] lg:text-base">The Clockwork</h2>
                  <motion.div key={model.model} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35 }} className="mt-4 max-lg:min-h-[28rem] lg:mt-3">
                    <h3 className="text-[2.5rem] leading-[0.95] font-extrabold tracking-tight lg:text-6xl">{mind.name}</h3>
                    <p className="mt-2 font-bold break-words max-lg:text-[0.9375rem]" style={{ color: `color-mix(in srgb, ${mind.color} 62%, #1c2a2d)` }}>{short(model.model)}</p>
                    <p className="mt-3 max-w-72 leading-snug max-lg:mt-5 max-lg:max-w-32 max-lg:font-medium">{mind.does}</p>
                  </motion.div>
                  <dl className="mt-5 flex gap-7">
                    <Figure icon={Brain} color={mind.color} name={model.calls === 1 ? 'Call today' : 'Calls today'} value={count(model.calls)} />
                    <Figure icon={Coins} color="#c4923a" name="Cost" value={dollars(model.usd)} />
                  </dl>
                  <dl className="mt-6 space-y-3.5">
                    <Bar icon={Hammer} name="Work done" value={`${Math.round((model.calls / Math.max(1, data.today.calls)) * 100)}% of the town`} share={model.calls / most('calls')} color={mind.color} />
                    <Bar icon={ShieldCheck} name="Answered" value={model.failed ? `${count(model.failed)} missed` : 'every time'} share={(model.calls - model.failed) / Math.max(1, model.calls)} color={mind.color} />
                    <Bar icon={Zap} name="Speed" value={model.calls > model.failed ? seconds(model.tookMs) : '–'} share={model.calls > model.failed ? Math.max(0.05, 1 - model.tookMs / SLOW_MS) : 0} color={mind.color} />
                    {model.tokens > 0 && <Bar icon={MessageCircle} name="Tokens" value={count(model.tokens)} share={model.tokens / most('tokens')} color={mind.color} />}
                  </dl>
                  <Day hours={model.hours} color={mind.color} />
                </div>

                <div className="pointer-events-none absolute top-[13.5rem] right-2 h-[22.5rem] w-56 lg:relative lg:top-auto lg:right-auto lg:col-start-2 lg:row-start-1 lg:h-full lg:w-auto">
                  <div aria-hidden className="absolute bottom-0 left-1/2 h-6 w-52 -translate-x-1/2 rounded-[50%] bg-[#4c5f43]/30 lg:bottom-[2%] lg:h-10 lg:w-96" />
                  <motion.div key={model.model} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 190, damping: 20 }} className="absolute inset-0 lg:bottom-[4%]">
                    <Image src={`/media/minds/${mind.look}.webp`} alt="" fill loading="eager" sizes="(max-width: 1023px) 60vw, 45vw" className="object-contain object-bottom" />
                  </motion.div>
                </div>
              </section>

              <div className="relative z-10 mt-9 flex flex-col lg:col-start-3 lg:row-start-1 lg:mt-0">
                <section aria-label="What they worked on" className="lg:pr-4">
                  <h3 className="text-2xl font-extrabold tracking-tight">Busy with</h3>
                  <dl className="mt-3.5 space-y-3">
                    {model.jobs.slice(0, 5).map(({ job, calls }) => <Thin key={job} name={JOBS[job] ?? 'Other'} value={count(calls)} share={calls / model.jobs[0].calls} color={mind.color} />)}
                  </dl>
                </section>
                <section aria-label="The whole town today" className="mt-7 lg:pr-4">
                  <h3 className="text-2xl font-extrabold tracking-tight">The town today</h3>
                  <p className="mt-1 text-sm text-muted tabular-nums">{count(data.today.calls)} calls, {count(data.today.tokens)} tokens, {dollars(data.today.usd)}{data.today.rescued > 0 && `. A second model stepped in ${data.today.rescued === 1 ? 'once' : `${count(data.today.rescued)} times`}`}.</p>
                  {data.budget && (
                    <div className="mt-3.5 space-y-3">
                      <Limit name="Town life" {...data.budget.town} />
                      <Limit name="Everything" {...data.budget.all} />
                    </div>
                  )}
                </section>
                {data.recent.length > 0 && (
                  <section aria-label="The town, just now" className="mt-7">
                    <h3 className="text-2xl font-extrabold tracking-tight">Just now</h3>
                    <ul className="mt-2 space-y-1">
                      {data.recent.slice(0, 3).map((thought) => <Thought key={thought.id} thought={thought} onOpen={thought.scene && thought.ok ? () => open({ kind: 'scene', id: thought.scene! }) : undefined} />)}
                    </ul>
                  </section>
                )}
                <Where data={data} />
              </div>
            </>
          )}
        </div>
       </div>
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className="absolute top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 z-20 grid size-11 place-items-center rounded-full bg-[#fffaf0] text-[#2c3b3f] transition-colors hover:bg-white lg:top-6 lg:right-6">
        <X aria-hidden className="size-6" />
      </button>
    </Dialog>
  )
}

const Where = ({ data }: { data: ThinkingDto }) => (
  <p className="mt-6 text-sm leading-relaxed text-muted lg:mt-auto lg:pt-5">
    {data.subnet ? `The residents think on Chutes, subnet ${data.subnet} of Bittensor.` : data.provider ? `The residents think through ${data.provider.replace(/^./, (letter) => letter.toUpperCase())}.` : 'No model is connected, so the residents keep to their routines.'}{data.hippius && ' New pictures are encrypted and kept with Hippius, subnet 75.'} What was said is never counted here.
  </p>
)

function Badge({ icon: Icon, color, small }: { icon: LucideIcon; color: string; small?: boolean }) {
  return <span aria-hidden className={`grid shrink-0 place-items-center text-[#fffaf0] ${small ? 'size-10 rounded-xl' : 'size-12 rounded-2xl'}`} style={{ background: color }}><Icon className={small ? 'size-5' : 'size-6'} /></span>
}

function Figure({ icon, color, name, value }: { icon: LucideIcon; color: string; name: string; value: string }) {
  return (
    <div className="flex items-center gap-3">
      <Badge icon={icon} color={color} />
      <div className="flex flex-col-reverse">
        <dt className="text-sm text-muted">{name}</dt>
        <dd className="text-2xl leading-tight font-extrabold tabular-nums">{value}</dd>
      </div>
    </div>
  )
}

/** Painted blocks, a filled one for each part of the whole. */
function Blocks({ share, color, cells, className }: { share: number; color: string; cells: number; className: string }) {
  const full = share > 0 ? share >= 1 ? cells : Math.min(cells - 1, Math.max(1, Math.round(share * cells))) : 0
  return (
    <span aria-hidden className={`flex gap-[3px] ${className}`}>
      {Array.from({ length: cells }, (_, cell) => <span key={cell} className="flex-1 rounded-[2px] transition-colors duration-300" style={{ background: cell < full ? color : 'rgb(44 59 63 / 0.14)', transitionDelay: `${cell * 12}ms` }} />)}
    </span>
  )
}

function Bar({ icon, name, value, share, color }: { icon: LucideIcon; name: string; value: string; share: number; color: string }) {
  return (
    <div className="flex items-center gap-3">
      <Badge icon={icon} color={color} small />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3 leading-tight">
          <dt className="font-bold">{name}</dt>
          <dd className="text-sm text-muted tabular-nums">{value}</dd>
        </div>
        <Blocks share={share} color={color} cells={20} className="mt-1.5 h-3.5" />
      </div>
    </div>
  )
}

function Thin({ name, value, share, color }: { name: string; value: string; share: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between gap-3 text-[0.9375rem] leading-tight">
        <dt className="font-semibold">{name}</dt>
        <dd className="font-bold tabular-nums">{value}</dd>
      </div>
      <Blocks share={share} color={color} cells={40} className="mt-1.5 h-2" />
    </div>
  )
}

/** What the town still has for today. */
function Limit({ name, spent, limit }: { name: string; spent: number; limit: number }) {
  const share = limit > 0 ? Math.min(1, spent / limit) : 1
  return (
    <div role="meter" aria-label={`${name}, share of the daily limit`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
      <p className="flex justify-between gap-3 text-[0.9375rem] leading-tight">
        <span className="font-semibold">{name}</span>
        <span className="text-sm text-muted tabular-nums">${spent.toFixed(2)} of ${limit.toFixed(2)}</span>
      </p>
      <Blocks share={share} color={share > 0.85 ? '#b5493a' : share > 0.6 ? '#c4923a' : '#7a9672'} cells={40} className="mt-1.5 h-2" />
    </div>
  )
}

const WIDE = 320
const HIGH = 64

/** Calls in each hour of the day so far. */
function Day({ hours, color }: { hours: number[]; color: string }) {
  if (hours.length < 2) return null
  const top = Math.max(1, ...hours)
  const points = hours.map((calls, hour) => [(hour / (hours.length - 1)) * WIDE, HIGH - 4 - (calls / top) * (HIGH - 12)] as const)
  const line = points.map(([x, y], index) => {
    if (!index) return `M${x},${y}`
    const [before, height] = points[index - 1]
    const middle = (before + x) / 2
    return `C${middle},${height} ${middle},${y} ${x},${y}`
  }).join(' ')
  const start = new Date()
  start.setUTCHours(0, 0, 0, 0)
  return (
    <figure className="mt-6 lg:mt-auto lg:pt-5">
      <figcaption className="flex justify-between text-sm"><span className="font-bold">Hour by hour</span><span className="text-muted tabular-nums">{count(top)} in the busiest</span></figcaption>
      <svg role="img" aria-label={`Calls in each hour today: ${hours.join(', ')}`} viewBox={`0 0 ${WIDE} ${HIGH}`} preserveAspectRatio="none" className="mt-2 h-16 w-full overflow-visible">
        <path d={`${line} L${WIDE},${HIGH} L0,${HIGH} Z`} fill={color} opacity={0.28} />
        <path d={line} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <p aria-hidden className="mt-1 flex justify-between text-xs text-muted"><span>{start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span><span>Now</span></p>
    </figure>
  )
}

function Thought({ thought: { job, model, ok, error, stoodIn, tookMs, at }, onOpen }: { thought: ThoughtDto; onOpen?: () => void }) {
  const mind = mindOf(model)
  return (
    <li className="flex min-h-12 items-center gap-3">
      <span aria-hidden className="relative size-9 shrink-0 overflow-hidden rounded-full bg-[#e4dcc6]"><Image src={`/media/minds/${mind.look}-face.webp`} alt="" fill sizes="36px" className="object-cover" /></span>
      <p className="min-w-0 flex-1 text-sm leading-snug">
        <span className="font-bold">{mind.name}</span> {ok ? (stoodIn ? 'stepped in' : 'answered') : why(error)}
        <span className="block text-muted tabular-nums">{JOBS[job] ?? 'Other'}, {new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, {seconds(tookMs)}</span>
      </p>
      {onOpen && <button type="button" onClick={onOpen} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#2c3b3f] px-4 text-sm font-bold text-[#fffaf0] transition-colors hover:bg-[#41555a]"><Play aria-hidden className="size-3.5" fill="currentColor" /> Scene</button>}
    </li>
  )
}
