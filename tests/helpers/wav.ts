/** A second of a tone, the way sellers send it: with a size in the header that is not true. */
export const wav = (ms = 1000, rate = 48_000, claimed = 0xffffffff) => {
  const samples = Math.round((rate * ms) / 1000)
  const file = Buffer.alloc(44 + samples * 2)
  file.write('RIFF', 0, 'latin1')
  file.writeUInt32LE(0xffffffff, 4)
  file.write('WAVEfmt ', 8, 'latin1')
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(rate, 24)
  file.writeUInt32LE(rate * 2, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36, 'latin1')
  file.writeUInt32LE(claimed, 40)
  for (let index = 0; index < samples; index++) file.writeInt16LE(Math.round(9000 * Math.sin((index / rate) * 2 * Math.PI * 220)), 44 + index * 2)
  return file
}
