import { useCallback, useLayoutEffect, useRef, useState } from 'react'

/** How often the town fits into itself: 1 just fills the window, so its edge never shows. */
const CLOSEST = 2.6
export const START = 1.2
/** Less than this is a tap with an unsteady hand. */
const STEADY = { mouse: 4, touch: 9 }
const GLIDE_MS = 320
const EASE_MS = 75

const clamp = (scale: number) => Math.min(CLOSEST, Math.max(1, scale))
/** Only what a button or a marker needs to know, so that not everything is drawn again for every step. */
const roughly = (scale: number) => (scale <= 1.01 ? 1 : scale < 1.1 ? 1.05 : scale >= CLOSEST - 0.01 ? CLOSEST : START)
const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A map to take hold of. One finger or the mouse moves it, and it glides on when let go. Two fingers or the
 * wheel zoom, and whatever is under them stays there. It moves by scrolling a frame without scrollbars, so
 * focus and scrollIntoView still find what is on it. `start` is what to look at first, as a share of the sheet, and from how close.
 */
export function useMap(start: (view: HTMLDivElement) => { x: number; y: number; scale: number }) {
  const frame = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(START)
  const live = useRef(START)
  const target = useRef(START)
  const moving = useRef(0)
  const middle = useRef<{ x: number; y: number } | null>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const hold = useRef({ x: 0, y: 0, moved: false, at: 0, vx: 0, vy: 0 })
  const latestStart = useRef(start)

  const halt = useCallback(() => {
    cancelAnimationFrame(moving.current)
    target.current = live.current
  }, [])

  /** Resizes the town, and keeps the point at (x, y) of the window where it is. */
  const resize = useCallback((next: number, x: number, y: number) => {
    const [view, town] = [frame.current, sheet.current]
    if (!view || !town) return
    const box = view.getBoundingClientRect()
    const [dx, dy] = [x - box.left, y - box.top]
    const [px, py] = [(view.scrollLeft + dx) / town.offsetWidth, (view.scrollTop + dy) / town.offsetHeight]
    live.current = clamp(next)
    town.style.setProperty('--scale', String(live.current))
    view.scrollTo({ left: px * town.offsetWidth - dx, top: py * town.offsetHeight - dy, behavior: 'instant' })
    setScale(roughly(live.current))
  }, [])

  /** The same, but it takes a moment. */
  const zoomBy = useCallback((factor: number, x?: number, y?: number) => {
    const view = frame.current
    if (!view) return
    const box = view.getBoundingClientRect()
    const [toX, toY] = [x ?? box.left + box.width / 2, y ?? box.top + box.height / 2]
    cancelAnimationFrame(moving.current)
    target.current = clamp(target.current * factor)
    if (isCalm()) return resize(target.current, toX, toY)
    let before = performance.now()
    const step = (now: number) => {
      const left = target.current - live.current
      const done = Math.abs(left) < 0.002
      resize(done ? target.current : live.current + left * (1 - Math.exp(-Math.max(0, now - before) / EASE_MS)), toX, toY)
      before = now
      if (!done) moving.current = requestAnimationFrame(step)
    }
    moving.current = requestAnimationFrame(step)
  }, [resize])

  const glide = () => {
    const view = frame.current
    let { vx, vy } = hold.current
    if (!view || isCalm() || Math.hypot(vx, vy) < 0.05) return
    // Counted here, because a frame only scrolls by whole pixels.
    let [x, y, before] = [view.scrollLeft, view.scrollTop, performance.now()]
    const step = (now: number) => {
      const ms = Math.max(0, now - before)
      before = now
      x -= vx * ms
      y -= vy * ms
      const slower = Math.exp(-ms / GLIDE_MS)
      vx *= slower
      vy *= slower
      view.scrollTo({ left: x, top: y, behavior: 'instant' })
      if (Math.hypot(vx, vy) > 0.02) moving.current = requestAnimationFrame(step)
    }
    moving.current = requestAnimationFrame(step)
  }

  useLayoutEffect(() => {
    const view = frame.current
    if (!view) return
    const look = () => {
      const town = sheet.current
      if (!town || !view.clientWidth) return
      if (!middle.current) {
        const { scale: first, ...point } = latestStart.current(view)
        middle.current = point
        live.current = target.current = first
        town.style.setProperty('--scale', String(first))
      }
      view.scrollTo({ left: middle.current.x * town.offsetWidth - view.clientWidth / 2, top: middle.current.y * town.offsetHeight - view.clientHeight / 2, behavior: 'instant' })
    }
    look()
    const resized = new ResizeObserver(look)
    resized.observe(view)
    // React listens passively, and then the page would zoom as well.
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 16 : 1
      if (!event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        halt()
        view.scrollBy({ left: event.deltaX * unit, behavior: 'instant' })
      } else zoomBy(Math.exp(-event.deltaY * unit * (event.ctrlKey ? 0.01 : 0.002)), event.clientX, event.clientY)
    }
    view.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      resized.disconnect()
      view.removeEventListener('wheel', onWheel)
      cancelAnimationFrame(moving.current)
    }
  }, [halt, zoomBy])

  const letGo = (event: React.PointerEvent) => {
    if (!fingers.current.delete(event.pointerId) || fingers.current.size) return
    frame.current?.removeAttribute('data-held')
    if (event.type === 'pointerup' && hold.current.moved && event.timeStamp - hold.current.at < 70) glide()
  }

  return {
    frame,
    sheet,
    scale,
    closest: scale === CLOSEST,
    furthest: scale === 1,
    zoomBy,
    /** Goes there. `high` is how far down the window it ends up. */
    lookAt: (x: number, y: number, high = 0.4) => {
      const [view, town] = [frame.current, sheet.current]
      if (!view || !town) return
      halt()
      view.scrollTo({ left: x * town.offsetWidth - view.clientWidth / 2, top: y * town.offsetHeight - view.clientHeight * high, behavior: isCalm() ? 'instant' : 'smooth' })
    },
    handlers: {
      onScroll: ({ currentTarget: view }: React.UIEvent<HTMLDivElement>) => {
        const town = sheet.current
        if (town) middle.current = { x: (view.scrollLeft + view.clientWidth / 2) / town.offsetWidth, y: (view.scrollTop + view.clientHeight / 2) / town.offsetHeight }
      },
      onPointerDown: (event: React.PointerEvent) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return
        halt()
        if (event.isPrimary) {
          fingers.current.clear()
          hold.current = { x: event.clientX, y: event.clientY, moved: false, at: event.timeStamp, vx: 0, vy: 0 }
        }
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      },
      onPointerMove: (event: React.PointerEvent) => {
        const view = frame.current
        const from = fingers.current.get(event.pointerId)
        if (!view || !from) return
        // Let go outside of the window.
        if (event.pointerType === 'mouse' && !(event.buttons & 1)) return letGo(event)
        const now = hold.current
        const to = { x: event.clientX, y: event.clientY }
        const [other] = [...fingers.current].filter(([id]) => id !== event.pointerId).map(([, point]) => point)
        if (!now.moved) {
          if (!other && Math.hypot(to.x - now.x, to.y - now.y) < (event.pointerType === 'mouse' ? STEADY.mouse : STEADY.touch)) return
          now.moved = true
          view.setAttribute('data-held', '')
        }
        // From here on it belongs to the map, also over a button or outside of the window.
        if (!view.hasPointerCapture(event.pointerId)) view.setPointerCapture(event.pointerId)
        fingers.current.set(event.pointerId, to)
        const share = other ? 0.5 : 1
        const [dx, dy] = [(to.x - from.x) * share, (to.y - from.y) * share]
        view.scrollBy({ left: -dx, top: -dy, behavior: 'instant' })
        if (other) {
          const apart = (point: { x: number; y: number }) => Math.max(20, Math.hypot(point.x - other.x, point.y - other.y))
          resize((live.current * apart(to)) / apart(from), (to.x + other.x) / 2, (to.y + other.y) / 2)
          target.current = live.current
          Object.assign(now, { vx: 0, vy: 0 })
        } else {
          const ms = Math.max(1, event.timeStamp - now.at)
          const fresh = Math.min(1, ms / 40)
          now.vx += (dx / ms - now.vx) * fresh
          now.vy += (dy / ms - now.vy) * fresh
        }
        now.at = event.timeStamp
      },
      onPointerUp: letGo,
      onPointerCancel: letGo,
      /** Moving the map by one of the people on it is not a tap on them. */
      onClickCapture: (event: React.MouseEvent) => {
        if (!hold.current.moved || event.detail === 0) return
        hold.current.moved = false
        event.preventDefault()
        event.stopPropagation()
      },
      /** Or the browser drags a copy of the picture. */
      onDragStart: (event: React.DragEvent) => event.preventDefault(),
      onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget || event.metaKey || event.ctrlKey || event.altKey) return
        const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
        if (step) {
          halt()
          event.currentTarget.scrollBy({ left: step[0] * 160, top: step[1] * 160, behavior: 'smooth' })
        } else if (event.key === '+' || event.key === '=') zoomBy(1.4)
        else if (event.key === '-') zoomBy(1 / 1.4)
        else return
        event.preventDefault()
      },
    },
  }
}
