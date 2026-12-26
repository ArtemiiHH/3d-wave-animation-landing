import type { Vector3 } from 'three'

/** Same motion as drift() in shaders.ts, so things stay seated on the ribbon. */
export function driftPoint(p: Vector3, time: number) {
  const { x, y, z } = p
  p.x += Math.sin(z * 0.38 + time * 0.31) * 0.13
  p.y += Math.sin(x * 0.38 + time * 0.37) * 0.13
  p.z += Math.sin(y * 0.38 + time * 0.27) * 0.13
}
