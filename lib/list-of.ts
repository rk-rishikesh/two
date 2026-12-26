/** "Bee", "Bee and Jonah", "Bee, Jonah and Walt" */
export const listOf = (names: readonly string[]) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)
