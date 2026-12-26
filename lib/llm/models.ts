/** The gateway accepts display names, but not the "(free)" suffix. */
export const cleanName = (name: string) => name.replace(/\s*\(free\)\s*$/i, '').trim()

/** "google/gemma-4-26b-a4b" and "Gemma 4 26B A4B" both become "gemma426ba4b". */
export const modelKey = (name: string) =>
  cleanName(name)
    .toLowerCase()
    .replace(/^.*\//, '')
    .replace(/[-:]free$/, '')
    .replace(/[^a-z0-9]/g, '')
