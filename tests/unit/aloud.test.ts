import { describe, expect, it } from 'vitest'
import { asksForVoice, asSpoken, wantsVoice } from '@/lib/chat/aloud'
import type { Line } from '@/lib/chat/prompt'
import { toMp3 } from '@/lib/llm/speech'
import { VOICE_BY_GENDER, VOICES } from '@/lib/voices'
import { seedSpirits } from '../../prisma/spirits'
import { wav } from '../helpers/wav'

const said = (text: string, before: Line[] = []): Line[] => [...before, { role: 'user', kind: 'text', text, opened: true }]
const cards: Line = { role: 'spirit', kind: 'cards', text: 'The Moon (x)', opened: true }

describe('when a reply is spoken', () => {
  it.each(['send me a voice note', 'can i hear your voice', 'say that out loud', 'I want to hear you'])('when asked: %s', (text) => {
    expect(asksForVoice(text)).toBe(true)
    expect(wantsVoice(said(text), 1)).toBe(true)
  })
  it.each(['no voice notes please', 'don’t send voice notes', 'i can’t listen right now, no audio', 'what are you cooking', 'i hear your point'])('not when: %s', (text) => {
    expect(wantsVoice(said(text), 1)).toBe(false)
  })
  it('now and then, and when it matters', () => {
    expect(wantsVoice(said('what are you cooking'), 7)).toBe(false)
    expect(wantsVoice(said('what are you cooking'), 8)).toBe(true)
    expect(wantsVoice(said('my dog is in hospital'), 5)).toBe(true)
  })
  it('never as a surprise once someone said no, until they ask', () => {
    const no = said('please don’t send voice notes')
    expect(wantsVoice(said('what are you cooking', no), 8)).toBe(false)
    expect(wantsVoice(said('ok what are you cooking', said('actually send me a voice note', no)), 8)).toBe(true)
  })
  it('never for a reading', () => expect(wantsVoice(said('what does it mean', [cards]), 8)).toBe(false))
})

it('drops what cannot be said', () => {
  expect(asSpoken('*leans in* Well, hello 😏❤️. That was **bold**.\n\nSit.')).toBe('Well, hello. That was bold. Sit.')
})

/** From the voice's own schema, December 2026. */
const KOKORO = 'af_heart af_alloy af_aoede af_bella af_jessica af_kore af_nicole af_nova af_river af_sarah af_sky am_adam am_echo am_eric am_fenrir am_liam am_michael am_onyx am_puck bf_alice bf_emma bf_isabella bf_lily bm_daniel bm_fable bm_george bm_lewis'.split(' ')

describe('voices', () => {
  it('cover everyone, and are all ones the model has', () => {
    expect(Object.keys(VOICES).sort()).toEqual(seedSpirits.map(({ slug }) => slug).sort())
    // English ones, for a grown woman or man.
    for (const voice of [...Object.values(VOICES), ...Object.values(VOICE_BY_GENDER).flat()]) expect(KOKORO).toContain(voice)
    expect(new Set(Object.values(VOICES)).size).toBe(seedSpirits.length)
  })
  it('are made small enough for a phone', async () => {
    const { audio, ms } = await toMp3(wav(2000))
    expect(ms).toBe(2000)
    expect(audio[0]).toBe(0xff)
    expect(audio.length).toBeLessThan(18_000)
  })
  it('are refused when they are not sound', async () => {
    await expect(toMp3(Buffer.from('{"error":"no"}'))).rejects.toThrow('not a WAV')
    await expect(toMp3(wav(100))).rejects.toThrow('100 ms')
  })
})
