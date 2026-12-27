/** The ride eases to a halt and never quite ends; from here on it looks finished. */
const FINISHED = 0.98
const STEP = 1 / 120
const LONGEST = 120

/**
 * The ball starts slowly and races off later, so how far it is says little about how
 * much longer to hold. This runs a ride ahead of time and returns a function that turns
 * its progress into the part of its duration that has passed. Both go from 0 to 1.
 * It also notes the second at which the ball first reaches `racingSpeed`.
 */
export function createRideClock(
  nextSpeed: (progress: number, speed: number, delta: number) => number,
  racingSpeed: number,
) {
  const reached = [0]
  let progress = 0
  let speed = 0
  let racingFrom = Infinity
  while (progress < FINISHED && reached.length < LONGEST / STEP) {
    speed = nextSpeed(progress, speed, STEP)
    progress += speed * STEP
    reached.push(progress)
    if (speed >= racingSpeed) racingFrom = Math.min(racingFrom, reached.length * STEP)
  }
  const last = reached.length - 1

  const elapsed = (value: number) => {
    if (value >= reached[last]) return 1
    let low = 0
    let high = last
    while (high - low > 1) {
      const half = (low + high) >> 1
      if (reached[half] <= value) low = half
      else high = half
    }
    return (low + (value - reached[low]) / (reached[high] - reached[low])) / last
  }
  return { elapsed, seconds: last * STEP, racingFrom }
}
