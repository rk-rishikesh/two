/** How close two people are, for the server and the page. Grows from what happened between them, never from how much was typed. */
export const LEVELS = [
  { name: 'Just met', from: 0 },
  { name: 'Familiar face', from: 4 },
  { name: 'Friend', from: 10 },
  { name: 'Close friend', from: 24 },
] as const
export type Level = 0 | 1 | 2 | 3

export const levelOf = (closeness: number) => LEVELS.findLastIndex(({ from }) => closeness >= from) as Level

/** Each counts once a day, so nobody can rush it, and nobody loses anything by staying away. */
export const MOMENTS = {
  /** They came by. */
  day: 2,
  /** They told them something that matters. */
  open: 2,
  /** They asked them to remember something. */
  lore: 1,
  /** They asked about what happened to them. */
  town: 1,
  /** They had a say in what this person should do. */
  vote: 1,
  /** They said something under what this person posted. */
  comment: 1,
  /** They sat down with them and somebody else. */
  sat: 2,
} as const
export type Moment = keyof typeof MOMENTS
/** What a word from a friend is worth. */
export const VOUCHED = 2

/** When someone gets there. `name` is theirs. */
export const reached = (level: Level, name: string) =>
  ({ 0: `You’ve met ${name}`, 1: `${name} knows your face now`, 2: `You and ${name} are friends now`, 3: `${name} counts you as a close friend` })[level]
