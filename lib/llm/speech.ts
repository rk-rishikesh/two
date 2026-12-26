const KBPS = 56
/** Longer than anything a character is asked to say, so a model sending noise is caught. */
const MAX_MS = 45_000
const MIN_MS = 400

export type Recording = { audio: Uint8Array<ArrayBuffer>; ms: number }

/** Finds the samples by walking the chunks. Models that stream leave the sizes in the header wrong. */
function readWav(file: Buffer): { rate: number; samples: Int16Array } {
  if (file.toString('latin1', 0, 4) !== 'RIFF') throw new Error('sent something that is not a WAV')
  let rate = 0
  let isFloat = false
  for (let at = 12; at + 8 <= file.length; ) {
    const name = file.toString('latin1', at, at + 4)
    const size = file.readUInt32LE(at + 4)
    const start = at + 8
    if (name === 'fmt ') {
      const bits = file.readUInt16LE(start + 14)
      // 3 is floating point, and 65534 says the real answer is in the bit depth.
      isFloat = bits === 32
      if (file.readUInt16LE(start + 2) !== 1 || !(bits === 16 || (isFloat && file.readUInt16LE(start) !== 1))) throw new Error('sent a WAV that is not mono, in 16 bits or floats')
      rate = file.readUInt32LE(start + 4)
    }
    if (name === 'data') {
      const width = isFloat ? 4 : 2
      const length = Math.floor(Math.min(size, file.length - start) / width)
      const samples = new Int16Array(length)
      for (let index = 0; index < length; index++) samples[index] = isFloat ? Math.max(-1, Math.min(1, file.readFloatLE(start + index * 4))) * 32_767 : file.readInt16LE(start + index * 2)
      if (!rate) break
      return { rate, samples }
    }
    at = start + size + (size % 2)
  }
  throw new Error('sent a WAV without sound')
}

/** Low-pass, so halving the rate does not fold the hiss of an S back into the voice. */
const TAPS = 31
const FILTER = Array.from({ length: TAPS }, (_, index) => {
  const x = index - (TAPS - 1) / 2
  const sinc = x === 0 ? 0.5 : Math.sin((Math.PI * x) / 2) / (Math.PI * x)
  return sinc * (0.54 - 0.46 * Math.cos((2 * Math.PI * index) / (TAPS - 1)))
})

function halve(samples: Int16Array): Int16Array {
  const half = new Int16Array(samples.length >> 1)
  for (let index = 0; index < half.length; index++) {
    let sum = 0
    for (let tap = 0; tap < TAPS; tap++) sum += (samples[index * 2 + tap - (TAPS >> 1)] ?? 0) * FILTER[tap]
    half[index] = Math.max(-32768, Math.min(32767, Math.round(sum)))
  }
  return half
}

/** Voices come as WAV, at 48 KB a second or more. This makes it 7. */
export async function toMp3(file: Buffer): Promise<Recording> {
  let { rate, samples } = readWav(file)
  const ms = Math.round((samples.length / rate) * 1000)
  if (ms < MIN_MS || ms > MAX_MS) throw new Error(`sent something ${ms} ms long`)
  if (rate === 48_000) [rate, samples] = [24_000, halve(samples)]
  // What this package gives to `require` is empty, and scripts run as CommonJS.
  const { Mp3Encoder } = await import('@breezystack/lamejs')
  const encoder = new Mp3Encoder(1, rate, KBPS)
  const audio = Buffer.concat([encoder.encodeBuffer(samples), encoder.flush()].map((part) => Buffer.from(part)))
  return { audio: new Uint8Array(audio), ms }
}
