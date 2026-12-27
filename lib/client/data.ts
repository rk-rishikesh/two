'use client'

import { createContext, use, useEffect } from 'react'
import useSWR, { useSWRConfig } from 'swr'
import useSWRInfinite from 'swr/infinite'
import { get, post, remove } from '@/lib/client/api'
import { adultStore, bondsStore, enteredStore, rememberBonds } from '@/lib/client/stores'
import { isNightfolk } from '@/lib/after-dark'
import type { CasePage, CommentReply, FeedDto, InboxRow, PostDto, ThreadPageDto, IntroductionDto, MeDto, MessageDto, NightDto, PeopleDto, PublicSpirit, StoriesDto, StoryFrame, ThinkingDto, ThoughtDto, ThreadDto, TownDto, VaultDto } from '@/lib/types'

export const SpiritsContext = createContext<readonly PublicSpirit[]>([])

export const useSpirits = () => use(SpiritsContext)
export function useSpirit(slug: string): PublicSpirit | undefined {
  const spirit = useSpirits().find((spirit) => spirit.slug === slug)
  // The people of After Dark are not in town, so they are not in the list either.
  const { data } = useNight(isNightfolk(slug))
  return spirit ?? data?.people.find((spirit) => spirit.slug === slug)
}
/** Everybody this user could have met, the people of After Dark included. */
export function useEveryone(): readonly PublicSpirit[] {
  const spirits = useSpirits()
  const { data } = useNight()
  return data ? [...spirits, ...data.people] : spirits
}

export const ME = '/api/me'
export const INBOX = '/api/inbox'
export const VAULT = '/api/vault'
export const STORIES = '/api/stories'
export const PEOPLE = '/api/people'
export const TOWN = '/api/town'
export const CASE = '/api/case'
export const THINKING = '/api/thinking'
export const MURMUR = '/api/murmur'
export const NIGHT = '/api/after-dark'
export const threadKey = (slug: string) => `/api/matches/${slug}`

export type Inbox = { rows: InboxRow[]; /** People somebody told them about. */ introductions: IntroductionDto[] }

/** Nothing is fetched until they have stepped into town. */
const useGated = <T,>(key: string | null, options?: Parameters<typeof useSWR<T>>[2]) => {
  const entered = enteredStore.use() !== ''
  return useSWR<T>(entered ? key : null, get, options)
}

/** The people only this user has. SpiritsContext already includes them. */
export const usePeople = () => useGated<PeopleDto>(PEOPLE, { refreshInterval: (people) => (people?.making.some(({ state }) => state === 'making') ? 2500 : 0) })

export const useMe = () => useGated<MeDto>(ME)
export const useVault = () => useGated<VaultDto>(VAULT)
/** What they said last, if nobody answered it. A snap or their intro in between is not an answer. */
export function awaitingReply(messages: readonly MessageDto[] = []): MessageDto | undefined {
  const last = messages.findLast((message) => message.role === 'user' || message.kind === 'text' || message.voice !== null)
  return last?.role === 'user' ? last : undefined
}

/** `paused` while this tab is streaming a reply itself: a poll would land the same reply twice. */
export const useThread = (slug: string, paused: boolean) =>
  useGated<ThreadDto>(threadKey(slug), {
    revalidateOnFocus: !paused,
    refreshInterval: (thread) => {
      if (paused || !thread) return 0
      if (thread.messages.some((message) => message.snap?.status === 'pending')) return 1500
      // A reply may be on its way from somewhere other than this tab.
      return awaitingReply(thread.messages) ? 3000 : 0
    },
  })

const REPLY_EXPECTED_MS = 60_000
const isOwedReply = (row: InboxRow) => row.status === 'delivered' && Date.now() - Date.parse(row.at) < REPLY_EXPECTED_MS

const NOBODY: IntroductionDto[] = []

export function useInbox() {
  const result = useGated<Inbox>(INBOX, {
    // Look more often while someone owes a reply.
    refreshInterval: (data) => (data?.rows.some(isOwedReply) ? 4000 : 20_000),
  })
  const rows = result.data?.rows
  useEffect(() => {
    if (rows) rememberBonds(rows.map((row) => row.slug))
  }, [rows])
  return { ...result, rows, introductions: result.data?.introductions ?? NOBODY }
}

/** What the residents are up to by themselves, as far as this user's clock has got. */
export function useTown() {
  const { data, mutate } = useGated<TownDto>(TOWN, { refreshInterval: 60_000 })
  return {
    town: data,
    plans: data?.plans ?? [],
    scenes: data?.scenes ?? [],
    tables: data?.tables ?? [],
    plots: data?.plots ?? [],
    couples: data?.couples ?? [],
    refresh: () => mutate(),
    promise: (plan: string, going: boolean) => mutate(post<TownDto>('/api/table/going', { plan, going }), { revalidate: false, populateCache: true }),
    vote: (choice: number) => mutate(post<TownDto>(TOWN, { choice }), { revalidate: false, populateCache: true }),
  }
}

/** Murmur, newest first. Looks for new posts for as long as somebody is reading. */
export function useFeed({ who, following }: { who?: string; following?: boolean } = {}) {
  const entered = enteredStore.use() !== ''
  const { data, error, size, setSize, mutate } = useSWRInfinite<FeedDto>(
    (index, before: FeedDto | null) => {
      if (!entered || (before && !before.next)) return null
      const query = new URLSearchParams({ ...(who && { who }), ...(following && { following: '1' }), ...(index && before?.next && { before: before.next }) })
      return `${MURMUR}?${query}`
    },
    get,
    { refreshInterval: 20_000, revalidateAll: false },
  )
  const { mutate: refresh } = useSWRConfig()
  const change = (edit: (feed: FeedDto) => FeedDto) => mutate((pages) => pages?.map(edit), { revalidate: false })
  return {
    pages: data,
    at: data?.[0]?.at ?? 0,
    posts: data?.flatMap(({ posts }) => posts) ?? [],
    follows: data?.[0]?.follows ?? [],
    loved: data?.[0]?.loved ?? [],
    error,
    more: data?.at(-1)?.next ? () => void setSize(size + 1) : null,
    retry: () => void mutate(),
    follow: async (slug: string, on: boolean) => {
      void change((feed) => ({ ...feed, follows: on ? [...new Set([...feed.follows, slug])] : feed.follows.filter((other) => other !== slug) }))
      await post(`${MURMUR}/follow`, { slug, on }).finally(() => mutate())
    },
    heart: async (id: string, on: boolean) => {
      const loves = (item: PostDto): PostDto => (item.id === id && item.loved !== on ? { ...item, loved: on, hearts: item.hearts + (on ? 1 : -1) } : { ...item, latest: item.latest.map(loves) })
      void change((feed) => ({ ...feed, posts: feed.posts.map(loves) }))
      try {
        await post(`${MURMUR}/${id}/heart`, { on })
      } catch (error) {
        void mutate()
        throw error
      }
      void refresh((key) => typeof key === 'string' && key.startsWith(`${MURMUR}/`))
    },
  }
}

/** One post and everything under it. `eager` while an answer is on its way. */
export function useThreadPage(id: string, eager: boolean) {
  const { data, error, mutate } = useGated<ThreadPageDto>(`${MURMUR}/${id}`, { refreshInterval: eager ? 2000 : 15_000 })
  return {
    page: data,
    error,
    retry: () => void mutate(),
    heart: async (post_: PostDto, on: boolean) => {
      const loves = (item: PostDto): PostDto => (item.id === post_.id ? { ...item, loved: on, hearts: item.hearts + (on ? 1 : -1) } : item)
      void mutate((page) => page && { ...page, post: loves(page.post), replies: page.replies.map(loves) }, { revalidate: false })
      await post(`${MURMUR}/${post_.id}/heart`, { on }).finally(() => mutate())
    },
    say: async (text: string, to?: string): Promise<CommentReply> => {
      const reply = await post<CommentReply>(`${MURMUR}/${id}`, { text, to })
      if ('thread' in reply) void mutate(reply.thread, { revalidate: false })
      return reply
    },
    takeBack: (reply: string) => remove(`${MURMUR}/${reply}`).finally(() => mutate()),
    report: (reply: string) => post(`${MURMUR}/${reply}/report`).finally(() => mutate()),
  }
}

/** The people of After Dark. Only asked for by somebody who said they are an adult. */
export function useNight(wanted = true) {
  const isAdult = adultStore.use() === 'yes'
  return useGated<NightDto>(wanted && isAdult ? NIGHT : null)
}

/** This week's mystery. While it is being written, looks again soon. */
export const useCase = () => useGated<CasePage>(CASE, { refreshInterval: (page) => (page?.writing ? 5000 : 0) })

/** Which models did the thinking today, for as long as somebody is looking. */
export const useThinking = () => useGated<ThinkingDto>(THINKING, { refreshInterval: 15_000 })
export const useThoughts = (about: { scene: string } | { question: string }) => useGated<ThoughtDto[]>(`${THINKING}?${new URLSearchParams(about)}`, { revalidateOnFocus: false })

type StoryNow = { frames: readonly StoryFrame[]; state: 'fresh' | 'making' | 'wanted' }

/** What everyone posted today. When nothing can be made, that is the pictures the app comes with. */
export function useStories() {
  const { data, error, mutate } = useGated<StoriesDto>(STORIES, {
    refreshInterval: (stories) => (stories?.people.some((person) => person.making) ? 2500 : 0),
  })
  const byDefault = Boolean(error) || data?.live === false
  const storyOf = (spirit: PublicSpirit): StoryNow => {
    const today = data?.people.find((person) => person.slug === spirit.slug)
    if (byDefault) return { frames: spirit.stories, state: 'fresh' }
    if (today?.making) return { frames: today.frames, state: 'making' }
    if (today?.failed && !today.frames.length) return { frames: spirit.stories, state: 'fresh' }
    return { frames: today?.frames ?? [], state: today?.fresh || today?.failed ? 'fresh' : 'wanted' }
  }
  return {
    ready: Boolean(data || error),
    live: data?.live === true,
    storyOf,
    framesOf: (spirit: PublicSpirit) => storyOf(spirit).frames,
    /** Has them take one now. Shows it as under way before the server has answered. */
    ask: async (slug: string) => {
      const under = (stories?: StoriesDto) => stories && { ...stories, people: stories.people.map((person) => (person.slug === slug ? { ...person, making: true } : person)) }
      await mutate(under, { revalidate: false })
      await mutate(post<StoriesDto>(STORIES, { slug }), { revalidate: false, populateCache: true }).catch(() => mutate())
    },
  }
}

export function useBonds(): ReadonlySet<string> {
  return new Set(bondsStore.use())
}

export function useRefresh() {
  const { mutate } = useSWRConfig()
  return {
    mutate,
    /** Puts a fresh row in the inbox without waiting for a round trip. */
    putRow: (row: InboxRow) =>
      mutate<Inbox>(INBOX, (current) => ({ introductions: (current?.introductions ?? []).filter(({ slug }) => slug !== row.slug), rows: [row, ...(current?.rows ?? []).filter((item) => item.slug !== row.slug)] }), { revalidate: false }),
    setCredits: (credits: number) =>
      Promise.all([
        mutate<MeDto>(ME, (me) => (me ? { ...me, credits } : me), { revalidate: false }),
        mutate<VaultDto>(VAULT, (vault) => (vault ? { ...vault, credits } : vault)),
      ]),
  }
}
