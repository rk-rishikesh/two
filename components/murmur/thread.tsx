'use client'

import { ArrowUp, Flag, Trash2, Volume2, X } from 'lucide-react'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { Face, useCast, useNameOf } from '@/components/murmur/faces'
import { Poll } from '@/components/murmur/poll'
import { ByLine, HeartButton, type OnHeart } from '@/components/murmur/post'
import { Dialog, useOverlays } from '@/components/overlays'
import { isPrivate } from '@/components/ui/avatar'
import { SupportCard } from '@/components/ui/support-card'
import { ApiFailure } from '@/lib/client/api'
import { ME, useRefresh, useThreadPage, useTown } from '@/lib/client/data'
import type { PostDto } from '@/lib/types'

/** Nobody has to answer. After this it no longer looks as if somebody will. */
const ANSWER_MS = 40_000
const FAILED = 'That didn’t go through. Try again.'

/** Everything that was said to one post, and room to say something back. */
export function Thread({ id, onClose }: { id: string; onClose: () => void }) {
  /** What they said last, while an answer may be on its way. */
  const [waiting, setWaiting] = useState<string | null>(null)
  const { page, error, retry, heart, say, takeBack, report } = useThreadPage(id, waiting !== null)
  const { town } = useTown()
  const { open, toast } = useOverlays()
  const { mutate } = useRefresh()
  const nameOf = useNameOf()
  const [to, setTo] = useState<PostDto | null>(null)
  const [notice, setNotice] = useState<{ message: string; support: boolean } | null>(null)
  const area = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const answered = waiting !== null && page?.replies.some((reply) => reply.to === waiting)
  if (answered) setWaiting(null)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setWaiting(null), ANSWER_MS)
    return () => clearTimeout(timer)
  }, [waiting])
  const count = page?.replies.length ?? 0
  const spoke = useRef(false)
  useEffect(() => {
    // Only follows along once they are part of it.
    if (spoke.current) area.current?.scrollTo({ top: area.current.scrollHeight, behavior: 'smooth' })
  }, [count, waiting])

  const onHeart: OnHeart = (post, on) => heart(post, on)
  const send = async (text: string) => {
    setNotice(null)
    try {
      const reply = await say(text, to?.id)
      if ('blocked' in reply) {
        setNotice({ message: reply.blocked.message, support: reply.blocked.support })
        if (reply.blocked.locked) await mutate(ME)
        return false
      }
      spoke.current = true
      setWaiting(reply.id)
      setTo(null)
      return true
    } catch (error) {
      setNotice({ message: error instanceof ApiFailure ? error.message : FAILED, support: false })
      return false
    }
  }
  const post = page?.post
  const [face] = useCast()(post?.slug ? [post.slug] : [])
  const twist = post?.kind === 'twist' && town?.twist?.day === post.day ? town.twist : null
  return (
    <Dialog label={post ? `Post by ${nameOf(post)}` : 'Post'} onClose={onClose} className="flex flex-col bg-ink/75 backdrop-blur-2xl">
      <div ref={area} className="scroll-area min-h-0 flex-1">
        {!page || !post ? (
          <div className="px-8 pt-16 text-center text-muted">
            {error ? (
              <>
                <p>{error instanceof ApiFailure ? error.message : 'This didn’t load.'}</p>
                <button type="button" onClick={retry} className="btn btn-quiet mt-4">Try again</button>
              </>
            ) : (
              <p className="animate-breathe">One moment…</p>
            )}
          </div>
        ) : (
          <>
            <article className={`relative px-5 ${face ? 'pt-44' : 'post-aloud pt-6'} pb-1.5`}>
              {face && (
                <span aria-hidden className="absolute inset-x-0 top-0 h-80 [mask-image:linear-gradient(black_30%,transparent)]">
                  <Image src={face.teaserUrl} unoptimized={isPrivate(face.teaserUrl)} alt="" fill loading="eager" sizes="(max-width: 1023px) 100vw, 460px" className="object-cover object-[50%_18%] brightness-75" />
                </span>
              )}
              <div className="relative">
              <div className="flex items-center gap-3">
                {!face && <Face post={post} size={48} />}
                <ByLine post={post} at={page.at} />
              </div>
              {twist && <h3 className="mt-3 text-2xl leading-tight font-extrabold text-balance">{twist.title}</h3>}
              <p className="mt-2 text-[1.375rem] leading-snug font-semibold text-pretty [text-shadow:0_1px_10px_black]">{post.text}</p>
              {post.photo && (
                <span className="relative mt-3 block aspect-[4/5] overflow-hidden rounded-2xl bg-raised">
                  <Image src={post.photo} unoptimized alt="" fill sizes="28rem" className="object-cover" />
                </span>
              )}
              {twist && <Poll twist={twist} />}
              <div className="mt-2 flex items-center gap-5 text-sm text-muted">
                <HeartButton post={post} onHeart={onHeart} />
                {post.scene && (
                  <button type="button" onClick={() => open({ kind: 'scene', id: post.scene! })} className="flex min-h-11 items-center gap-1.5 hover:text-lit">
                    <Volume2 aria-hidden className="size-[1.125rem]" /> Hear what was said
                  </button>
                )}
              </div>
              </div>
            </article>
            <ol aria-label="Answers">
              {page.replies.map((reply) => {
                const target = page.replies.find((other) => other.id === reply.to && (other.slug !== reply.slug || other.handle !== reply.handle))
                return (
                  <li key={reply.id} className={`flex gap-2.5 px-4 pt-2 ${reply.mine ? 'flex-row-reverse' : ''}`}>
                    <Face post={reply} size={38} />
                    <div className={`flex min-w-0 flex-col ${reply.mine ? 'items-end' : 'items-start'}`}>
                      <div className={`max-w-full rounded-[1.25rem] px-4 py-2.5 ${reply.mine ? 'rounded-tr-md bg-you/30' : 'rounded-tl-md bg-white/10'}`}>
                      <ByLine post={reply} at={page.at} />
                      {target && <p className="text-sm text-muted">to {target.mine ? 'you' : nameOf(target)}</p>}
                      <p className="mt-0.5 leading-normal text-pretty">{reply.text}</p>
                      </div>
                      <div className="flex items-center gap-4 px-3 text-sm text-muted">
                        <HeartButton post={reply} onHeart={onHeart} small />
                        {reply.mine ? (
                          <button type="button" onClick={() => void takeBack(reply.id).catch(() => toast(FAILED))} className="flex min-h-11 items-center gap-1.5 hover:text-fg">
                            <Trash2 aria-hidden className="size-4" /> Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setTo(reply)
                              field.current?.focus()
                            }}
                            className="min-h-11 font-semibold hover:text-fg"
                          >
                            Answer
                          </button>
                        )}
                        {reply.handle && !reply.mine && (
                          <button type="button" aria-label="Report this" onClick={() => void report(reply.id).then(() => toast('Thanks. We’ll look at that one.')).catch(() => toast(FAILED))} className="grid size-11 place-items-center hover:text-fg">
                            <Flag aria-hidden className="size-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
            {waiting && (
              <p role="status" className="flex items-center gap-2 px-4 py-4 text-sm text-muted">
                <span aria-hidden className="flex gap-1">{[0, 1, 2].map((dot) => <span key={dot} className="size-1.5 animate-dot rounded-full bg-muted" style={{ animationDelay: `${dot * 0.15}s` }} />)}</span>
                Somebody is typing
              </p>
            )}
            {!count && !waiting && <p className="px-8 py-12 text-center text-muted">Nobody has said anything yet. You could be the first.</p>}
          </>
        )}
      </div>
      {post && (
        <div className="shrink-0 px-3 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+0.625rem)]">
          {notice?.support ? <SupportCard message={notice.message} /> : notice && <p role="alert" className="mb-2 px-1 text-[0.9375rem] leading-snug text-[#ff9c8f]">{notice.message}</p>}
          {to && (
            <p className="mb-1.5 flex items-center justify-between pl-1 text-sm text-muted">
              Answering {nameOf(to)}
              <button type="button" onClick={() => setTo(null)} aria-label="Answer the post instead" className="-my-2 grid size-11 place-items-center"><X aria-hidden className="size-4" /></button>
            </p>
          )}
          <Say field={field} hint={to ? `Say something to ${nameOf(to)}` : post.kind === 'twist' ? 'What do you want to see?' : 'Whose side are you on?'} onSay={send} />
          <p className="mt-1.5 px-1 text-xs text-muted">Everybody can read this. Here you are {page.me}.</p>
        </div>
      )}
      <button type="button" onClick={onClose} aria-label="Close" className="absolute top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 grid size-11 place-items-center rounded-full bg-black/50 backdrop-blur-md hover:bg-black/70">
        <X aria-hidden className="size-5" />
      </button>
    </Dialog>
  )
}

const MOST = 280

function Say({ field, hint, onSay }: { field: React.RefObject<HTMLTextAreaElement | null>; hint: string; onSay: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    const line = text.trim()
    if (!line || busy) return
    setBusy(true)
    if (await onSay(line)) setText('')
    setBusy(false)
  }
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <textarea
        ref={field}
        rows={1}
        value={text}
        maxLength={MOST}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            void submit()
          }
        }}
        aria-label="Say something"
        placeholder={hint}
        enterKeyHint="send"
        className="scroll-area field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-[22px] bg-white/12 px-4 py-2.5 text-base leading-snug outline-none placeholder:text-muted focus-visible:ring-1 focus-visible:ring-white/40"
      />
      <button type="submit" disabled={!text.trim() || busy} aria-label="Post it" className="grid size-11 shrink-0 place-items-center rounded-full bg-lit text-ink transition-opacity disabled:opacity-30">
        <ArrowUp aria-hidden className={`size-6 ${busy ? 'animate-breathe' : ''}`} strokeWidth={2.6} />
      </button>
    </form>
  )
}
