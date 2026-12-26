const MOST = 4

/** The first `most` texts, exactly as written. */
export function firstParts(text: string, most: number): string {
  const gaps = [...text.matchAll(/(?<=\S)\s*\n\s*\n(?=\s*\S)/g)]
  return gaps.length < most ? text : text.slice(0, gaps[most - 1].index)
}

/** One stored message can be several texts in a row. An empty line is where the next one starts. */
export function partsOf(text: string): string[] {
  const parts = text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
  return parts.length > MOST ? [...parts.slice(0, MOST - 1), parts.slice(MOST - 1).join('\n')] : parts
}
