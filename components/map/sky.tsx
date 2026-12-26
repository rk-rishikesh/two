import type { Part, Weather } from '@/lib/town'

/** What the weather looks like from up here. It lies over the map and under every button. */
export function Sky({ weather, part }: { weather: Weather; part: Part }) {
  const dark = part === 'night'
  const wet = weather === 'light rain' || weather === 'heavy rain'
  const heavy = weather === 'heavy rain'
  const clouds = weather === 'clear' ? 1 : weather === 'fog' ? 0 : 3
  return (
    <div aria-hidden data-testid="sky" data-weather={weather} className="pointer-events-none absolute inset-0 overflow-hidden">
      {wet && <div className="absolute inset-0" style={{ background: heavy ? 'rgb(16 26 48 / 0.16)' : 'rgb(24 38 64 / 0.08)' }} />}
      {Array.from({ length: clouds }, (_, index) => (
        <div
          key={index}
          className="cloud"
          style={{ top: `${[8, 38, 62][index]}%`, animationDuration: `${(weather === 'windy' ? 17 : 64) + index * (weather === 'windy' ? 5 : 19)}s`, animationDelay: `${-13 - index * 21}s`, opacity: dark ? 0.16 : 0.42 }}
        />
      ))}
      {weather === 'fog' && (
        <>
          <div className="fog" style={{ opacity: dark ? 0.42 : 0.72 }} />
          <div className="fog" style={{ opacity: dark ? 0.3 : 0.55, top: '38%', animationDuration: '53s', animationDirection: 'alternate-reverse' }} />
        </>
      )}
      {wet && <div className="rain" style={{ opacity: heavy ? 0.34 : 0.22 }} />}
      {heavy && <div className="rain rain-near" style={{ opacity: 0.26 }} />}
      {heavy && <div className="lightning" />}
    </div>
  )
}
