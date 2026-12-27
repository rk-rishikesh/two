/** Everyone speaks with this model, in their intro and in chat. */
export const VOICE_MODEL = 'Kokoro-82M'

/** Off for now: people are only heard in chats. On, cards on the People page have a voice button. */
export const VOICE_OUTSIDE_CHATS: boolean = false

/** For people made in the app, who get one of these when they are made. */
export const VOICE_BY_GENDER = {
  WOMAN: ['af_alloy', 'af_aoede', 'af_jessica', 'af_river', 'bf_lily', 'bf_alice'],
  MAN: ['am_echo', 'am_eric', 'am_liam', 'am_michael', 'bm_daniel'],
  NON_BINARY: ['af_river', 'am_echo', 'af_alloy', 'am_liam'],
} as const

/**
 * Stock voices that come with the model, never a copy of a real person's. The first letter is the
 * accent (a: American, b: British) and the second the kind of voice.
 */
export const VOICES: Record<string, string> = {
  jonah: 'am_michael',
  noor: 'bf_emma',
  walt: 'bm_george',
  bee: 'af_alloy',
  selene: 'bf_isabella',
  omar: 'bm_lewis',
  juno: 'af_bella',
  wren: 'am_echo',
  mika: 'af_nova',
  dev: 'am_puck',
  zuri: 'af_kore',
  leo: 'bm_fable',
  kai: 'am_fenrir',
  amara: 'af_heart',
  tess: 'af_sarah',
  ash: 'am_eric',
  rio: 'am_liam',
  ivy: 'bf_alice',
  priya: 'bf_lily',
  theo: 'bm_daniel',
  kit: 'af_river',
  margot: 'af_aoede',
}
