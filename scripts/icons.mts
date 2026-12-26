/** Draws the app icons: the portal ring from the dock with a spark inside. Run with `node scripts/icons.mts`. */
import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const spark = (size: number) => {
  const waist = size * 0.13
  return `M0 ${-size}C${waist} ${-waist * 1.6} ${waist * 1.6} ${-waist} ${size} 0C${waist * 1.6} ${waist} ${waist} ${waist * 1.6} 0 ${size}C${-waist} ${waist * 1.6} ${-waist * 1.6} ${waist} ${-size} 0C${-waist * 1.6} ${-waist} ${-waist} ${-waist * 1.6} 0 ${-size}Z`
}

/** `scale` shrinks the mark for maskable icons, whose edges can be cut off. `corner` is 0 where the system rounds it. */
const icon = (scale: number, corner: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-256 -256 512 512">
  <defs>
    <radialGradient id="haze" r="0.62"><stop offset="0" stop-color="#4a0f2c"/><stop offset="0.6" stop-color="#1a0a18"/><stop offset="1" stop-color="#0a0a0c"/></radialGradient>
    <linearGradient id="tube" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff2e63"/><stop offset="1" stop-color="#a868ff"/></linearGradient>
    <filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="20"/></filter>
  </defs>
  <rect x="-256" y="-256" width="512" height="512" rx="${corner}" fill="url(#haze)"/>
  <g transform="scale(${scale})">
    <circle r="150" fill="none" stroke="url(#tube)" stroke-width="40" filter="url(#glow)"/>
    <circle r="150" fill="none" stroke="url(#tube)" stroke-width="26"/>
    <circle r="150" fill="none" stroke="#fff" stroke-opacity="0.85" stroke-width="7"/>
    <path d="${spark(96)}" fill="#ff2e63" filter="url(#glow)"/>
    <path d="${spark(92)}" fill="#fff"/>
  </g>
</svg>`

const png = (svg: string, size: number) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer()

/** An .ico is a small directory in front of ordinary PNG files. */
function ico(images: { size: number; data: Buffer }[]) {
  const header = Buffer.alloc(6 + images.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length
  images.forEach(({ size, data }, index) => {
    const at = 6 + index * 16
    header.writeUInt8(size, at)
    header.writeUInt8(size, at + 1)
    header.writeUInt16LE(1, at + 4)
    header.writeUInt16LE(32, at + 6)
    header.writeUInt32LE(data.length, at + 8)
    header.writeUInt32LE(offset, at + 12)
    offset += data.length
  })
  return Buffer.concat([header, ...images.map(({ data }) => data)])
}

const root = new URL('..', import.meta.url)
await mkdir(new URL('public/icons/', root), { recursive: true })
const rounded = icon(1, 112)
await writeFile(new URL('public/icons/icon-192.png', root), await png(rounded, 192))
await writeFile(new URL('public/icons/icon-512.png', root), await png(rounded, 512))
await writeFile(new URL('public/icons/maskable-512.png', root), await png(icon(0.78, 0), 512))
await writeFile(new URL('app/apple-icon.png', root), await png(icon(0.92, 0), 180))
// At tab size the mark needs all the room it can get.
const small = icon(1.18, 112)
await writeFile(new URL('app/favicon.ico', root), ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(small, size) })))))
console.log('Icons written.')
