'use client'

import { Cpu } from 'lucide-react'
import { useOverlays } from '@/components/overlays'
import { Desk } from '@/components/town/desk'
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

/** The books, open to everybody: what thinks for the town, how fast, and for how much. */
export function Thinking({ onClose }: { onClose: () => void }) {
  const { data, error } = useThinking()
  const { open } = useOverlays()
  return (
    <Desk label="Who is thinking?" onClose={onClose}>
      <div className="ledger mx-2.5 rounded-sm py-6 pr-4 pl-10 text-[1.0625rem] sm:pr-8 sm:pl-14 lg:py-9">
        <h2 className="font-head text-4xl leading-tight font-black lg:text-5xl">Who is thinking?</h2>
        {!data ? (
          <p role="status" className="mt-4 text-muted">{error ? 'This didn’t load. Close it and try again.' : 'Counting…'}</p>
        ) : (
          <>
            <p className="mt-1 leading-relaxed text-muted">
              {data.subnet ? `The residents think on Chutes, subnet ${data.subnet} of Bittensor.` : data.provider ? `The residents think through ${data.provider.replace(/^./, (letter) => letter.toUpperCase())}.` : 'No model is connected, so the residents keep to their routines.'} Every call is counted here. What was said is not kept with it.{data.hippius && ' New pictures are encrypted and kept with Hippius, subnet 75.'}
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-y-4 border-double border-current py-4 sm:grid-cols-4">
              <Figure name="Calls today" value={count(data.today.calls)} />
              <Figure name="Tokens" value={count(data.today.tokens)} />
              <Figure name="Cost" value={dollars(data.today.usd)} />
              <Figure name="Saved by a second model" value={count(data.today.rescued)} />
            </dl>
            {data.budget && (
              <section className="mt-7">
                <h3 className="font-head text-2xl font-extrabold">Daily limits</h3>
                <Limit name="Town life" {...data.budget.town} />
                <Limit name="Everything" {...data.budget.all} />
              </section>
            )}
            <section className="mt-7">
              <h3 className="font-head text-2xl font-extrabold">Models today</h3>
              {data.models.length ? (
                <div className="scroll-area mt-2 overflow-x-auto">
                  <table className="w-full text-left text-sm whitespace-nowrap tabular-nums">
                    <thead className="text-muted">
                      <tr className="border-b border-line">
                        {['Model', 'Calls', 'Failed', 'Usual time', 'Tokens', 'Cost'].map((title, index) => <th key={title} scope="col" className={`py-2 font-medium ${index ? 'pl-4 text-right' : ''}`}>{title}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {data.models.map(({ model, calls, failed, tookMs, tokens, usd }) => (
                        <tr key={model} className="border-b border-line">
                          <th scope="row" title={model} className="py-2.5 font-semibold">{short(model)}</th>
                          {[count(calls), count(failed), calls > failed ? seconds(tookMs) : '–', tokens ? count(tokens) : '–', dollars(usd)].map((value, index) => <td key={index} className="pl-4 text-right">{value}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-2 text-muted">Nobody has had to think yet today.</p>
              )}
            </section>
            {data.recent.length > 0 && (
              <section className="mt-7">
                <h3 className="font-head text-2xl font-extrabold">The town, just now</h3>
                <ul className="mt-1 divide-y divide-line">
                  {data.recent.map((thought) => <Thought key={thought.id} thought={thought} onOpen={thought.scene && thought.ok ? () => open({ kind: 'scene', id: thought.scene! }) : undefined} />)}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </Desk>
  )
}

function Figure({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-sm text-muted">{name}</dt>
      <dd className="font-hand text-4xl leading-none font-bold text-[#1f356f] tabular-nums">{value}</dd>
    </div>
  )
}

function Limit({ name, spent, limit }: { name: string; spent: number; limit: number }) {
  const share = limit > 0 ? Math.min(100, (spent / limit) * 100) : 100
  return (
    <div className="mt-3">
      <p className="flex justify-between text-sm">
        <span>{name}</span>
        <span className="text-muted tabular-nums">{dollars(spent)} of ${limit.toFixed(2)}</span>
      </p>
      <div role="meter" aria-label={`${name}, share of the daily limit`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)} className="mt-1.5 h-2.5 overflow-hidden border border-current/40">
        <div className="h-full bg-lit" style={{ width: `${share}%` }} />
      </div>
    </div>
  )
}

function Thought({ thought: { job, model, ok, error, stoodIn, tookMs, inputTokens, outputTokens, usd, at }, onOpen }: { thought: ThoughtDto; onOpen?: () => void }) {
  return (
    <li className="flex items-center gap-3 py-2.5 text-sm">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${ok ? 'bg-[#4c7f45]' : 'bg-snap'}`} />
      <p className="min-w-0 flex-1 leading-snug">
        <span className="block"><span className="font-semibold">{short(model)}</span> {ok ? (stoodIn ? 'took over' : '') : why(error)}</span>
        <span className="text-muted tabular-nums">
          {JOBS[job] ?? 'Other'} · {new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · {seconds(tookMs)}
          {ok && `${inputTokens + outputTokens ? ` · ${count(inputTokens + outputTokens)} tokens` : ''}${usd === null ? '' : ` · ${dollars(usd)}`}`}
        </span>
      </p>
      {onOpen && <button type="button" onClick={onOpen} className="press shrink-0 text-sm">Scene</button>}
    </li>
  )
}
