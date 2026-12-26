/** Everyone speaks with this model, in their intro and in chat. */
export const VOICE_MODEL = 'tts-inworld-1-5-max'

/** Off for now: people are only heard in chats. On, the news is read out loud and cards on Discover have a voice button. */
export const VOICE_OUTSIDE_CHATS: boolean = false

/** For people made in the app, who get one of these when they are made. */
export const VOICE_BY_GENDER = {
  WOMAN: ['Ashley', 'Olivia', 'Sarah', 'Luna', 'Priya', 'Elizabeth'],
  MAN: ['Alex', 'Mark', 'Edward', 'Theodore', 'Ronald'],
  NON_BINARY: ['Olivia', 'Theodore', 'Luna', 'Alex'],
} as const

/**
 * Stock voices from the model's maker, never a copy of a real person's. There are fourteen, and
 * Pixie sounds too young for this town.
 */
export const VOICES: Record<string, string> = {
  jonah: 'Alex',
  noor: 'Priya',
  walt: 'Craig',
  bee: 'Olivia',
  selene: 'Elizabeth',
  omar: 'Ronald',
  juno: 'Sarah',
  wren: 'Theodore',
  mika: 'Sarah',
  dev: 'Alex',
  zuri: 'Olivia',
  leo: 'Theodore',
  kai: 'Mark',
  amara: 'Ashley',
  tess: 'Priya',
  ash: 'Alex',
}
