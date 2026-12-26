/** What people wear in their pictures, when it is not what they always wear. Always covered: never underwear, swimwear or anything see-through, whoever asks. */

export const SLEEPWEAR = 'a soft plain cotton T-shirt'

/** The same person in other clothes, all of them. */
export const inOutfit = (look: string, wear: string) => `${look.replace(/,? wearing [^]*$/, '')}, wearing ${wear}`

// ------------------------------------------------------------------ asked for

const SHADES = 'black|white|cream|grey|gray|silver|gold|golden|red|crimson|burgundy|maroon|pink|purple|violet|lilac|blue|navy|teal|turquoise|green|emerald|olive|yellow|mustard|orange|coral|brown|beige|tan|dark|light|pale|bright|hot|baby|neon'
const KINDS = 'satin|silk|velvet|leather|denim|cotton|linen|lace|knitted|knit|woollen|wool|sequin|striped|floral|flowery|checked|polka-dot|fitted|tight|loose|oversized|cropped|crop|off-shoulder|backless|halter|strappy|sleeveless|long|short|little|mini|maxi|summer|evening|cocktail|wrap|slip|bodycon|pencil|tank|turtleneck|formal|elegant|fancy'
/** Said with something that covers the rest. */
const WITH: Record<string, string> = {
  top: 'and high-waisted dark jeans', blouse: 'and high-waisted dark jeans', shirt: 'and dark trousers', 't-shirt': 'and dark jeans', tshirt: 'and dark jeans', tee: 'and dark jeans', hoodie: 'and dark jeans', jumper: 'and dark jeans', sweater: 'and dark jeans', cardigan: 'over a plain top, and dark jeans',
  jacket: 'over a plain fitted top, and dark jeans', blazer: 'over a plain fitted top, and dark trousers', coat: 'over a plain fitted top, and dark trousers', skirt: 'and a plain fitted top', jeans: 'and a plain fitted top', trousers: 'and a plain fitted top', pants: 'and a plain fitted top', shorts: 'and a plain fitted top',
  dress: '', gown: '', saree: 'with its blouse', sari: 'with its blouse', lehenga: 'with its blouse and scarf', kurta: 'and matching trousers', suit: 'over a plain shirt', tuxedo: 'over a white shirt', jumpsuit: '', kimono: 'tied closed',
}
const PLURAL = /^(?:jeans|trousers|pants|shorts)$/
const WISH = new RegExp(`\\b(?:wear(?:ing)?|put on|change into|dress(?:ed)? (?:up )?in|try on|in|with|have|got)\\s+(?:(?:a|an|the|your|ur|some|that|this|something like a)\\s+)?((?:(?:${SHADES}|${KINDS})[\\s,-]+(?:and\\s+)?)*)(${Object.keys(WITH).join('|')})\\b`, 'i')
const BARE = /\b(?:see-?through|sheer|transparent|nothing (?:but|under\w*|else)|only|without|no (?:bra|panties|underwear|pants|top))\b/i

/**
 * "wear a pink top" becomes "a pink top and high-waisted dark jeans". Put together from the lists
 * above and nothing else, so no word a user made up ever gets near an image model.
 */
export function outfitWished(text: string): string | null {
  const plain = text.replace(/[’‘`]/g, "'")
  if (BARE.test(plain) || /\b(?:don't|do not|not|never|stop)\b[^.!?]{0,12}\bwear/i.test(plain)) return null
  const found = WISH.exec(plain)
  if (!found) return null
  // "what are you wearing with jeans" and "I'm in a suit" are not about dressing them.
  if (/\b(?:i'm|i am|im|i was|i)\s+(?:\w+\s+)?$/i.test(plain.slice(0, found.index))) return null
  const words = found[1].toLowerCase().split(/[\s,]+/).filter((word) => word && word !== 'and')
  const item = found[2].toLowerCase()
  if (!words.length && /^(?:in|with|have|got)\b/i.test(found[0])) return null
  const name = [...words, item].join(' ')
  return `${PLURAL.test(item) ? '' : /^[aeiou]/.test(name) ? 'an ' : 'a '}${name}${WITH[item] ? ` ${WITH[item]}` : ''}`
}

/** The last thing they asked for, of what they said lately. Oldest first. */
export const lastWish = (said: readonly string[]) => said.reduce<string | null>((wish, text) => outfitWished(text) ?? wish, null)
