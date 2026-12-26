'use client'

import { useEffect, useRef, useState } from 'react'
import { usePurse } from '@/components/night/purse'
import { CasinoTable, ChipPicker, OnTheHouse } from '@/components/night/table'
import { chance, isBroke } from '@/lib/casino/chips'
import { colorOf, OUTSIDE_IDS, outsideOf, paysOut, spin, totalOf, WHEEL, wins, type Bets, type Spot } from '@/lib/casino/roulette'

const SPIN_MS = 4_200
const COLORS = { red: '#b3202f', black: '#17151c', green: '#0c7a4b' }
const NONE: Bets = new Map()
const SLICE = 360 / WHEEL.length

export function Roulette({ onClose }: { onClose: () => void }) {
  const { chips, change } = usePurse()
  const [size, setSize] = useState(25)
  const [bets, setBets] = useState<Bets>(NONE)
  /** Degrees, always growing, so it always turns the same way. */
  const [turn, setTurn] = useState(0)
  const [landed, setLanded] = useState<number | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [says, setSays] = useState('Okay, do you want to know something great? Nobody knows where it lands!')
  const total = totalOf(bets)

  // Walking away mid-spin loses nothing: the chips are settled when the ball drops, or on the way out.
  const owed = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      change(owed.current)
      owed.current = 0
    },
    [change],
  )

  const put = (spot: Spot) => {
    if (spinning || total + size > chips) return
    setLanded(null)
    setBets(new Map(bets).set(spot, (bets.get(spot) ?? 0) + size))
  }
  const go = () => {
    const number = spin(chance)
    const back = paysOut(bets, number)
    change(-total)
    owed.current = back
    setLanded(null)
    setSpinning(true)
    setSays('Round and round…')
    // The pointer is at the top, so the slice has to come to it.
    setTurn((from) => from + 360 * 5 + ((360 - WHEEL.indexOf(number) * SLICE - (from % 360) + 720) % 360))
    timer.current = setTimeout(() => {
      change(owed.current)
      owed.current = 0
      setLanded(number)
      setSpinning(false)
      setBets((current) => (back ? new Map([...current].filter(([spot]) => wins(spot, number))) : NONE))
      const where = `${number}${number ? `, ${colorOf(number)}` : ''}`
      setSays(back > total ? `${where}! You won ${back - total}! Isn’t that brilliant?` : back === total ? `${where}. You’re exactly where you started, which is quite rare.` : back ? `${where}. Some of it came back, at least.` : `${where}. Not this time. The wheel doesn’t remember, so neither should we.`)
    }, SPIN_MS + 150)
  }

  const chip = (spot: Spot) => {
    const count = bets.get(spot)
    return count ? <span className="chip absolute -top-2 -right-1.5 z-10 grid h-6 min-w-6 place-items-center px-0.5 text-[0.625rem] font-extrabold">{count}</span> : null
  }
  const lit = (spot: Spot) => (landed !== null && wins(spot, landed) ? 'ring-2 ring-[#ffd98a]' : '')

  return (
    <CasinoTable label="Roulette" dealer="juno" says={says} onClose={onClose}>
      <div className="felt flex flex-col items-center gap-2.5 p-2.5 lg:flex-row lg:gap-7 lg:p-6">
        <Wheel turn={turn} landed={landed} />
        <div className="grid w-full min-w-0 flex-1 grid-cols-9 gap-1 lg:grid-cols-6 lg:gap-1.5 text-sm font-bold" role="group" aria-label="The board">
          <button type="button" disabled={spinning} onClick={() => put(0)} aria-label={`0${bets.get(0) ? `, ${bets.get(0)} chips` : ''}`} className={`relative col-span-9 min-h-8 lg:col-span-6 lg:min-h-9 rounded-md ${lit(0)}`} style={{ background: COLORS.green }}>
            0{chip(0)}
          </button>
          {Array.from({ length: 36 }, (_, index) => index + 1).map((number) => (
            <button key={number} type="button" disabled={spinning} onClick={() => put(number)} aria-label={`${number}, ${colorOf(number)}${bets.get(number) ? `, ${bets.get(number)} chips` : ''}`} className={`relative min-h-9 rounded-md tabular-nums transition hover:brightness-150 ${lit(number)}`} style={{ background: COLORS[colorOf(number)] }}>
              {number}{chip(number)}
            </button>
          ))}
          {OUTSIDE_IDS.map((id) => (
            <button key={id} type="button" disabled={spinning} onClick={() => put(id)} className={`relative col-span-3 min-h-10 lg:col-span-2 rounded-md border border-white/35 bg-black/25 transition hover:bg-white/15 ${lit(id)}`} style={id === 'red' || id === 'black' ? { background: COLORS[id] } : undefined}>
              {outsideOf(id).label}{chip(id)}
              {bets.get(id) && <span className="sr-only"> chips</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 lg:gap-3">
        {total === 0 && <OnTheHouse />}
        {!isBroke(chips) && <ChipPicker size={size} max={chips - total} onPick={setSize} />}
        {total > 0 && !spinning && <button type="button" onClick={() => setBets(NONE)} className="btn btn-quiet min-h-12 rounded-full px-4 backdrop-blur-md">Clear</button>}
        {!isBroke(chips) && (
          <button type="button" disabled={!total || spinning || total > chips} onClick={go} className="btn btn-neon min-h-12 rounded-full px-5 whitespace-nowrap lg:min-h-13 lg:px-8 lg:text-lg">
            {total ? `Spin for ${total}` : 'Tap the board'}
          </button>
        )}
      </div>
    </CasinoTable>
  )
}

const point = (degrees: number, radius: number) => {
  const angle = ((degrees - 90) * Math.PI) / 180
  // Rounded, or the server and the browser write the last digit differently.
  return `${(100 + radius * Math.cos(angle)).toFixed(2)} ${(100 + radius * Math.sin(angle)).toFixed(2)}`
}

function Wheel({ turn, landed }: { turn: number; landed: number | null }) {
  return (
    <div data-testid="wheel" data-landed={landed ?? ''} className="relative size-36 shrink-0 lg:size-72">
      <svg viewBox="0 0 200 200" aria-hidden className="size-full drop-shadow-[0_12px_24px_rgb(0_0_0/0.6)]">
        <circle cx="100" cy="100" r="99" fill="#5b2f18" />
        <circle cx="100" cy="100" r="93" fill="#c9973f" />
        <g className="wheel" style={{ transform: `rotate(${turn}deg)`, transitionDuration: `${SPIN_MS}ms` }}>
          {WHEEL.map((number, index) => {
            const from = (index - 0.5) * SLICE
            return (
              <g key={number}>
                <path d={`M100 100 L${point(from, 91)} A91 91 0 0 1 ${point(from + SLICE, 91)} Z`} fill={COLORS[colorOf(number)]} stroke="#c9973f" strokeWidth="0.6" />
                <text x="100" y="19" transform={`rotate(${(index * SLICE).toFixed(3)} 100 100)`} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#fff">
                  {number}
                </text>
              </g>
            )
          })}
          <circle cx="100" cy="100" r="58" fill="#6b3a1d" stroke="#c9973f" strokeWidth="2" />
          {[0, 90, 180, 270].map((angle) => <path key={angle} d="M100 100 L96 52 L104 52 Z" fill="#c9973f" transform={`rotate(${angle} 100 100)`} />)}
        </g>
        <circle cx="100" cy="100" r="20" fill="#14120f" stroke="#c9973f" strokeWidth="2.5" />
        <circle cx="100" cy="31" r="4" fill="#fff" stroke="#00000055" />
      </svg>
      {landed !== null && <span aria-hidden className="absolute inset-0 grid place-items-center text-xl font-bold lg:text-2xl">{landed}</span>}
    </div>
  )
}
