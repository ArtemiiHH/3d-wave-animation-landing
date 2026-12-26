import * as THREE from 'three'
import { type EdgePath, WIDTH, createFrame } from './ribbon'

/** How many rings can be on the ribbon at once. */
export const RIPPLE_COUNT = 14
/** Pointer travel over the ribbon, in world units, between two rings. */
const STEP = 1.5
/** Shortest time between two rings, so that a quick sweep does not pile them up. */
const PAUSE = 0.2
/** Seconds between rings while the pointer rests on the ribbon. */
const REST = 1.1

// Shared with ripple() in shaders.ts: speed of a ring, waves per unit, ring width, fading.
const SPEED = 3.6
const WAVES = 1.6
const SPREAD = 2.4
const FADE = 0.95
const LIFE = 4.5

/** Height of the rippling surface; mirrors ripple() below. */
export const rippleShader = /* glsl */ `
  uniform vec4 uRipples[RIPPLE_COUNT]; // xy: centre on the sheet, z: age, w: strength
  /** x: height, yz: slope along the ribbon and up it. */
  vec3 ripple(vec2 p) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < RIPPLE_COUNT; i++) {
      vec4 q = uRipples[i];
      if (q.w <= 0.0) continue;
      vec2 d = p - q.xy;
      float r = max(length(d), 0.001);
      float x = r - q.z * ${SPEED.toFixed(2)};
      if (abs(x) > 6.0) continue;
      float size = q.w * exp(-x * x / ${SPREAD.toFixed(2)} - q.z * ${FADE.toFixed(2)}) * smoothstep(0.0, 0.25, q.z);
      float s = sin(x * ${WAVES.toFixed(2)});
      float c = cos(x * ${WAVES.toFixed(2)});
      // Flat at the very centre, where the slope has no direction.
      float slope = (${WAVES.toFixed(2)} * c - 2.0 * x / ${SPREAD.toFixed(2)} * s) * smoothstep(0.0, 1.4, r);
      sum += size * vec3(s, slope * d / r);
    }
    return sum;
  }
`

/** Rings that spread over the sheet from wherever the pointer touches it. */
export function createRipples(path: EdgePath) {
  const values = Array.from({ length: RIPPLE_COUNT }, () => new THREE.Vector4())
  let next = 0
  let rest = REST
  const last = new THREE.Vector2(Infinity, 0)
  const hit = new THREE.Vector2()

  // A coarse, invisible copy of the visible sheet, to find what the pointer is over.
  const steps = 360
  const from = path.enter - 8
  const to = path.leave + 5
  const position = new Float32Array((steps + 1) * 6)
  const uv = new Float32Array((steps + 1) * 4)
  const index: number[] = []
  const frame = createFrame()
  const point = new THREE.Vector3()
  for (let i = 0; i <= steps; i++) {
    const along = from + ((to - from) * i) / steps
    path.sample(along, frame)
    frame.position.toArray(position, i * 6)
    point.copy(frame.position).addScaledVector(frame.up, -WIDTH).toArray(position, i * 6 + 3)
    uv.set([along, WIDTH, along, 0], i * 4)
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setIndex(index)
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  const sheet = new THREE.Mesh(geometry, material)
  const raycaster = new THREE.Raycaster()

  const add = (strength: number) => {
    values[next].set(hit.x, hit.y, 0, strength)
    next = (next + 1) % RIPPLE_COUNT
  }

  /** `pointer` is null when the ribbon should not react; rings then die out quickly. */
  const update = (delta: number, pointer: THREE.Vector2 | null, camera: THREE.Camera, strength: number) => {
    for (const v of values) {
      if (v.w <= 0) continue
      v.z += delta
      if (!pointer) v.w *= Math.exp(-delta * 9)
      if (v.z > LIFE || v.w < 1e-4) v.w = 0
    }
    if (!pointer) {
      last.x = Infinity
      return
    }
    raycaster.setFromCamera(pointer, camera)
    const found = raycaster.intersectObject(sheet, false)[0]
    if (!found?.uv) {
      last.x = Infinity
      return
    }
    hit.copy(found.uv)
    rest += delta
    const moved = hit.distanceTo(last)
    if (moved > STEP && rest > PAUSE) {
      add(strength)
      last.copy(hit)
      rest = 0
    } else if (rest > REST) {
      add(strength * 0.6)
      rest = 0
    }
  }

  /** Height of the surface at a point, to carry the balls. */
  const height = (along: number, up: number) => {
    let sum = 0
    for (const v of values) {
      if (v.w <= 0) continue
      const x = Math.hypot(along - v.x, up - v.y) - v.z * SPEED
      const rise = THREE.MathUtils.smoothstep(v.z, 0, 0.25)
      sum += v.w * Math.exp((-x * x) / SPREAD - v.z * FADE) * rise * Math.sin(x * WAVES)
    }
    return sum
  }

  const dispose = () => {
    geometry.dispose()
    material.dispose()
  }
  return { values, update, height, dispose }
}
