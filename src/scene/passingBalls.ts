import { BANDS, RIDE_BAND } from './ribbons'

/** Ball slots available to the balls that pass by on their own. */
export const PASSING_COUNT = 6

export interface PassingBall {
  active: boolean
  band: number
  radius: number
  /** Distance travelled along its band. */
  distance: number
  speed: number
}

const FREE_BANDS = BANDS.map((_, i) => i).filter((i) => i !== RIDE_BAND)
const between = (min: number, max: number) => min + Math.random() * (max - min)

/** Sends one or two balls of random size over the bands every 3-4 seconds. */
export function createPassingBalls(from: number, to: number) {
  const balls: PassingBall[] = Array.from({ length: PASSING_COUNT }, () => ({
    active: false,
    band: 0,
    radius: 0.3,
    distance: 0,
    speed: 0,
  }))
  let wait = between(3, 4)

  const launch = (distance: number) => {
    const ball = balls.find((b) => !b.active)
    const bands = FREE_BANDS.filter((i) => !balls.some((b) => b.active && b.band === i))
    if (!ball || bands.length === 0) return
    ball.band = bands[Math.floor(Math.random() * bands.length)]
    // Never wider than the band it rolls on.
    ball.radius = Math.min(between(0.2, 0.62), BANDS[ball.band].width * 0.42)
    ball.distance = distance
    ball.speed = between(4.5, 6.5)
    ball.active = true
  }
  // Something is already on its way when the page opens.
  launch(from + 13)
  launch(from + 8)

  const update = (delta: number, paused: boolean) => {
    if (!paused) wait -= delta
    if (wait <= 0) {
      wait = between(3, 4)
      launch(from)
      if (Math.random() < 0.5) launch(from - between(1.5, 4))
    }
    for (const ball of balls) {
      if (!ball.active) continue
      ball.distance += ball.speed * delta
      if (ball.distance > to) ball.active = false
    }
  }
  return { balls, update }
}
