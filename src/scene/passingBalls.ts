import * as THREE from 'three'
import { type EdgePath, THICKNESS, WIDTH, createFrame } from './ribbon'

/** Ball slots available to the balls that pass by on their own. */
export const PASSING_COUNT = 6

const LAUNCH_EVERY = 2.6
const SPEED = 8.5

export interface PassingBall {
  active: boolean
  radius: number
  /** Distance travelled along the ribbon. */
  distance: number
  /** How far below the top edge it rolls. */
  depth: number
  /** Where in its sweep up and down the ribbon it started. */
  phase: number
  /** Which of the two wide faces it rolls on: 1 or -1. */
  side: number
}

/** How quickly balls wander up and down the ribbon, in radians per unit rolled. */
const SWEEP = 0.24
/** Where that wandering starts on each face. Timed to the folds, so that balls cross
 * the open stretches and are out of sight as little as possible. */
const PHASE = { front: 4.8, back: 4.4 }
/** Room left between a ball's path and the long edges of the ribbon. */
const MARGIN = 1

const between = (min: number, max: number) => min + Math.random() * (max - min)

/** Sends one ball of random size over the ribbon every couple of seconds. */
export function createPassingBalls(path: EdgePath) {
  const { enter: from, leave: to } = path
  const balls: PassingBall[] = Array.from({ length: PASSING_COUNT }, () => ({
    active: false,
    radius: 0.3,
    distance: 0,
    depth: 1,
    phase: 0,
    side: 1,
  }))

  const frame = createFrame()
  const here = new THREE.Vector3()
  const ahead = new THREE.Vector3()
  const place = (ball: PassingBall, distance: number, out: THREE.Vector3) => {
    path.sample(distance, frame)
    return out
      .copy(frame.position)
      .addScaledVector(frame.up, -depthAt(ball, distance))
      .addScaledVector(frame.normal, ball.side * (THICKNESS / 2 + ball.radius))
  }
  /** How far the ball itself moves per unit of ribbon: less inside a bend, more outside. */
  const stretch = (ball: PassingBall) =>
    place(ball, ball.distance + 0.05, ahead).distanceTo(place(ball, ball.distance - 0.05, here)) / 0.1

  // Balls wander over the full width as they roll, from one long edge to the other.
  const depthAt = (ball: PassingBall, distance: number) => {
    const across = 0.5 - 0.5 * Math.cos(ball.phase + (distance - from) * SWEEP)
    return MARGIN + across * (WIDTH - 2 * MARGIN)
  }

  // Each face is hidden for half the folds. Taking turns keeps a ball in sight.
  let side = -1
  const launch = (distance: number) => {
    const ball = balls.find((b) => !b.active)
    if (!ball) return
    ball.radius = between(0.34, 0.56)
    ball.distance = distance
    ball.side = side
    side = -side
    ball.phase = (ball.side > 0 ? PHASE.front : PHASE.back) + between(-0.25, 0.25)
    ball.depth = depthAt(ball, distance)
    ball.active = true
  }
  const gap = 16.5
  // The page opens with balls already under way, two of them in plain view.
  // Farthest first, so that the next launch takes the right face.
  const first = 15.5
  for (let k = Math.floor((to - from - first) / gap); k >= 0; k--) launch(from + first + k * gap)
  let wait = 0

  const update = (delta: number) => {
    wait -= delta
    if (wait <= 0) {
      wait += LAUNCH_EVERY
      launch(from)
    }
    for (const ball of balls) {
      if (!ball.active) continue
      // In small steps, so that the speed over the surface stays even through tight bends.
      const steps = Math.ceil(delta / 0.01)
      for (let i = 0; i < steps; i++) {
        ball.distance += ((SPEED * delta) / steps) / Math.max(stretch(ball), 0.1)
      }
      ball.depth = depthAt(ball, ball.distance)
      if (ball.distance > to) ball.active = false
    }
  }
  return { balls, update }
}
