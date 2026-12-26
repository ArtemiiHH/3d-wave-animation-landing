import * as THREE from 'three'
import { driftPoint } from './drift'
import { type EdgePath, THICKNESS, createFrame } from './ribbon'

const COUNT = 8
const STEPS = 48
/** Stretch of ribbon around the ball in which beams live, in world units. */
const BEHIND = -7
const AHEAD = 60
/** Own speed towards the camera, on top of the speed of the ride. */
const SPEED = 26

interface Beam {
  /** How far below the top edge it runs. */
  depth: number
  /** Distance from the middle of the sheet; the sign picks the face. */
  out: number
  length: number
  halfWidth: number
  /** Leading end, measured along the ribbon from the ball. */
  offset: number
}

const between = (min: number, max: number) => min + Math.random() * (max - min)

/**
 * Light beams that run over the ribbon towards the camera. Every beam is a strip
 * laid along the ribbon's own path, so it takes every fold with it.
 */
export function createBeams(path: EdgePath) {
  const position = new THREE.BufferAttribute(new Float32Array(COUNT * (STEPS + 1) * 2 * 3), 3)
  position.setUsage(THREE.DynamicDrawUsage)
  // x: across -1 to 1, y: 0 at the leading end, 1 at the tail
  const strip = new Float32Array(COUNT * (STEPS + 1) * 2 * 2)
  const index: number[] = []
  for (let b = 0; b < COUNT; b++) {
    for (let i = 0; i <= STEPS; i++) {
      const v = (b * (STEPS + 1) + i) * 2
      strip.set([-1, i / STEPS, 1, i / STEPS], v * 2)
      if (i < STEPS) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('aStrip', new THREE.BufferAttribute(strip, 2))
  geometry.setIndex(index)

  const renew = (beam: Beam) => {
    beam.depth = between(0.5, 4.5)
    beam.out = (THICKNESS / 2 + 0.04) * (Math.random() < 0.5 ? -1 : 1)
    beam.length = between(9, 18)
    beam.halfWidth = between(0.16, 0.3)
  }
  const beams = Array.from({ length: COUNT }, (_, i): Beam => {
    const beam = {} as Beam
    renew(beam)
    // Spread out evenly, so they arrive one after another.
    beam.offset = BEHIND + ((i * 0.618) % 1) * (AHEAD - BEHIND)
    return beam
  })

  const frame = createFrame()
  const point = new THREE.Vector3()

  /**
   * `ballAt` is the ball's distance along the ribbon and `ballMoved` its change since
   * the last frame. `pace` is 1 at full speed and negative while rewinding.
   */
  const update = (
    ballAt: number,
    ballMoved: number,
    pace: number,
    delta: number,
    time: number,
  ) => {
    // Scrubbing the ride can jump far; without the limit all beams would bunch up.
    const moved = THREE.MathUtils.clamp(ballMoved, -4, 4)
    beams.forEach((beam, b) => {
      beam.offset -= moved + pace * SPEED * delta
      if (beam.offset + beam.length < BEHIND || beam.offset > AHEAD) {
        beam.offset = beam.offset > AHEAD ? BEHIND - beam.length : AHEAD
        renew(beam)
      }
      for (let i = 0; i <= STEPS; i++) {
        path.sample(ballAt + beam.offset + (i / STEPS) * beam.length, frame)
        point
          .copy(frame.position)
          .addScaledVector(frame.up, -beam.depth)
          .addScaledVector(frame.normal, beam.out)
        driftPoint(point, time)
        const across = frame.up
        const v = (b * (STEPS + 1) + i) * 2
        const w = beam.halfWidth
        position.setXYZ(v, point.x - across.x * w, point.y - across.y * w, point.z - across.z * w)
        position.setXYZ(v + 1, point.x + across.x * w, point.y + across.y * w, point.z + across.z * w)
      }
    })
    position.needsUpdate = true
  }

  return { geometry, update }
}
