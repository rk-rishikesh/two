/**
 * Renders the placeholder pictures, with no AI: `pnpm placeholders` for everything,
 * `pnpm placeholders walt teaser` for one shot, `pnpm placeholders --sheet out.png` for a quick contact sheet.
 *
 * Avatars, teasers and stories land in public/media. The pictures people ask for land in
 * media/private, which is not in git, and are only served by /api/snap/[id]/media.
 */
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { chromium, type Page } from '@playwright/test'
import sharp from 'sharp'
import { forgetResized } from './forget.mts'
import { identities, overrides, shots, type Identity, type Shot } from './cast.mts'

const ROOT = path.resolve(import.meta.dirname, '../..')
const PUBLIC_SHOTS = new Set(['teaser', 'story'])
const WIDTH = 900
const HEIGHT = 1600

type Uniforms = Record<string, number | number[]>

function uniformsFor(id: Identity, shot: Shot, aa: number): { floats: Uniforms; ints: Record<string, number> } {
  const [key, rim] = shot.swap ? [id.rim, id.key] : [id.key, id.rim]
  return {
    ints: { uHair: id.hair, uWear: id.wear, uPlace: id.place, uAA: aa },
    floats: {
      uKey: key, uRim: rim, uFill: id.fill, uSkin: id.skin, uHairCol: id.hairCol, uCloth: id.cloth,
      uHead: shot.head, uCam: shot.cam, uPan: shot.pan ?? [0, 0], uKeyDir: shot.keyDir, uRimDir: shot.rimDir,
      uFace: [id.face[0], id.face[1], shot.eyes ?? 0, id.face[2]],
      uKeyI: shot.keyI ?? 2.1, uRimI: shot.rimI ?? 3.0, uSeed: shot.seed,
      uRain: shot.rain ?? 0, uFlash: shot.flash ?? 0, uWind: id.wind ?? 0,
    },
  }
}

async function setup(page: Page, frag: string) {
  await page.setContent('<canvas id="c"></canvas>')
  // tsx wraps named functions in this helper, which the page does not have.
  await page.evaluate('globalThis.__name = (fn) => fn')
  const error = await page.evaluate((source) => {
    const canvas = document.getElementById('c') as HTMLCanvasElement
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false })
    if (!gl) return 'WebGL2 is not available in this browser'
    const compile = (type: number, text: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, text)
      gl.compileShader(s)
      return s
    }
    const vs = compile(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}')
    const fs = compile(gl.FRAGMENT_SHADER, source)
    const program = gl.createProgram()!
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      return gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(program) || 'link failed'
    }
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    Object.assign(window, { gl, program })
    return null
  }, frag)
  if (error) throw new Error(error)
}

async function draw(page: Page, width: number, height: number, u: ReturnType<typeof uniformsFor>): Promise<Buffer> {
  const url = await page.evaluate(
    ({ width, height, floats, ints }) => {
      const { gl, program } = window as unknown as { gl: WebGL2RenderingContext; program: WebGLProgram }
      const canvas = gl.canvas as HTMLCanvasElement
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
      const at = (name: string) => gl.getUniformLocation(program, name)
      gl.uniform2f(at('uRes'), width, height)
      for (const [name, v] of Object.entries(ints)) gl.uniform1i(at(name), v)
      for (const [name, v] of Object.entries(floats)) {
        if (typeof v === 'number') gl.uniform1f(at(name), v)
        else if (v.length === 2) gl.uniform2fv(at(name), v)
        else if (v.length === 3) gl.uniform3fv(at(name), v)
        else gl.uniform4fv(at(name), v)
      }
      // Small tiles keep each draw call well under the GPU watchdog.
      gl.enable(gl.SCISSOR_TEST)
      const step = 160
      const px = new Uint8Array(4)
      for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
          gl.scissor(x, y, step, step)
          gl.drawArrays(gl.TRIANGLES, 0, 3)
        }
        gl.readPixels(0, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      }
      return canvas.toDataURL('image/png')
    },
    { width, height, ...u },
  )
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
}

const shotFor = (slug: string, name: string): Shot => ({ ...shots[name], ...overrides[slug]?.[name] })

async function writeShot(slug: string, name: string, png: Buffer) {
  const isPublic = PUBLIC_SHOTS.has(name)
  const dir = path.join(ROOT, isPublic ? 'public/media/spirits' : 'media/private/spirits', slug)
  const publicDir = path.join(ROOT, 'public/media/spirits', slug)
  await Promise.all([mkdir(dir, { recursive: true }), mkdir(publicDir, { recursive: true })])
  await sharp(png).webp({ quality: 84 }).toFile(path.join(dir, `${name}.webp`))

  if (name === 'teaser') {
    await sharp(png)
      .extract({ left: 170, top: 250, width: 620, height: 620 })
      .resize(320, 320)
      .webp({ quality: 84 })
      .toFile(path.join(publicDir, 'avatar.webp'))
  }
}

async function main() {
  const args = process.argv.slice(2)
  const sheetAt = args.indexOf('--sheet')
  const sheet = sheetAt >= 0 ? args.splice(sheetAt, 2)[1] : null
  const slugs = Object.keys(identities).filter((s) => !args.some((a) => a in identities) || args.includes(s))
  const names = Object.keys(shots).filter((s) => !args.some((a) => a in shots) || args.includes(s))

  const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] })
  try {
    const page = await browser.newPage()
    await setup(page, await readFile(path.join(import.meta.dirname, 'spirit.frag'), 'utf8'))

    if (sheet) {
      const [w, h] = [270, 480]
      const cells = []
      for (const [y, slug] of slugs.entries()) {
        for (const [x, name] of names.entries()) {
          cells.push({ input: await draw(page, w, h, uniformsFor(identities[slug], shotFor(slug, name), 1)), left: x * w, top: y * h })
        }
      }
      await sharp({ create: { width: w * names.length, height: h * slugs.length, channels: 3, background: '#000' } })
        .composite(cells)
        .png()
        .toFile(sheet)
      return
    }

    for (const slug of slugs) {
      for (const name of names) {
        const png = await draw(page, WIDTH, HEIGHT, uniformsFor(identities[slug], shotFor(slug, name), 2))
        await writeShot(slug, name, png)
        console.log(`${slug}/${name}`)
      }
    }
  } finally {
    await browser.close()
  }
}

await main()
await forgetResized(ROOT)
