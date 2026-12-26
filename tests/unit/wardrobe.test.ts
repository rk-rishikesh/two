import { describe, expect, it } from 'vitest'
import { inOutfit, lastWish, outfitWished } from '@/lib/wardrobe'
import { seedSpirits } from '@/prisma/spirits'

describe('asking for an outfit', () => {
  it.each([
    ['wear a pink top', 'a pink top and high-waisted dark jeans'],
    ['can you put on that green saree', 'a green saree with its blouse'],
    ['send me a pic in a red satin dress', 'a red satin dress'],
    ['wear your black leather jacket pls', 'a black leather jacket over a plain fitted top, and dark jeans'],
    ['try on an orange skirt', 'an orange skirt and a plain fitted top'],
  ])('%s → %s', (text, wear) => expect(outfitWished(text)).toBe(wear))
  it.each(['wear nothing but a red top', 'wear a sheer black dress', 'wear lingerie', 'wear a bikini', 'take off your pink top', 'don’t wear a dress', 'i’m in a black suit today', 'how was work'])('not: %s', (text) => expect(outfitWished(text)).toBeNull())
  it('keeps the latest one', () => expect(lastWish(['wear a pink top', 'nice', 'now wear a blue dress', 'cute'])).toBe('a blue dress'))
  it('goes over what they normally wear', () => {
    for (const { slug, look } of seedSpirits) expect(inOutfit(look, 'a blue dress').match(/wearing/g), slug).toHaveLength(1)
  })
})
