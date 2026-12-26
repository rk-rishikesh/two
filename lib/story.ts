/**
 * How everybody gets to town: a short film that Walt tells. Each line has a picture and a recording of
 * its own, so the picture changes when he does. After changing a line, record it again with
 * `pnpm voices:story`.
 */
export type Shot = { id: string; picture: string; line: string; /** Which way the camera drifts. */ camera: 'in' | 'out' | 'left' | 'right' }
export const FILM = [
  { id: 'evening', picture: 'seats', line: 'Evening. Sit anywhere you like.', camera: 'in' },
  { id: 'walt', picture: 'walt', line: 'I’m Walt. I drove this bus for thirty years, and this is her last run.', camera: 'left' },
  { id: 'town', picture: 'town', line: 'There’s a little town at the end of the line. Everybody knows everybody, and nobody sleeps much.', camera: 'out' },
  { id: 'like', picture: 'walt', line: 'I think you’ll like it.', camera: 'in' },
  { id: 'engine', picture: 'stuck', line: 'Ah. That was the engine.', camera: 'out' },
  { id: 'tomorrow', picture: 'stuck', line: 'Well, there’s no other bus until tomorrow.', camera: 'in' },
  { id: 'kettle', picture: 'lights', line: 'But look, the lights are on down there, and somebody always has the kettle on.', camera: 'right' },
  { id: 'come', picture: 'walk', line: 'Come on. I’ll walk you in.', camera: 'in' },
] as const satisfies readonly Shot[]
/** The bus gives up before this one. */
export const BANG = 'engine'
/** Said over the map. */
export const ARRIVED = { id: 'here', line: 'Here we are. Go on, say hello to somebody.' }

export const storyAudio = (id: string) => `/media/story/${id}.mp3`
export const storyPicture = (picture: string, shape: 'wide' | 'tall') => `/media/story/${picture}-${shape}.webp`
