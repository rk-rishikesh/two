/**
 * How everybody gets to town. Walt tells it. After changing a line, record it again with
 * `pnpm voices:story`.
 */
export const STORY = {
  ride: ['Evening. Sit anywhere you like.', 'I’m Walt. I drove this bus for thirty years, and this is her last run.', 'There’s a little town at the end of the line. Everybody knows everybody, and nobody sleeps much.', 'I think you’ll like it.'],
  stuck: ['Ah. That was the engine.', 'Well, there’s no other bus until tomorrow.', 'But look, the lights are on down there, and somebody always has the kettle on.', 'Come on. I’ll walk you in.'],
  town: ['Here we are. Go on, say hello to somebody.'],
} as const
export type Chapter = keyof typeof STORY
export const CHAPTERS = Object.keys(STORY) as Chapter[]
export const storyAudio = (chapter: Chapter) => `/media/story/${chapter}.mp3`
