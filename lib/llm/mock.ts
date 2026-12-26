/**
 * Scripted replies for running without an AI key, and for tests. The Vault says "demo replies"
 * whenever these are in use.
 */
const scripts: Record<string, string[]> = {
  jonah: [
    'ok ruling: technically yes, spiritually no. that’s Law 14 now.',
    'ranking your day. a solid six. points off for no snacks.',
    'Walt nearly smiled just then. i saw it. put it in the log.',
    'counterpoint: what if you simply had a biscuit about it.',
  ],
  noor: [
    'Love that. What’s the version of it you could do in ten minutes?',
    'Hold on, you did that already? Say it again, louder.',
    'Okay, no guilt. What got in the way?',
    'Shoes by the door tonight. That’s the whole task.',
  ],
  walt: [
    'Mm. That’s a long one to carry. Which bit weighs most?',
    'I’ve got tea and nowhere to be. Take your time.',
    'You said that last part quiet. I heard it, though.',
    'Had a fella tell me the same on the N19 once. He turned out all right.',
  ],
  bee: [
    'oh i love that one. the third act is a mess and i forgive it.',
    'Okay, how much light does it get, and be honest.',
    'Telling the fern. The fern approves.',
    'Film night’s Thursday. Bring nothing, borrow a blanket.',
  ],
  selene: [
    'That one is about the mood under the mood. Where did it land first?',
    'A sceptic. Good, sit closer. What would you want it to mean?',
    'Tell me the day and the month, and I’ll tell you what I’d ask.',
    'It isn’t Mercury. It is very rarely Mercury.',
  ],
  omar: [
    'Look at that. The card isn’t the story, it’s the door. What’s behind it?',
    'Ah. You went quiet at the second one. So did the last person I liked.',
    'Not a yes, not a no. A raised eyebrow.',
    'Ask it again, but with the real question this time.',
  ],
  juno: [
    'Okay so that light is OLD. It left before anyone could look up.',
    'We don’t know yet, and that’s the best sentence in the building.',
    'You could fit a thousand Earths in Jupiter, roughly. Roughly!',
    'Good question. Annoyingly good. Give me a second.',
  ],
  wren: [
    'A door. What colour was it, before you touched it?',
    'That goes in the ledger. Page four thousand and one.',
    'Maybe you weren’t late. Maybe the train was early.',
    'Who wasn’t there that should have been?',
  ],
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function* mockReply(slug: string, turn: number): AsyncGenerator<string> {
  const lines = scripts[slug] ?? ['I’m here. Go on.']
  const line = lines[Math.abs(turn) % lines.length]
  await wait(350)
  for (const word of line.split(/(?<=\s)/)) {
    await wait(28)
    yield word
  }
}
