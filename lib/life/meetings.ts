/**
 * The kinds of conversation people really have. One each time, and not one of the last few, so a
 * day in town has rows, first meetings, deals and bad news in it, and not ten small mysteries.
 */
export type Meeting = {
  kind: string
  how: string
  ends: string
  /** When it can happen. `null` warmth: they have never really talked. */
  when?: (warmth: number | null) => boolean
  /** Two single adults of 25 or older. */
  romance?: true
}

/** Ordinary disasters. Nobody planned them, everybody has had one, and it is always somebody's fault. */
export const MISHAPS = [
  'the car keys are gone after last night’s party, and both are sure the other one had them last',
  'one borrowed the other’s van and it has come back with a dent and a smell',
  'one sent a message about the other to the other',
  'they are locked out together, and only one of them knows how that happened',
  'one gave away something the other had only lent them',
  'one said yes for both of them to something awful, and it starts in an hour',
  'the bill has come, and they remember very differently who ordered what',
  'one let slip a surprise party to the person it is for',
  'one has been telling people a story that happened to the other as if it were their own',
  'they both got the same present for the same person, and one of them has to take theirs back',
  'one fell asleep when it was their turn to watch something, and now it is burnt, flooded or gone',
  'they bought something together, and it was a terrible idea, and there are no refunds',
  'one booked the wrong day, and a room full of people is waiting',
  'one spoke up for the other at a meeting and made everything much worse',
  'they swapped bags by mistake, and both have looked inside',
  'one cut the other’s hair, as a favour',
  'one told a small lie at the party, and now has to live as if it were true',
  'one parked in the other’s place, and the other had it towed before asking whose it was',
  'they are stuck with each other for an hour: the lift, the ferry, the last bus',
  'one lost the other’s pet for twenty minutes and was not going to mention it',
  'the neighbours’ noise complaint names one of them, and it was the other',
  'one danced on a table last night, and the other has the video',
] as const

/** Things that walk in halfway. */
export const TWISTS = [
  'halfway through, a phone rings, and what they hear changes the subject completely',
  'halfway through, one of them realises they have been wrong about all of it, and has to say so',
  'halfway through, they find out that the other already knew',
  'halfway through, something breaks, loudly',
  'halfway through, one of them starts laughing and cannot stop',
  'halfway through, one of them says what they really want, much too loudly, and other people hear',
  'halfway through, they work out that a third person has played them both',
  'halfway through, one of them quits, or gives in, and nobody expected it',
  'halfway through, it turns out to be good news',
  'halfway through, one of them has to hide from someone who has just come in',
] as const

const known = (warmth: number | null) => warmth !== null

export const MEETINGS: readonly Meeting[] = [
  { kind: 'first', how: 'They have seen each other around and never properly talked. Today they do. Each finds out what the other does all day and what they are trying to get, and is surprised', ends: 'they like each other more than expected, or a good deal less', when: (warmth) => warmth === null },
  { kind: 'row', how: 'A proper argument, out loud, about something that matters: money, work, loyalty, or a promise. Both have a point. They interrupt. Nobody is being cute', ends: 'somebody says the thing that cannot be taken back, and leaves', when: known },
  { kind: 'peace', how: 'One comes to say sorry, badly, and the other does not make it easy', ends: 'they are all right again, or one of them says it is too late', when: (warmth) => warmth !== null && warmth < 1 },
  { kind: 'work', how: 'Something has gone badly wrong at work for one of them, right now, and the other gets pulled into fixing it', ends: 'it is fixed in a way nobody would recommend' },
  { kind: 'mishap', how: '', ends: 'it is sorted out in the worst possible way, or it gets bigger' },
  { kind: 'money', how: 'One needs money for the thing they want most, and asks. They talk about actual sums', ends: 'a deal is made with a condition in it, or a flat no' },
  { kind: 'news', how: 'One has real news about their own life, good or bad, and this is the first person they tell', ends: 'the other’s reaction changes what they are going to do about it' },
  { kind: 'gossip', how: 'They talk about what somebody else in town has just done, under TALK OF THE TOWN. They take opposite sides', ends: 'one of them decides to go and say it to that person’s face' },
  { kind: 'advice', how: 'One is about to make a big decision and asks what the other would do. The other is honest', ends: 'the advice is taken, or thrown back' },
  { kind: 'debate', how: 'They disagree about how to live: staying or leaving, luck or work, telling the truth or being kind. Both mean it, and use their own lives as proof', ends: 'one of them has to admit something about themselves' },
  { kind: 'past', how: 'One tells the other a true thing from before they came to town, that nobody here knows', ends: 'the other sees them differently' },
  { kind: 'lesson', how: 'One teaches the other something they are good at, and the other is hopeless, then suddenly is not', ends: 'both are proud, and pretend otherwise' },
  { kind: 'team', how: 'One pitches a big, slightly mad plan that would get both of them closer to what they want', ends: 'they shake on it and give each other the first job' },
  { kind: 'complaint', how: 'One is a customer with a complaint about the other’s work, and is not wrong', ends: 'it is put right at a price' },
  { kind: 'comfort', how: 'One is having a truly bad day. The other notices and stays. No jokes until they are earned', ends: 'something small helps' },
  { kind: 'party', how: 'One of them has something to celebrate and drags the other in. It is loud and happy', ends: 'they do something they will be told about tomorrow' },
  { kind: 'dare', how: 'One dares the other to do something in public they have always been scared of, right now', ends: 'they do it, and it goes wonderfully or horribly' },
  { kind: 'rival', how: 'They want the same thing, and only one can have it. They are polite for about two lines', ends: 'it is war, with rules' },
  { kind: 'job', how: 'One offers the other work, or asks for it. They get into what each is really worth', ends: 'a trial starts tomorrow, or someone is insulted' },
  { kind: 'spark', how: 'They like each other, and both are bad at hiding it. One of them finally asks the other out, plainly', ends: 'there is an answer, and it is a clear one', romance: true },
]

/** Not one of `lately`, unless there is nothing else. */
export function pickMeeting({ warmth, lately, canDate, random }: { warmth: number | null; lately: readonly string[]; canDate: boolean; random: () => number }): Meeting {
  const possible = MEETINGS.filter(({ when, romance }) => (!when || when(warmth)) && (!romance || canDate))
  const fresh = possible.filter(({ kind }) => !lately.includes(kind))
  // People who never talked have to start somewhere.
  if (warmth === null && random() < 0.6) return MEETINGS[0]
  const from = fresh.length ? fresh : possible
  // Everyday trouble twice as often as anything else: it is what people actually talk about.
  const deck = from.flatMap((meeting) => (meeting.kind === 'mishap' ? [meeting, meeting] : [meeting]))
  const picked = deck[Math.floor(random() * deck.length)]
  return picked.kind === 'mishap' ? { ...picked, how: `An everyday disaster: ${MISHAPS[Math.floor(random() * MISHAPS.length)]}. They quarrel about it like people who know each other's weak spots` } : picked
}
