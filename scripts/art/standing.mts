/** The people of After Dark without their backgrounds, all to the same measure. Run after `pnpm art:night`, on a Mac: `pnpm art:standing`. */
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { nightfolk } from '../../prisma/nightfolk'

const ROOT = path.resolve(import.meta.dirname, '../..')
/** From the top of the head down. Below this some of them end at a table. */
const SIZE = { width: 900, height: 1180 }
const temp = await mkdtemp(path.join(tmpdir(), 'standing-'))
const folder = (slug: string) => path.join(ROOT, 'public/media/spirits', slug)

await Promise.all(nightfolk.map(({ slug }) => sharp(path.join(folder(slug), 'teaser.webp')).png().toFile(path.join(temp, `${slug}-in.png`))))
execFileSync('swift', [path.join(import.meta.dirname, 'cut.swift'), ...nightfolk.flatMap(({ slug }) => [path.join(temp, `${slug}-in.png`), path.join(temp, `${slug}.png`)])], { stdio: 'inherit' })
for (const { slug } of nightfolk) {
  const { data, info } = await sharp(path.join(temp, `${slug}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  let top = 0
  while (top < info.height - SIZE.height && !data.subarray(top * info.width * 4, (top + 1) * info.width * 4).some((value, index) => index % 4 === 3 && value > 128)) top++
  await sharp(data, { raw: info }).extract({ left: 0, top: Math.max(0, top - 6), ...SIZE }).webp({ quality: 84 }).toFile(path.join(folder(slug), 'standing.webp'))
}
await rm(temp, { recursive: true })
