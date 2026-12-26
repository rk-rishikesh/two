'use client'

import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { useSWRConfig } from 'swr'
import { ApiFailure, streamChat, type ChatInput } from '@/lib/client/api'
import { INBOX, ME, threadKey } from '@/lib/client/data'
import { useOverlays } from '@/components/overlays'
import { reached } from '@/lib/friendship'
import type { ChatEvent, MeDto, MessageDto, ThreadDto } from '@/lib/types'

export type Outgoing = { text: string; kind: 'text' | 'snap'; photo?: string }
export type Notice = { kind: 'refused' | 'stopped' | 'failed' | 'limit'; message: string; support: boolean; /** Not sent, and ready to go once there are messages left. */ held?: Outgoing }

type State = {
  busy: boolean
  /** Typed and sent, not yet accepted. More than one when they write faster than it goes. */
  outgoing: readonly Outgoing[]
  /** What has arrived of the reply. */
  reply: string
  /** They are saying it out loud. */
  recording: boolean
  /** The stored reply, once complete. It joins the thread when the typing effect catches up. */
  final: MessageDto | null
  notice: Notice | null
}
type Action =
  | { type: 'start'; outgoing: readonly Outgoing[] }
  | { type: 'queued'; outgoing: Outgoing }
  | { type: 'accepted' }
  | { type: 'delta'; text: string }
  | { type: 'recording' }
  | { type: 'final'; message: MessageDto }
  | { type: 'notice'; notice: Notice }
  | { type: 'reset' }

const IDLE: State = { busy: false, outgoing: [], reply: '', recording: false, final: null, notice: null }

function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'start':
      return { ...IDLE, busy: true, outgoing: action.outgoing }
    case 'queued':
      return { ...state, outgoing: [...state.outgoing, action.outgoing] }
    case 'accepted':
      return { ...state, outgoing: state.outgoing.slice(1) }
    case 'delta':
      return { ...state, reply: state.reply + action.text }
    case 'recording':
      return { ...state, recording: true }
    case 'final':
      return { ...state, final: action.message, reply: action.message.text ?? state.reply }
    case 'notice':
      return { ...IDLE, notice: action.notice }
    case 'reset':
      return IDLE
  }
}

/** What was written but still waiting when they walked away. It goes anyway, and the answer waits in the inbox. */
async function sendAll(slug: string, waiting: Outgoing[]) {
  for (const { text, kind } of waiting) {
    const gone = new AbortController()
    await streamChat({ slug, text, kind }, () => gone.abort(), gone.signal).catch(() => {})
  }
}

/**
 * Where the current exchange has got to. What the user sends next goes out at once, except while the
 * last one is still on its way or the reply is already on screen. Then it waits for that to finish.
 */
type Phase = 'idle' | 'sending' | 'waiting' | 'replying' | 'typed'

export function useChat(slug: string, name: string) {
  const { toast } = useOverlays()
  const { mutate } = useSWRConfig()
  const [state, dispatch] = useReducer(reduce, IDLE)
  /** Photos stay on the device, so only this tab can show them, and only until it closes. */
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const active = useRef<AbortController | null>(null)
  /** Named in the reply that is being typed out. Shown once it has been. */
  const introduced = useRef<string | null>(null)
  const phase = useRef<Phase>('idle')
  const queue = useRef<Outgoing[]>([])
  const landing = useRef<MessageDto | null>(null)
  /** A reply was called off. The server may have finished it all the same. */
  const cutOff = useRef(false)
  const news = useCallback((): Partial<ThreadDto> => (introduced.current ? { introduction: introduced.current } : {}), [])

  const append = useCallback(
    (message: MessageDto, change?: Partial<ThreadDto>) =>
      mutate<ThreadDto>(
        threadKey(slug),
        (thread) => {
          if (!thread || thread.messages.some((item) => item.id === message.id)) return thread
          return { ...thread, ...change, messages: [...thread.messages, message] }
        },
        // Sent before the chat had loaded: writing here called that request off, so it has to be asked for again.
        { revalidate: (thread) => thread === undefined },
      ),
    [mutate, slug],
  )

  /** Called when the typing effect has shown everything, or when there is no more time for it. */
  const settle = useCallback(() => {
    const message = landing.current
    if (!message) return
    landing.current = null
    phase.current = 'idle'
    void append(message, news())
    dispatch({ type: 'reset' })
    void mutate(INBOX)
    if (cutOff.current) void mutate(threadKey(slug))
    cutOff.current = false
  }, [append, mutate, news, slug])

  const again = useRef<(next: Outgoing) => void>(() => {})
  const run = useCallback(
    async (input: ChatInput, outgoing: Outgoing | null) => {
      if (phase.current === 'waiting') cutOff.current = true
      settle()
      active.current?.abort()
      const controller = new AbortController()
      active.current = controller
      phase.current = outgoing ? 'sending' : 'waiting'
      dispatch({ type: 'start', outgoing: outgoing ? [outgoing, ...queue.current] : queue.current })

      /** Sends what was written in the meantime. False when there is nothing. */
      const goOn = () => {
        const next = queue.current.shift()
        if (!next) return false
        again.current(next)
        return true
      }
      const fail = (notice: Notice) => {
        const accepted = phase.current !== 'sending'
        phase.current = 'idle'
        if (accepted && goOn()) return
        queue.current = []
        // One more text was only ever a maybe.
        dispatch('more' in input ? { type: 'reset' } : { type: 'notice', notice })
      }

      const onEvent = (event: ChatEvent) => {
        if (controller.signal.aborted) return
        switch (event.type) {
          case 'ack':
            if (outgoing?.photo) setPhotos((current) => ({ ...current, [event.message.id]: outgoing.photo! }))
            void append(event.message, { streak: event.streak, level: event.level })
            if (event.closer) toast(reached(event.level, name))
            phase.current = 'waiting'
            dispatch({ type: 'accepted' })
            if (event.allowance) void mutate<MeDto>(ME, (me) => me && { ...me, allowance: event.allowance! }, { revalidate: false })
            goOn()
            break
          case 'delta':
          case 'recording':
            phase.current = 'replying'
            dispatch(event)
            break
          case 'done':
            if (event.introduction) introduced.current = event.introduction
            // Nothing to type out: it lands whole.
            if (event.message.voice) {
              landing.current = event.message
              settle()
              goOn()
              break
            }
            landing.current = event.message
            phase.current = 'typed'
            dispatch({ type: 'final', message: event.message })
            goOn()
            break
          case 'blocked':
            fail({ kind: event.by === 'user' ? 'refused' : 'stopped', message: event.message, support: event.support })
            if (event.locked) void mutate(ME)
            break
          case 'error':
            fail({ kind: 'failed', message: event.message, support: false })
            break
        }
      }

      try {
        await streamChat(input, onEvent, controller.signal)
      } catch (error) {
        if (controller.signal.aborted) return
        const message = error instanceof ApiFailure ? error.message : 'That didn’t go through.'
        if (error instanceof ApiFailure && error.code === 'daily_limit') {
          fail({ kind: 'limit', message, support: false, held: outgoing ?? undefined })
          return void mutate(ME)
        }
        fail({ kind: 'failed', message, support: false })
        // It may have been accepted before the connection dropped.
        void mutate(threadKey(slug))
      }
    },
    [append, mutate, settle, slug, name, toast],
  )
  useEffect(() => {
    again.current = (next) => void run({ slug, text: next.text, kind: next.kind }, next)
  }, [run, slug])

  const send = useCallback(
    (outgoing: Outgoing) => {
      if (phase.current === 'sending' || phase.current === 'replying') {
        queue.current.push(outgoing)
        dispatch({ type: 'queued', outgoing })
        return
      }
      void run({ slug, text: outgoing.text, kind: outgoing.kind }, outgoing)
    },
    [run, slug],
  )
  const retry = useCallback(() => run({ slug, retry: true }, null), [run, slug])
  /** The user is quiet. They may have one more thing to say. */
  const more = useCallback(() => run({ slug, more: true }, null), [run, slug])

  /** Walking away does not stop the reply. The server finishes it and leaves it in the inbox. */
  const leave = useCallback(() => {
    active.current?.abort()
    active.current = null
    phase.current = 'idle'
    landing.current = null
    cutOff.current = false
    dispatch({ type: 'reset' })
    void sendAll(slug, queue.current.splice(0))
  }, [slug])

  return { ...state, photos, send, retry, more, settle, leave }
}
