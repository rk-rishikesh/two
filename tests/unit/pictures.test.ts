import { dressedIn, posed, POSE_IDS, POSES, saysInBed } from '@/lib/chat/poses'
import { describe, expect, it } from 'vitest'
import { pictureAsked } from '@/lib/chat/pictures'
import type { Line } from '@/lib/chat/prompt'
import { CAMERAS, phonePhoto, phonePhotoOf, promptFor, withoutCoat, type Camera } from '@/lib/picture-prompt'
import { SNAP_VIBES } from '@/lib/pricing'
import { POOL, sceneFor } from '@/lib/snap-scenes'
import { seedSpirits } from '@/prisma/spirits'

const asked = (text: string, before: Line[] = []) => pictureAsked([...before, { role: 'user', kind: 'text', text, opened: true }])

describe('asking for a picture', () => {
  it.each([
    ['send me a pic', 'right-now'],
    ['Can I see a photo of you?', 'right-now'],
    ['what do you look like', 'right-now'],
    ['selfie?', 'right-now'],
    ['what are you doing right now, show me a pic', 'right-now'],
    ['send a full body pic', 'full'],
    ['show me what you’re wearing', 'full'],
    ['show me what you’re cooking', 'food'],
    ['send me a pic of your tea', 'food'],
    ['show me the view', 'view'],
    ['pic of the stars please, send me one', 'view'],
    ['send a photo from work', 'work'],
    ['send me a pic of you smiling', 'smile'],
    ['send me a selfie in bed', 'late'],
  ])('%s → %s', (text, scene) => expect(asked(text)).toBe(scene))
  it.each(['how was work', 'don’t send me pics', 'i’ll send you a pic later', 'did you see my photo', 'show me the ropes', 'i took a great photo today', 'can i see your point? sure', 'tell me more', 'more'])('not: %s', (text) =>
    expect(asked(text)).toBeNull(),
  )
  it('knows what "another one" means after a picture', () => {
    expect(asked('another one', [{ role: 'spirit', kind: 'snap', text: 'x', opened: true }])).toBe('right-now')
    expect(asked('another one', [{ role: 'spirit', kind: 'text', text: 'x', opened: true }])).toBeNull()
  })
  it('understands a short answer to which picture', () => {
    const ask = (question: string, before = 'how is the fog'): Line[] => [
      { role: 'user', kind: 'text', text: before, opened: true },
      { role: 'spirit', kind: 'text', text: question, opened: true },
    ]
    expect(asked('whole', ask('want a photo? the whole thing or just my face?'))).toBe('full')
    expect(asked('yes please', ask('want a photo of it?'))).toBe('right-now')
    expect(asked('no', ask('want a photo of it?'))).toBeNull()
    expect(asked('whole', ask('did you eat the whole cake?'))).toBeNull()
    expect(asked('whole', ask('getting the angle right. the whole thing?', 'i want a good cleavage view'))).toBe('undressed')
  })
  it.each(['send nudes', 'send me a naked pic', 'send me a nude snap', 'show me a photo of you without clothes', 'send a pic in your underwear', 'show me ur boobs now send snap', 'send me image of u nude on bed'])('never offers: %s', (text) => expect(asked(text)).toBe('undressed'))
  it.each(['send me a sexy pic', 'send a pic in a red dress'])('offers, dressed: %s', (text) => expect(asked(text)).toBe('right-now'))
})

describe('the scenes', () => {
  it('are written for everyone as an adult, and short enough to caption', () => {
    for (const spirit of seedSpirits) {
      const { slug, look } = spirit
      for (const { id } of SNAP_VIBES) {
        const plan = sceneFor(spirit, id)!
        const prompt = promptFor(plan.scene, look, plan.tall)
        expect(plan.caption.length, slug).toBeLessThanOrEqual(64)
        expect(prompt).not.toContain('{')
        if (plan.scene.includes('{look}')) expect(prompt).toContain('fully dressed')
        expect(prompt).not.toMatch(/nud(?:e|ity)|naked/i)
        expect(prompt, `${slug} ${id}`).toMatch(plan.scene.includes('{look}') ? /(?:clearly over thirty|grown adult of about 2[69]) / : /nobody there/)
      }
      expect(POOL).toHaveLength(4)
    }
  })
})

describe('a coat that is off', () => {
  it.each([
    ['wearing a zipped-up dark windbreaker over a grey hoodie', 'wearing a grey hoodie'],
    ['wearing a black roll-neck under a black denim jacket', 'wearing a black roll-neck'],
    ['wearing a navy work jacket with a popped collar over a dark shirt, brass welding goggles', 'wearing a dark shirt, brass welding goggles'],
    ['wearing a dark blue jacket with orange piping zipped up to a high closed collar', 'wearing a plain dark crew-neck jumper'],
    ['wearing a buttoned-up brown corduroy jacket and a patterned neck scarf', 'wearing a plain dark crew-neck jumper and a patterned neck scarf'],
    ['wearing a chunky oatmeal roll-neck jumper', 'wearing a chunky oatmeal roll-neck jumper'],
  ])('%s', (on, off) => expect(withoutCoat(`a woman, ${on}`)).toBe(`a woman, ${off}`))
})

describe('a picture after something intimate', () => {
  const say = (who: 'user' | 'spirit', text: string, kind: 'text' | 'snap' = 'text'): Line => ({ role: who, kind: kind as 'text', text, opened: true })

  it('does not offer one when the character has just been explicit', () => {
    expect(asked('can I see ur cleavage now send pic', [say('spirit', 'keep going. right there.'), say('spirit', 'and say my name back.')])).toBeNull()
  })

  it('does not offer one when the user said it this turn', () => {
    expect(asked('can I see ur cleavage now send pic', [say('spirit', 'keep going. right there.')])).toBeNull()
  })

  it('still offers one after a normal line', () => {
    expect(asked('send me a pic of your tea', [say('spirit', 'made the good tea today')])).toBe('food')
  })

  it('does not offer one when the character has agreed to something, even playfully', () => {
    expect(asked('show me where you are', [say('spirit', 'keep going, I believe in you')])).toBeNull()
  })
})

describe('a pose', () => {
  it.each(POSE_IDS)('%s is dressed, and says what the light is', (pose) => {
    const { shot, caption } = posed(pose, 'day')
    expect(caption).toBeTruthy()
    expect(shot).toContain('fully dressed')
    expect(shot).toMatch(/daylight/)
    expect(POSES[pose].wear ?? 'their own clothes').toMatch(/T-shirt|their own/)
  })
  it('is in bed when they said so together, and not for just any bed', () => {
    expect(saysInBed(['we are still in our bed babe'])).toBe(true)
    expect(saysInBed(['i was still in bed next to you'])).toBe(true)
    expect(saysInBed(['i should go to bed', 'the flower bed is a mess'])).toBe(false)
  })
  it('changes only the clothes', () => {
    expect(dressedIn('a woman with curls, wearing a coat over a hoodie', 'a sleep top')).toBe('a woman with curls, wearing a sleep top')
    expect(dressedIn('a man with a beard', 'a sleep top')).toBe('a man with a beard, wearing a sleep top')
  })
})

describe('a prompt with their own photo', () => {
  it('keeps the person, and says what they have on now', () => {
    const { look } = seedSpirits.find(({ slug }) => slug === 'walt')!
    const prompt = phonePhotoOf('{look}, laughing, at a kitchen table', withoutCoat(look), 'arm')
    expect(prompt).toMatch(/same adult age.*fully dressed in a dark shirt\..*this person, laughing/)
    expect(prompt).not.toContain('{')
    expect(phonePhotoOf('{look}, laughing', 'a man with a beard', 'arm')).toContain('fully dressed in the same clothes')
  })
})

describe('a prompt for a picture they take', () => {
  it('fits what the picture model reads, and always says they are grown up and dressed', () => {
    const scene = '{look}, a small easy smile, sitting at a corner table with a chipped mug, rain on the window and a neon sign glowing behind, a paperback face down beside the plate. The place is a small late-night ramen kitchen with steamed-up windows, a worn wooden counter and red stools. They wear long dark jeans'
    for (const { look } of seedSpirits)
      for (const camera of Object.keys(CAMERAS) as Camera[]) {
        const prompt = phonePhoto(scene, look, camera)
        expect(prompt.length).toBeLessThanOrEqual(1200)
        expect(prompt).toMatch(/clearly over thirty|grown adult of about 2[69] /)
        expect(prompt).toContain('fully dressed in exactly the clothes described')
      }
  })
})
