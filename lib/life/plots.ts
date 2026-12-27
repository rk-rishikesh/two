import type { DistrictId } from '@/lib/types'

/** What storylines can be about, who can be in them, and what the two ways out are. The writer fills in the rest. */
export const PLOT_KINDS = ['love', 'wedding', 'trouble', 'feud', 'venture', 'contest', 'whodunnit', 'crossroads', 'past', 'scheme', 'housemates', 'party'] as const
export type PlotKind = (typeof PLOT_KINDS)[number]
/** [the bold way out, the other one]. */
type Shape = { about: string; steps: string; ends: [string, string]; /** How likely the first way out is, when nobody votes. */ odds: number; weight: number; romance?: true }

export const SHAPES: Record<PlotKind, Shape> = {
  love: { about: 'Two people fall for each other, and something real stands in the way.', steps: 'they are thrown together by work or bad luck; a first date that goes wrong in an interesting way; the thing in the way comes out', ends: ['they get together, and everyone knows', 'one of them says no, and they have to go on living in the same small town'], odds: 0.7, weight: 4, romance: true },
  wedding: { about: 'A couple is getting married, and it is much harder than being in love.', steps: 'one of them proposes, not at all as planned; the preparations turn into a fight that is not about the preparations; the night before, one of them has doubts and tells a friend', ends: ['they get married in front of the whole town, with vows in their own words', 'the wedding is called off at the last moment, in front of everybody'], odds: 0.75, weight: 9, romance: true },
  trouble: { about: 'A couple is in trouble. Both are partly right.', steps: 'a small thing turns out to be about a big thing; one of them moves out or stops talking; a friend gets involved and makes it worse', ends: ['they find a way back, and something changes for good', 'they split up'], odds: 0.6, weight: 3, romance: true },
  feud: { about: 'Two people fall out over something that matters to both, and the town takes sides.', steps: 'the thing that starts it; one hits back, publicly; a third person is made to choose', ends: ['they make peace, and it costs both of them something', 'it is final, and one of them does something that cannot be undone'], odds: 0.5, weight: 3 },
  venture: { about: 'Somebody goes after the thing they want most, and pulls another person into it.', steps: 'the idea, and a yes that should have been a no; it nearly falls apart over money or trust; the day before it opens', ends: ['it works, and their life is different now', 'it fails in public, and something better or stranger is left'], odds: 0.6, weight: 4 },
  contest: { about: 'Two rivals, one prize, and the whole town watching.', steps: 'the challenge, with stakes that hurt; training, and a dirty trick; the trick comes out', ends: ['the underdog wins', 'the favourite wins, and it does not feel like it'], odds: 0.5, weight: 2 },
  whodunnit: { about: 'Something valuable, public and well loved is gone or ruined, and someone in town did it. Say what it is straight away.', steps: 'it is discovered, and somebody is accused; the wrong person is blamed and loses something by it; a clue points at a friend', ends: ['the one who did it owns up in front of everyone, with a good reason', 'the wrong person takes the blame for a friend'], odds: 0.6, weight: 2 },
  crossroads: { about: 'Somebody is offered a different life, and has to answer soon.', steps: 'the offer, told to one person only; everybody finds out; the person who minds most says so', ends: ['they turn it down and claim something better here', 'they take it, on terms that keep them living in town'], odds: 0.6, weight: 2 },
  past: { about: 'Somebody’s past catches up with them: an old debt, an old friend, an old lie. It arrives by letter or by phone.', steps: 'it arrives; they lie about it to someone they like; the truth comes out at the worst time', ends: ['they face it with help and are free of it', 'they deal with it alone and lose someone’s trust'], odds: 0.6, weight: 2 },
  scheme: { about: 'Two people with nothing in common hatch a plan to outwit the council, a landlord or a very rich visitor.', steps: 'the plan; it goes wrong and has to grow; one of them wants to stop', ends: ['they pull it off, just', 'they are caught, and have to make a speech'], odds: 0.6, weight: 3 },
  party: { about: 'A party gets out of hand, and the morning after somebody has lost something that matters, and somebody has said something that matters.', steps: 'the party is planned, for a reason one of them is hiding; the party itself, loud and happy, until one moment; the morning after, when they quarrel over what is missing and what was said', ends: ['they put the night back together, and it turns out better than it looked', 'the truth about that night ends something between them'], odds: 0.6, weight: 4 },
  housemates: { about: 'Two people who should never live together have to share a home for a while.', steps: 'why it has to happen; the house rules, and the war over them; the night it nearly ends', ends: ['they decide to keep living together', 'one moves out, and misses it'], odds: 0.6, weight: 2 },
}

export type Player = { slug: string; age: number; district: DistrictId }
export type Couple = { who: [string, string]; state: 'together' | 'married' }
/** An ended storyline, as far as love is concerned. */
export type Ended = { kind: string; who: readonly string[]; decided: number | null }

const samePair = (one: readonly string[], other: readonly string[]) => one.length >= 2 && one.slice(0, 2).every((slug) => other.includes(slug))

/** Who is with whom, going by how every story ended. Oldest first. */
export function couplesFrom(ended: readonly Ended[]): Couple[] {
  let couples: Couple[] = []
  for (const { kind, who, decided } of ended) {
    if (decided === null || who.length < 2) continue
    const others = couples.filter((couple) => !samePair(couple.who, who))
    if (kind === 'love' && decided === 0) couples = [...others, { who: [who[0], who[1]], state: 'together' }]
    if (kind === 'wedding') couples = decided === 0 ? [...others, { who: [who[0], who[1]], state: 'married' }] : others
    if (kind === 'trouble' && decided === 1) couples = others
  }
  return couples
}

/** Love is for people of 25 and older and not a lifetime apart. */
export const canDate = (one: Player, other: Player) => one.age >= 25 && other.age >= 25 && Math.abs(one.age - other.age) <= 15

const MARRY_AFTER = 2

/**
 * What the next one is about, and who it happens to. Leads are not
 * in another story, and whoever has had the fewest goes first.
 */
export function castPlot({ people, busy, recent, couples, ended, active, first = null, random }: {
  people: readonly Player[]
  /** In a story now. */
  busy: readonly string[]
  /** Leads of earlier ones, newest first. */
  recent: readonly string[]
  couples: readonly Couple[]
  /** How many stories ended since each couple got together. */
  ended: (couple: Couple) => number
  active: readonly string[]
  /** Won the golden ticket, so it is about them if it can be. */
  first?: string | null
  random: () => number
}): { kind: PlotKind; leads: [string, string]; extras: string[] } | null {
  const free = people.filter((person) => !busy.includes(person.slug))
  const isFree = (slug: string) => free.some((person) => person.slug === slug)
  const pairs = couples.filter(({ who }) => who.every(isFree))
  const taken = couples.flatMap(({ who }) => who)
  const turnOf = (slug: string) => (slug === first ? -100 : 0) + recent.filter((other) => other === slug).length * 2 + random() * 3
  const singles = free.filter(({ slug }) => !taken.includes(slug)).map((person) => ({ person, turn: turnOf(person.slug) })).sort((a, b) => a.turn - b.turn).map(({ person }) => person)
  const everyone = free.map((person) => ({ person, turn: turnOf(person.slug) })).sort((a, b) => a.turn - b.turn).map(({ person }) => person)

  const leadsFor = (kind: PlotKind): [string, string] | null => {
    if (kind === 'wedding') return pairs.find((couple) => couple.state === 'together' && ended(couple) >= MARRY_AFTER)?.who ?? null
    if (kind === 'trouble') return pairs.find((couple) => ended(couple) >= MARRY_AFTER)?.who ?? null
    const from = kind === 'love' ? singles.filter(({ age }) => age >= 25) : everyone
    for (const one of from) {
      const other = from.find((person) => person !== one && (kind !== 'love' || canDate(one, person)))
      if (other) return [one.slug, other.slug]
    }
    return null
  }
  const all = PLOT_KINDS.filter((kind) => !active.includes(kind))
    .flatMap((kind) => {
      const leads = leadsFor(kind)
      return leads ? [{ kind, leads }] : []
    })
  const theirs = all.filter(({ leads }) => first !== null && leads.includes(first))
  const options = theirs.length ? theirs : all
  let at = random() * options.reduce((sum, { kind }) => sum + SHAPES[kind].weight, 0)
  const chosen = options.find(({ kind }) => (at -= SHAPES[kind].weight) < 0) ?? options[0]
  if (!chosen) return null
  return { ...chosen, extras: everyone.filter(({ slug }) => !chosen.leads.includes(slug)).slice(0, 3).map(({ slug }) => slug) }
}
