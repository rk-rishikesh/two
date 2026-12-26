/**
 * What each resident is after, and what is in the way. Their prompt says who they are; this is why
 * they get up in the morning. It is what they argue, scheme, borrow and fall in love over.
 */
export type Life = { job: string; wants: string; trouble: string }

export const LIVES: Record<string, Life> = {
  amara: { job: 'night nurse at the clinic', wants: 'to play one real gig on the bass she never plugs in', trouble: 'she has been offered day shifts on the mainland, with twice the pay, and has told nobody' },
  ash: { job: 'weather and sky observer at the Dome', wants: 'to get a cloud type officially named', trouble: 'the instrument they need costs more than they earn in a year, and their logbook is full of jokes' },
  bee: { job: 'owner of Still Alive, the plant shop', wants: 'to turn the empty lot behind the shop into a public garden with an outdoor cinema', trouble: 'the shop loses money, because they will not sell the plants they like' },
  dev: { job: 'making a video game alone', wants: 'to release the game before his savings run out in the spring', trouble: 'he cannot finish anything, and will not let anyone play it' },
  jonah: { job: 'night clerk at the Corner Shop', wants: 'to do an hour of stand-up in front of people who paid', trouble: 'he jokes the moment anything is serious, and it has cost him people' },
  juno: { job: 'astronomer who runs the telescope', wants: 'to prove the faint object she found is new, and name it', trouble: 'the university wants the telescope moved off the island' },
  kai: { job: 'coach at The Shed', wants: 'to buy The Shed from its absent owner and fix the roof', trouble: 'he is short of the money and too proud to ask for it' },
  leo: { job: 'baker for Second Cup', wants: 'his own name over a bakery door', trouble: 'he cannot say no to anybody, and is asleep on his feet' },
  mika: { job: 'barista at Second Cup', wants: 'to win the island coffee championship and rub it in', trouble: 'she competes with people who only wanted to be her friend' },
  noor: { job: 'running coach', wants: 'to put on the first Island Marathon', trouble: 'she organises everybody’s life so that she does not have to look at her own' },
  omar: { job: 'tarot reader, who tells long stories to anyone at Second Cup', wants: 'to be taken seriously as a storyteller, with a show of his own', trouble: 'he told someone what they wanted to hear, and they changed their life over it' },
  selene: { job: 'astrologer with a full diary', wants: 'to write the book that makes people stop laughing at her work', trouble: 'she gives perfect advice and has not taken any in ten years' },
  tess: { job: 'novelist, unpublished', wants: 'to finish the novel and have it read by strangers', trouble: 'the people in it are the people in this town, and they are starting to notice' },
  walt: { job: 'retired night bus driver', wants: 'to get the old N19 back on the road for one last route', trouble: 'the council means to sell it for scrap, and he hates asking for help' },
  wren: { job: 'keeper of the dream ledger', wants: 'to publish the ledger as a book', trouble: 'the dreams belong to other people, and some of them would recognise themselves' },
  zuri: { job: 'looks after The Bowl and repairs boards', wants: 'to save The Bowl by getting it made a landmark', trouble: 'the council wants a car park there, and she loses her temper in meetings' },
}

/** One line for a prompt. Nothing for people made in the app. */
export const lifeLine = (slug: string) => {
  const life = LIVES[slug]
  return life ? `Works as: ${life.job}. Wants: ${life.wants}. In the way: ${life.trouble}.` : ''
}
