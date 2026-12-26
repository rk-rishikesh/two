import { describe, expect, it } from 'vitest'
import { isClose, isComingAlong, isHeated, lastSpot, mayBeTogether } from '@/lib/chat/outings'
import type { Line } from '@/lib/chat/prompt'

const line = (role: Line['role'], text: string): Line => ({ role, kind: 'text', text, opened: true })
const after = (invitation: string, answer: string) => isComingAlong([line('spirit', invitation), line('user', answer)])

describe('coming along', () => {
  it.each(['can i come with you?', 'i’ll come along', 'let’s go!', 'take me with you', 'omw', 'let’s get some noodles', 'lets get some tea', 'I want to join you'])('“%s” says it by itself', (text) => expect(after('long night.', text)).toBe(true))
  it.each(['Okay I am in', 'Okiee', 'sure', 'yes!', 'yeah why not'])('“%s” says it to an invitation', (text) => {
    expect(after('We’re riding out to the coast. You can come along.', text)).toBe(true)
    expect(after('I had soup for lunch.', text)).toBe(false)
  })
  it.each(['i can’t come with you tonight', 'let’s go to bed', 'maybe later', 'where are you from?', 'i go running every day', 'I am in bed'])('“%s” does not', (text) => expect(after('Come along if you like.', text)).toBe(false))
})

describe('being together', () => {
  const talk = [line('user', 'hey'), line('spirit', 'hey you'), line('user', 'so')]
  it.each(['put your feet up', 'join me on the sofa', 'come in, door’s open', '*hands you a mug*', 'sit next to me'])('“%s” sounds like it', (text) => expect(mayBeTogether([...talk, line('spirit', text)])).toBe(true))
  it.each(['i like old radios', 'how was work?', 'noodles are the best food'])('“%s” does not', (text) => expect(mayBeTogether([...talk, line('spirit', text)])).toBe(false))
  it('takes more than one line', () => expect(mayBeTogether([line('user', 'i kissed my wife')])).toBe(false))
  it('is likely once they have set off', () => expect(mayBeTogether([{ ...line('spirit', 'fine.'), led: true }, line('user', 'nice')])).toBe(true))
  it('knows a tender moment from an ordinary one', () => {
    expect(isClose([line('user', 'quiet n lil romantic')])).toBe(true)
    expect(isClose([line('user', 'i like old radios')])).toBe(false)
  })
})

it.each(['lets go all in', 'let’s go for it', 'lets go again', 'lets go slow'])('“%s” goes nowhere', (text) => {
  expect(after('come here', text)).toBe(false)
  expect(lastSpot([{ ...line('spirit', 'come in.'), spot: 'home' }, line('user', text)]).moved).toBe(false)
})

describe('where they are', () => {
  const home = { ...line('spirit', 'come in.'), spot: 'home' as const }
  it.each(['when i first saw you at the bus depot', 'kiss me before we go further', 'the noodle bar is so good', 'opening up', 'what are you going to do with that', 'nothing left to hide', 'leave it on', 'tired from the ride', 'i want to get back at you'])('“%s” moves nobody', (text) => expect(lastSpot([home, line('user', text)])).toEqual({ last: 'home', moved: false }))
  it.each(['let’s go to the sea', 'we’re here', 'helmet on.', 'walking to the depot now', 'i left', 'come with me', 'i’m going to the shop', 'lets ride to the sea'])('“%s” may', (text) => expect(lastSpot([home, line('user', text)]).moved).toBe(true))
  it.each(['good night wren', 'im home now', 'wish you were here'])('“%s” may be the end of it', (text) => expect(lastSpot([home, line('user', text)]).moved).toBe(true))
  it('is no longer certain after a long silence', () => {
    const at = (minutes: number) => new Date(minutes * 60_000)
    expect(lastSpot([{ ...home, at: at(0) }, { ...line('user', 'hey'), at: at(20) }]).moved).toBe(false)
    expect(lastSpot([{ ...home, at: at(0) }, { ...line('user', 'hey'), at: at(90) }]).moved).toBe(true)
  })
  it('is not known before they have been anywhere', () => expect(lastSpot([line('user', 'hi')])).toEqual({ last: null, moved: false }))
})

describe('a heated moment', () => {
  const chat = (...texts: string[]) => texts.map((text, index) => line(index % 2 ? 'user' : 'spirit', text))
  it('is known by its mood, not by one word', () => {
    expect(isHeated(chat('and you’re not quiet. i like that.', 'mmmm Wren', 'yeah. say it again like that.', 'ahhh wrennn', 'there it is. don’t stop.', 'mmmm you want me to take off the hoddie'))).toBe(true)
    expect(isHeated(chat('walt does good noodles', 'mmmm noodles', 'told you.', 'can we get some'))).toBe(false)
    expect(isHeated(chat('it’s just my jacket. you warm enough?', 'yeah warm enough to take off ur jacket'))).toBe(false)
    expect(isHeated(chat('one song. come here.', 'dance with me', 'slow suits tonight.', 'can i kiss you'))).toBe(false)
  })
})
