/** Channel Six: the town's own television, for the server and the page. */
export const CHANNEL = 'Channel Six'
/** When there is a bulletin, by everyone's own clock. */
export const NEWS_HOURS = [8, 13, 18, 22] as const
export const ANCHOR = 'omar'
export const FORECASTER = 'ash'

const NAMES: Record<number, string> = { 8: 'The breakfast news', 13: 'The one o’clock news', 18: 'The six o’clock news', 22: 'The late news' }
export const programme = (hour: number) => NAMES[hour] ?? 'The news'
