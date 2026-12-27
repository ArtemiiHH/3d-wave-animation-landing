import { type Ref, useImperativeHandle, useRef } from 'react'

const WORDS = ['Ultrafast', 'Low Fees', 'Secure Checkout', 'Global Payouts']
/** Seconds a word takes to unscramble, then stays, then leaves the screen empty. */
const SCRAMBLE = 0.55
const HOLD = 0.65
const EMPTY = 0.5
const EVERY = SCRAMBLE + HOLD + EMPTY
/** Seconds between changes of a scrambled letter. */
const FLICKER = 0.045

/** Stand-ins of about the same width as the letter, so that they do not collide. */
const NARROW = 'iltfrj1'
const LOWER = 'aceonsuxz2357'
const UPPER = 'ABCEFHKLNPRSUXZ'
const standIns = (letter: string) => {
  if (letter === ' ') return ' '
  if (NARROW.includes(letter)) return NARROW
  return letter === letter.toUpperCase() ? UPPER : LOWER
}

export interface RideWordsHandle {
  /** Seconds since the ball began to race; negative shows no word. */
  show: (racingFor: number) => void
}

/** Words that unscramble one after another above the ball while it races. The last one stays. */
export function RideWords({ ref }: { ref: Ref<RideWordsHandle> }) {
  const root = useRef<HTMLDivElement>(null)

  useImperativeHandle(ref, () => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    return {
      show(racingFor) {
        const current = racingFor < 0 ? -1 : Math.min(Math.floor(racingFor / EVERY), WORDS.length - 1)
        const time = racingFor - current * EVERY
        const last = current === WORDS.length - 1
        const tick = Math.floor(racingFor / FLICKER)

        Array.from(root.current?.children ?? []).forEach((word, i) => {
          const shown = i === current && (last || time < SCRAMBLE + HOLD)
          word.toggleAttribute('data-shown', shown)
          if (!shown) return
          const letters = word.children
          Array.from(letters).forEach((letter, k) => {
            const place = k / letters.length
            // Letters turn up from left to right, and settle in the same order.
            const settled = still.matches || time >= SCRAMBLE * (0.4 + 0.6 * place)
            const waiting = !settled && time < SCRAMBLE * 0.35 * place
            letter.setAttribute('data-state', settled ? 'settled' : waiting ? 'waiting' : 'scrambled')
            const pool = standIns(WORDS[i][k])
            letter.setAttribute('data-glyph', pool[(tick * 7 + k * 5 + ((tick * k) % 3)) % pool.length])
          })
        })
      },
    }
  }, [])

  return (
    <div className="ride-words wrap" ref={root} aria-hidden="true">
      {WORDS.map((word) => (
        <p key={word}>
          {Array.from(word, (letter, k) => (
            <span key={k}>{letter}</span>
          ))}
        </p>
      ))}
    </div>
  )
}
