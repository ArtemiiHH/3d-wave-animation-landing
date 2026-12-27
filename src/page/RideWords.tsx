/** The fast part of the ride lasts about six seconds: long enough for three. */
const WORDS = ['Ultrafast', 'Low Fees', 'Secure Checkout']
/** Seconds between one word and the next. The first comes as the ball begins to race. */
const EVERY = 2

/** Which word is showing this many seconds after the ball began to race; -1 before that. */
export function wordAt(racingFor: number) {
  if (racingFor < 0) return -1
  return Math.min(Math.floor(racingFor / EVERY), WORDS.length - 1)
}

/** Words that take turns above the ball while it races and the camera follows it. */
export function RideWords({ current }: { current: number }) {
  return (
    <div className="ride-words wrap" aria-hidden="true">
      {WORDS.map((word, i) => (
        <span
          key={word}
          data-state={i === current ? 'shown' : i < current ? 'past' : undefined}
        >
          {word}
        </span>
      ))}
    </div>
  )
}
