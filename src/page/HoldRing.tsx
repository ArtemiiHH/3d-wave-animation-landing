import { type Ref, useEffect, useImperativeHandle, useRef } from 'react'

const SIZE = 148
const CENTRE = SIZE / 2
const RADIUS = CENTRE - 2
const LENGTH = 2 * Math.PI * RADIUS

/** Four short lines pointing at the centre, clear of the rim. */
const LINE = { from: RADIUS * 0.89, to: RADIUS * 0.63 }

export interface HoldRingHandle {
  /** Part of the ride's duration that has passed, 0 to 1. */
  fill: (part: number) => void
}

/**
 * A simple scope around the pointer. Its rim fills while the ride is held and empties as it rewinds.
 * Resting over the hero it stands in for the cursor and says what to do; over words,
 * links and buttons it gives way to the normal cursor.
 */
export function HoldRing({ ref }: { ref: Ref<HoldRingHandle> }) {
  const ring = useRef<HTMLDivElement>(null)
  const arc = useRef<SVGCircleElement>(null)

  useImperativeHandle(ref, () => ({
    fill: (part) => {
      if (arc.current) arc.current.style.strokeDashoffset = `${LENGTH * (1 - part)}`
      ring.current?.toggleAttribute('data-full', part >= 1)
    },
  }))

  // Written straight to the element: it follows every pointer move.
  useEffect(() => {
    const element = ring.current
    const hero = element?.closest<HTMLElement>('[data-hold-area]')
    if (!element || !hero) return

    const moveTo = (x: number, y: number) => {
      const box = hero.getBoundingClientRect()
      element.style.translate = `${x - box.left}px ${y - box.top}px`
    }
    const follow = (e: PointerEvent) => {
      moveTo(e.clientX, e.clientY)
      const content = e.target instanceof Element && e.target.closest('a, button, h1, p')
      element.toggleAttribute('data-near', e.pointerType !== 'touch' && !content)
    }
    const leave = () => element.removeAttribute('data-near')
    hero.addEventListener('pointermove', follow)
    hero.addEventListener('pointerdown', follow)
    hero.addEventListener('pointerleave', leave)
    return () => {
      hero.removeEventListener('pointermove', follow)
      hero.removeEventListener('pointerdown', follow)
      hero.removeEventListener('pointerleave', leave)
    }
  }, [])

  return (
    <div className="hold-ring" ref={ring} aria-hidden="true">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE}>
        <circle className="hold-ring__track" cx={CENTRE} cy={CENTRE} r={RADIUS} />
        {[0, 90, 180, 270].map((angle) => (
          <path
            key={angle}
            className="hold-ring__line"
            d={`M ${CENTRE + LINE.from} ${CENTRE} H ${CENTRE + LINE.to}`}
            transform={`rotate(${angle} ${CENTRE} ${CENTRE})`}
          />
        ))}
        <circle
          className="hold-ring__arc"
          ref={arc}
          cx={CENTRE}
          cy={CENTRE}
          r={RADIUS}
          transform={`rotate(-90 ${CENTRE} ${CENTRE})`}
          strokeDasharray={LENGTH}
          style={{ strokeDashoffset: LENGTH }}
        />
      </svg>
      <span>Click &amp; Hold</span>
    </div>
  )
}
