import { after } from 'next/server'
import { z } from 'zod'
import { addMore, answer, receive, resume, type Turn } from '@/lib/chat'
import { readBody, route } from '@/lib/http'
import { byokSchema } from '@/lib/llm'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireAdult } from '@/lib/session'
import type { ChatEvent } from '@/lib/types'

/** The longest reply, plus the longest wait for a voice. */
export const maxDuration = 70

const slug = z.string().max(40)
const body = z.union([
  z.object({ slug, text: z.string().trim().min(1).max(1000), byok: byokSchema.optional() }),
  z.object({ slug, retry: z.literal(true), byok: byokSchema.optional() }),
  /** The user is quiet, and they may have one more thing to say. */
  z.object({ slug, more: z.literal(true), byok: byokSchema.optional() }),
])

/**
 * The one door to every model. Streams server-sent events: ack, delta…, then done, blocked or
 * error. Closing the tab does not cancel the reply; it waits in the inbox instead.
 */
export const POST = route(async (request: Request) => {
  const user = await requireAdult()
  const input = await readBody(request, body)
  await enforceLimit(LIMITS.chat, user.id)
  await enforceLimit(LIMITS.chatDaily, user.id)

  let turn: Turn | null = null
  let opening: ChatEvent | null = null
  if ('more' in input) {
    turn = await addMore(user, input.slug)
  } else if ('retry' in input) {
    turn = await resume(user, input.slug)
  } else {
    const received = await receive(user, input.slug, { text: input.text, ownKey: input.byok !== undefined })
    if ('blocked' in received) opening = received.blocked
    else ({ turn, ack: opening } = received)
  }

  const encoder = new TextEncoder()
  let watching = true
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const stream = new ReadableStream<Uint8Array>({
    start: (value) => void (controller = value),
    cancel: () => void (watching = false),
  })
  request.signal.addEventListener('abort', () => (watching = false), { once: true })
  const emit = (event: ChatEvent) => {
    if (watching) controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
  }
  const finish = () => {
    if (watching) controller.close()
    watching = false
  }

  if (opening) emit(opening)
  if (turn) {
    const work = answer(turn, { byok: input.byok, emit, isWatching: () => watching }).finally(finish)
    after(() => work)
  } else {
    finish()
  }
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
})
