/** Ball slots available to the balls that pass by on their own. */
export const PASSING_COUNT = 16

const LAUNCH_EVERY = 2
const SPEED = 5.5

export interface PassingBall {
  active: boolean
  radius: number
  /** Distance travelled along the edge. */
  distance: number
}

const between = (min: number, max: number) => min + Math.random() * (max - min)

/** Sends one or two balls of random size along the edge every two seconds. */
export function createPassingBalls(from: number, to: number) {
  const balls: PassingBall[] = Array.from({ length: PASSING_COUNT }, () => ({
    active: false,
    radius: 0.3,
    distance: 0,
  }))

  const launch = (distance: number) => {
    const ball = balls.find((b) => !b.active)
    if (!ball) return
    ball.radius = between(0.22, 0.62)
    ball.distance = distance
    ball.active = true
  }
  // All balls share one speed and one edge, so spacing them at launch keeps them
  // apart: a wave every SPEED * LAUNCH_EVERY units, its second ball right behind.
  const launchWave = (distance: number) => {
    launch(distance)
    if (Math.random() < 0.5) launch(distance - between(2, 7))
  }
  const wave = SPEED * LAUNCH_EVERY
  // The ribbon is already busy when the page opens.
  for (let d = from + wave; d < to; d += wave) launchWave(d)
  let wait = 0

  const update = (delta: number) => {
    wait -= delta
    if (wait <= 0) {
      wait += LAUNCH_EVERY
      launchWave(from)
    }
    for (const ball of balls) {
      if (!ball.active) continue
      ball.distance += SPEED * delta
      if (ball.distance > to) ball.active = false
    }
  }
  return { balls, update }
}
