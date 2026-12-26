/**
 * Holds streamed text back until a clause is complete, so the safety rules always see whole
 * phrases. "she's fif" means nothing; "she's fifteen," does.
 */
export function createClauseBuffer(maxHeld = 90) {
  let buffer = ''
  const boundary = /[.!?…,;:\n—]["'”’)\]*]*(?=\s)|\n/g
  return {
    push(delta: string): string {
      buffer += delta
      let cut = 0
      for (const match of buffer.matchAll(boundary)) cut = match.index + match[0].length
      if (!cut && buffer.length > maxHeld) cut = buffer.lastIndexOf(' ')
      if (cut <= 0) return ''
      const ready = buffer.slice(0, cut)
      buffer = buffer.slice(cut)
      return ready
    },
    flush(): string {
      const rest = buffer
      buffer = ''
      return rest
    },
  }
}
