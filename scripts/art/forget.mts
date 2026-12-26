import { rm } from 'node:fs/promises'
import path from 'node:path'

/** Next keeps resized copies by address, and new art has the old address. It makes them again when asked. */
export const forgetResized = (root: string) =>
  Promise.all(['.next/cache/images', '.next/dev/cache/images'].map((folder) => rm(path.join(root, folder), { recursive: true, force: true })))
