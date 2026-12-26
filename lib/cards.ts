/**
 * The decks. A reader draws from their own. They are drawn on the server, shown as type and line
 * art, and handed to the model as facts, so a reading is always about the cards on the table.
 * For fun: no card says anything about health, money, the law or how long anyone lives.
 */

export type Card = { id: string; name: string; line: string; glyph: string }
export type Deck = {
  /** What one card is called in the interface. */
  daily: string
  spread: string
  positions: readonly [string, string, string]
  /** Sent as a chat when they ask what it means. */
  ask: { one: string; many: string }
  cards: readonly Card[]
}

const card = (id: string, name: string, glyph: string, line: string): Card => ({ id, name, line, glyph })

export const DECKS = {
  tarot: {
    daily: 'Today’s card',
    spread: 'Three cards',
    positions: ['Behind you', 'Right now', 'Ahead'],
    ask: { one: 'read this one for me?', many: 'read these for me?' },
    cards: [
      card('fool', 'The Fool', '0', 'A first step taken before you feel ready'),
      card('magician', 'The Magician', 'I', 'You already have the tools on the table'),
      card('priestess', 'The High Priestess', 'II', 'Something you know and have not said'),
      card('empress', 'The Empress', 'III', 'Let it grow. Water it, then leave it alone'),
      card('emperor', 'The Emperor', 'IV', 'Structure, and who gets to set it'),
      card('hierophant', 'The Hierophant', 'V', 'Advice worth hearing, rules worth checking'),
      card('lovers', 'The Lovers', 'VI', 'A choice that says who you are'),
      card('chariot', 'The Chariot', 'VII', 'Two directions, one pair of hands'),
      card('strength', 'Strength', 'VIII', 'Gentle, and not backing down'),
      card('hermit', 'The Hermit', 'IX', 'Time alone, on purpose'),
      card('wheel', 'Wheel of Fortune', 'X', 'It turns. It was always going to'),
      card('justice', 'Justice', 'XI', 'Being fair, including to yourself'),
      card('hanged-man', 'The Hanged Man', 'XII', 'A pause that changes the view'),
      card('death', 'Death', 'XIII', 'One thing ends so another has room. Never literal'),
      card('temperance', 'Temperance', 'XIV', 'A bit of both, stirred slowly'),
      card('devil', 'The Devil', 'XV', 'A habit that thinks it owns you'),
      card('tower', 'The Tower', 'XVI', 'A plan falls over, and good riddance'),
      card('star', 'The Star', 'XVII', 'Quiet hope after a loud week'),
      card('moon', 'The Moon', 'XVIII', 'Not everything in the dark is a wolf'),
      card('sun', 'The Sun', 'XIX', 'Plain, uncomplicated good'),
      card('judgement', 'Judgement', 'XX', 'An old call you could still answer'),
      card('world', 'The World', 'XXI', 'Something finished properly'),
    ],
  },
  planets: {
    daily: 'Today’s planet',
    spread: 'Three planets',
    positions: ['How you feel', 'What you want', 'What helps'],
    ask: { one: 'what does this one say about me?', many: 'what do these say about me?' },
    cards: [
      card('sun', 'Sun', '☉︎', 'What you are like when nobody is asking'),
      card('moon', 'Moon', '☽︎', 'The mood under the mood'),
      card('mercury', 'Mercury', '☿︎', 'Messages, crossed wires, the right word late'),
      card('venus', 'Venus', '♀︎', 'What you find beautiful, and say yes to'),
      card('mars', 'Mars', '♂︎', 'Drive, and where the temper lives'),
      card('jupiter', 'Jupiter', '♃︎', 'More. Usually good, sometimes just more'),
      card('saturn', 'Saturn', '♄︎', 'The slow lesson you keep almost learning'),
      card('uranus', 'Uranus', '♅︎', 'The swerve you did not plan'),
      card('neptune', 'Neptune', '♆︎', 'Daydreams, and fog with nice lighting'),
      card('pluto', 'Pluto', '♇︎', 'Small, far off, changes everything'),
    ],
  },
  sky: {
    daily: 'Tonight’s object',
    spread: 'Three objects',
    positions: ['Close by', 'Further out', 'Very far'],
    ask: { one: 'tell me about this one?', many: 'tell me about these?' },
    cards: [
      card('moon', 'The Moon', '☾', 'It drifts about 3.8 centimetres further from us every year'),
      card('venus', 'Venus', '✦', 'Its day is longer than its year'),
      card('jupiter', 'Jupiter', '◉', 'Its Great Red Spot is a storm wider than Earth'),
      card('saturn', 'Saturn', '⊖', 'On average it is less dense than water'),
      card('voyager', 'Voyager 1', '⟁', 'The farthest thing people have ever made. It carries a record'),
      card('iss', 'The Space Station', '⌗', 'It circles Earth about every 90 minutes'),
      card('sirius', 'Sirius', '✶', 'The brightest star in our night sky, 8.6 light years off'),
      card('betelgeuse', 'Betelgeuse', '✹', 'A red supergiant. In the Sun’s place it would swallow Mars’s orbit'),
      card('pleiades', 'The Pleiades', '⁂', 'A young cluster. Most people can count six of its stars by eye'),
      card('andromeda', 'Andromeda', '❂', 'Its light left 2.5 million years ago. You can see it without a telescope'),
      card('crab', 'The Crab Nebula', '✺', 'What is left of an exploding star people saw in 1054'),
      card('pulsar', 'A Pulsar', '⌁', 'A dead star that ticks. The first one was nicknamed LGM-1, for little green men'),
    ],
  },
  dreams: {
    daily: 'Tonight’s symbol',
    spread: 'Three symbols',
    positions: ['The place', 'The feeling', 'The way out'],
    ask: { one: 'what does this one mean to you?', many: 'what do these mean to you?' },
    cards: [
      card('door', 'A Door', '▯', 'Somewhere you have not let yourself go'),
      card('water', 'Water', '≈', 'A feeling, at whatever depth you found it'),
      card('stairs', 'Stairs', '⌇', 'Getting somewhere, slower than you like'),
      card('teeth', 'Teeth', '⩔', 'Something you wish you had said, or had not'),
      card('house', 'An Old House', '⌂', 'You, with a room you forgot about'),
      card('train', 'A Missed Train', '⇥', 'A clock only you can hear'),
      card('flying', 'Flying', '⌃', 'Room to move, at last'),
      card('exam', 'An Exam', '?', 'Being tested by nobody in particular'),
      card('forest', 'A Forest', '⋔', 'Lost, but not in a hurry'),
      card('mirror', 'A Mirror', '◫', 'How you look when you are not performing'),
      card('stranger', 'A Kind Stranger', '○', 'Help from a side of you that you do not use much'),
      card('phone', 'A Dead Phone', '▢', 'Someone you have been meaning to call'),
    ],
  },
} as const satisfies Record<string, Deck>
export type DeckId = keyof typeof DECKS

export const deckOf = (id: string | null): Deck | null => (id && id in DECKS ? DECKS[id as DeckId] : null)
export const cardsOf = (deck: Deck, ids: readonly string[]): Card[] => ids.flatMap((id) => deck.cards.find((item) => item.id === id) ?? [])

/** Different cards, in random order. */
export function draw(deck: Deck, count: number, random = Math.random): string[] {
  const left = deck.cards.map(({ id }) => id)
  return Array.from({ length: count }, () => left.splice(Math.floor(random() * left.length), 1)[0])
}
