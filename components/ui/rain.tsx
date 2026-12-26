'use client'

import { useEffect, useRef } from 'react'

/** Rain in front of a picture. Not drawn for people who ask for less movement. */
export function Rain() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const sheet = canvas.current
    const pen = sheet?.getContext('2d')
    if (!sheet || !pen || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const fit = () => {
      sheet.width = sheet.clientWidth
      sheet.height = sheet.clientHeight
    }
    fit()
    const watcher = new ResizeObserver(fit)
    watcher.observe(sheet)
    // Near drops are longer, faster and brighter than far ones.
    const drops = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random(), near: Math.random() }))
    let last = performance.now()
    let frame = requestAnimationFrame(function draw(now) {
      const passed = Math.min(50, now - last) / 1000
      last = now
      pen.clearRect(0, 0, sheet.width, sheet.height)
      for (const drop of drops) {
        drop.y += passed * (1.1 + drop.near * 1.3)
        if (drop.y > 1.05) {
          drop.y = -0.05
          drop.x = Math.random()
        }
        const length = 10 + drop.near * 24
        const [x, y] = [drop.x * sheet.width - drop.y * 40, drop.y * sheet.height]
        pen.strokeStyle = `rgb(200 220 245 / ${0.08 + drop.near * 0.2})`
        pen.beginPath()
        pen.moveTo(x, y)
        pen.lineTo(x - length * 0.09, y + length)
        pen.stroke()
      }
      frame = requestAnimationFrame(draw)
    })
    return () => {
      cancelAnimationFrame(frame)
      watcher.disconnect()
    }
  }, [])
  return <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
}
