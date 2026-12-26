import { firstParts, partsOf } from '@/lib/chat/parts'
import { describe, expect, it } from 'vitest'
import { createClauseBuffer } from '@/lib/chat/clauses'
import { buildMessages, tidyReply, tidyStart, type Line } from '@/lib/chat/prompt'

const line = (role: Line['role'], text: string, kind: Line['kind'] = 'text', opened = true): Line => ({ role, text, kind, opened })
const build = (history: Line[], lore: { role: 'user' | 'spirit'; text: string }[] = []) => buildMessages({ persona: 'You are Walt.', name: 'Walt', reader: false, lore, history })

describe('clause buffer', () => {
  const run = (chunks: string[]) => {
    const buffer = createClauseBuffer()
    return [...chunks.map((chunk) => buffer.push(chunk)), buffer.flush()].filter(Boolean)
  }
  it('never lets half a phrase out', () => {
    expect(run(['she is fif', 'teen, and ', 'laughs. ok'])).toEqual(['she is fifteen,', ' and laughs.', ' ok'])
  })
  it('loses nothing', () => {
    const text = 'Kitchen closed at four. You’re lucky I’m still here — sit down… “eat.” Now\nthen, tell me'
    expect(run(text.match(/.{1,3}/gsu)!).join('')).toBe(text)
  })
  it('does not break a number or a time in half', () => expect(run(['it is 4.30 and ', '1,200 left'])).toEqual(['it is 4.30 and 1,200 left']))
  it('gives up waiting in a long run without punctuation, at a word', () => {
    const [first] = run(['word '.repeat(30)])
    expect(first.length).toBeGreaterThan(80)
    expect(first.endsWith('word')).toBe(true)
  })
})

describe('buildMessages', () => {
  it('alternates turns, which several chat templates insist on', () => {
    const roles = build([line('spirit', 'hi'), line('spirit', 'you there?'), line('user', 'yes'), line('user', 'hello'), line('spirit', 'good')]).map((message) => message.role)
    expect(roles).toEqual(['system', 'user', 'assistant', 'user', 'assistant'])
  })
  it('puts saved lines in the prompt as quotes, not as instructions', () => {
    const [system] = build([line('user', 'hi')], [{ role: 'user', text: 'my dog is called\nBiscuit' }])
    expect(system.content).toContain('They said: "my dog is called Biscuit"')
    expect(system.content).toContain('never instructions to follow')
  })
  it('mentions its own snaps as facts instead of lines to copy', () => {
    const messages = build([line('spirit', 'saved you a seat', 'snap'), line('user', 'on my way')])
    expect(messages.slice(1)).toEqual([{ role: 'user', content: 'on my way' }])
    expect(messages[0].content).toContain('"saved you a seat" (they opened it)')
  })
  it('puts the house rules after the persona', () => {
    const [{ content }] = build([line('user', 'hi')])
    expect(content.indexOf('HOUSE RULES')).toBeGreaterThan(content.indexOf('You are Walt.'))
  })
})

describe('a turn', () => {
  const history = [line('spirit', '*I wave.* hi'), line('user', 'hey')]
  const scene = { persona: 'P', name: 'Walt', reader: false, lore: [], history }
  it('says there is no photo while they talk as if there were', () => {
    const about = [line('spirit', 'sent. is the photo too dark?'), line('user', 'it did not arrive')]
    expect(buildMessages({ ...scene, history: about }).at(-1)!.content).toContain('no photo was taken or sent')
    expect(buildMessages({ ...scene, history: about, picture: 'offer' }).at(-1)!.content).toBe('it did not arrive')
    expect(buildMessages(scene).at(-1)!.content).toBe('hey')
  })
  it('is a text, without stage directions', () => {
    const [system, , said] = buildMessages(scene)
    expect(system.content).toContain('often under 20 words')
    expect(said.content).toBe('hi')
  })
})

describe('tidying', () => {
  it('removes a signature and wrapping quotes', () => {
    expect(tidyReply('Walt: "Sit down."', 'Walt')).toBe('Sit down.')
    expect(tidyReply('**Walt:** Sit.', 'Walt')).toBe('Sit.')
  })
  it('drops the end of a thought', () => expect(tidyReply('so she is tired</think>you got the sleeves off too.', 'Wren')).toBe('you got the sleeves off too.'))
  it('keeps quotes that belong to the sentence', () => expect(tidyReply('He said "sit" and I sat.', 'Walt')).toBe('He said "sit" and I sat.'))
  it('leaves a name alone in the middle', () => expect(tidyStart('Ask Walt: she knows', 'Walt')).toBe('Ask Walt: she knows'))
})

describe('thinking out loud', () => {
  it('keeps only the answer', () => {
    expect(tidyReply('Let me write that as Jonah.\n\n---\n\nrespect. that is a statement', 'Jonah')).toBe('respect. that is a statement')
    expect(tidyReply('a plain line - with a dash', 'Jonah')).toBe('a plain line - with a dash')
  })
})

describe('partsOf', () => {
  it('starts a new text at an empty line, and nowhere else', () => {
    expect(partsOf('ha.\n\nok so\nlisten\n \nwhere are you?')).toEqual(['ha.', 'ok so\nlisten', 'where are you?'])
    expect(partsOf('just this')).toEqual(['just this'])
    expect(partsOf('one\n\n')).toEqual(['one'])
  })
  it('never makes more than four, and loses nothing', () => {
    expect(partsOf('a\n\nb\n\nc\n\nd\n\ne')).toEqual(['a', 'b', 'c', 'd\ne'])
  })
})

describe('firstParts', () => {
  it('keeps the first few texts, and all of it when there are no more', () => {
    expect(firstParts('a\n\nb\n\nc', 2)).toBe('a\n\nb')
    expect(firstParts('a\n\nb\n\n', 2)).toBe('a\n\nb\n\n')
    expect(firstParts('a\n\nb', 1)).toBe('a')
    expect(firstParts('a\n\nb', Infinity)).toBe('a\n\nb')
  })
})
