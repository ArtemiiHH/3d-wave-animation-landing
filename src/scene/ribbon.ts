import * as THREE from 'three'

/** Height of the sheet, from its top edge down. */
export const WIDTH = 11.5
export const THICKNESS = 0.6

interface Knot {
  /** A point on the top edge. x is right, y up and z towards the viewer. */
  at: [number, number, number]
  /** Which way the sheet stands up. Leaning it right pushes its foot to the left. */
  up?: [number, number, number]
  /** Where the visible part of the opening view starts and ends. */
  mark?: 'enter' | 'leave'
}

/**
 * The top edge of one wide sheet that stands like a curtain. It comes in from below
 * the screen, folds back and forth while receding, leaves on the right, and then
 * carries on in long curves for the ride.
 */
const EDGE: Knot[] = [
  { at: [-17, -9, 24] },
  { at: [-11, -6.4, 19] },
  { at: [-7, -4.4, 15] },
  { at: [-4.25, -3.3, 12.33], mark: 'enter' },
  { at: [-2.18, -2.71, 10.11] },
  { at: [-0.37, -2.19, 8.19] },
  // First fold
  { at: [0.58, -1.83, 6.84] },
  { at: [1.39, -1.62, 6.04] },
  { at: [2.77, -1.57, 5.85] },
  { at: [4.33, -1.54, 5.76] },
  { at: [5.16, -1.39, 5.2] },
  { at: [5.35, -1.18, 4.39] },
  { at: [4.68, -0.83, 3.09] },
  { at: [3.15, -0.37, 1.37] },
  // Second fold
  { at: [1.5, 0, 0.1] },
  { at: [0.4, 0.2, -0.75] },
  { at: [0, 0.4, -1.55] },
  { at: [0.35, 0.6, -2.3] },
  { at: [1.2, 0.68, -2.55] },
  { at: [2.6, 0.5, -1.85] },
  { at: [4.1, 0.15, -0.55] },
  { at: [5.58, -0.11, 0.39] },
  { at: [6.64, -0.04, 0.13] },
  { at: [6.99, 0.22, -0.81] },
  { at: [6.58, 0.66, -2.45] },
  { at: [5.49, 1.22, -4.55] },
  // Third fold
  { at: [4.3, 1.68, -6.2] },
  { at: [3.35, 1.86, -6.95] },
  { at: [2.98, 2.03, -7.7] },
  { at: [3.35, 2.22, -8.4] },
  { at: [4.25, 2.24, -8.6] },
  { at: [5.9, 1.8, -7], up: [0.16, 1, 0] },
  { at: [7.8, 1.2, -4.6], up: [0.25, 1, 0] },
  { at: [9.45, 0.74, -2.75], up: [0.34, 1, 0] },
  { at: [10.87, 0.67, -2.5], up: [0.42, 1, 0] },
  { at: [11.66, 0.9, -3.37], up: [0.44, 1, 0] },
  { at: [11.82, 1.46, -5.45], up: [0.36, 1, 0] },
  { at: [11.51, 2.11, -7.89], up: [0.25, 1, 0] },
  // Fourth fold
  { at: [11, 2.68, -10], up: [0.16, 1, 0] },
  { at: [11.2, 2.9, -10.9] },
  { at: [12, 2.98, -11.3] },
  { at: [13, 2.8, -10.7] },
  { at: [14.4, 2.3, -8.9] },
  { at: [16.21, 1.75, -6.52] },
  { at: [19.42, 1.62, -6.04] },
  { at: [24, 1.8, -6.8], mark: 'leave' },
  // The journey: long, gentle waves, as it is ridden at high speed
  { at: [33, 2.4, -9] },
  { at: [44, 3.2, -15], up: [0, 1, 0] },
  { at: [54, 3.6, -25], up: [-0.1, 1, 0] },
  { at: [62, 3, -37], up: [-0.1, 1, 0.1] },
  { at: [72, 2.4, -47], up: [0, 1, 0.1] },
  { at: [85, 2.4, -54], up: [0.1, 1, 0] },
  { at: [99, 3.2, -60], up: [0.1, 1, 0] },
  { at: [111, 4, -69], up: [0, 1, 0] },
  { at: [121, 4, -81], up: [-0.1, 1, 0] },
  { at: [132, 3, -91], up: [-0.1, 1, 0.1] },
  { at: [146, 2, -98], up: [0, 1, 0.1] },
  { at: [159, 2, -106], up: [0.1, 1, 0] },
  { at: [170, 3, -117], up: [0, 1, 0] },
  { at: [182, 3, -128], up: [-0.1, 1, 0] },
  { at: [194, 2.4, -140], up: [-0.1, 1, 0.1] },
  { at: [208, 2, -149], up: [0, 1, 0.1] },
  { at: [222, 2.4, -157], up: [0.1, 1, 0] },
  { at: [235, 3, -167], up: [0, 1, 0] },
  { at: [246, 3.2, -179], up: [-0.1, 1, 0] },
  { at: [258, 2.8, -190], up: [-0.1, 1, 0.1] },
  { at: [272, 2.2, -198] },
]
const UPRIGHT: [number, number, number] = [0.08, 1, 0]

const SAMPLES = 1760
const SMOOTHING_PASSES = 24
/** Half the stretch averaged for the camera's path, in world units. */
const CALM = 16
const FACE_STEPS = 24
const CORNER_STEPS = 8
/** Half the thickness: the long edges are fully round. */
const CORNER_RADIUS = THICKNESS / 2

/** Position and orientation at one point of the top edge. */
export interface EdgeFrame {
  position: THREE.Vector3
  tangent: THREE.Vector3
  /** Up along the sheet, towards its top edge. */
  up: THREE.Vector3
  /** Out of the wide face the balls roll on. */
  normal: THREE.Vector3
}

export interface EdgePath {
  length: number
  enter: number
  leave: number
  /** Writes the frame at `distance` from the start into `out`. */
  sample: (distance: number, out: EdgeFrame) => EdgeFrame
  /** The same journey with the folds averaged out: a calm line for the camera. */
  calm: (distance: number, out: THREE.Vector3) => THREE.Vector3
}

export function createFrame(): EdgeFrame {
  return {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    up: new THREE.Vector3(),
    normal: new THREE.Vector3(),
  }
}

function smooth(points: THREE.Vector3[], passes: number) {
  let current = points
  for (let pass = 0; pass < passes; pass++) {
    const previous = current
    current = previous.map((q, i) =>
      i === 0 || i === previous.length - 1
        ? q
        : q.clone().multiplyScalar(2).add(previous[i - 1]).add(previous[i + 1]).multiplyScalar(0.25),
    )
  }
  return current
}

/** Moving average over `reach` samples to either side. */
function average(points: THREE.Vector3[], reach: number) {
  return points.map((_, i) => {
    const r = Math.min(reach, i, points.length - 1 - i)
    const sum = new THREE.Vector3()
    for (let j = i - r; j <= i + r; j++) sum.add(points[j])
    return sum.divideScalar(2 * r + 1)
  })
}

export function createPath(): EdgePath {
  const line = new THREE.CatmullRomCurve3(
    EDGE.map((k) => new THREE.Vector3(...k.at)),
    false,
    'centripetal',
  )
  line.arcLengthDivisions = 4000
  const ups = EDGE.map((k) => new THREE.Vector3(...(k.up ?? UPRIGHT)).normalize())

  const spans = EDGE.length - 1
  const rawPositions: THREE.Vector3[] = []
  const rawUps: THREE.Vector3[] = []
  const knotSamples: number[] = []
  for (let i = 0; i <= SAMPLES; i++) {
    const u = line.getUtoTmapping(i / SAMPLES, 0)
    const k = Math.min(Math.floor(u * spans), spans - 1)
    knotSamples[k] ??= i
    rawPositions.push(line.getPoint(u))
    rawUps.push(ups[k].clone().lerp(ups[k + 1], u * spans - k))
  }
  const positions = smooth(rawPositions, SMOOTHING_PASSES)
  const smoothUps = smooth(rawUps, 60)

  const distances = [0]
  const frames = positions.map((position, i): EdgeFrame => {
    if (i > 0) distances.push(distances[i - 1] + position.distanceTo(positions[i - 1]))
    const tangent = positions[Math.min(i + 1, SAMPLES)]
      .clone()
      .sub(positions[Math.max(i - 1, 0)])
      .normalize()
    // Not squared up to the tangent: sloping edges must not make the sheet's foot swing.
    const up = smoothUps[i].normalize()
    return { position, tangent, up, normal: new THREE.Vector3().crossVectors(up, tangent).normalize() }
  })
  const length = distances[SAMPLES]
  const reach = Math.round((CALM / length) * SAMPLES)
  const calmPoints = average(average(positions, reach), reach)

  let index = 0
  let blend = 0
  const locate = (distance: number) => {
    const d = THREE.MathUtils.clamp(distance, 0, length)
    // Samples are almost evenly spaced, so the guess is at most a step or two off.
    index = Math.min(Math.floor((d / length) * SAMPLES), SAMPLES - 1)
    while (index > 0 && distances[index] > d) index--
    while (index < SAMPLES - 1 && distances[index + 1] < d) index++
    blend = (d - distances[index]) / (distances[index + 1] - distances[index])
  }
  const sample = (distance: number, out: EdgeFrame) => {
    locate(distance)
    const a = frames[index]
    const b = frames[index + 1]
    out.position.lerpVectors(a.position, b.position, blend)
    out.tangent.lerpVectors(a.tangent, b.tangent, blend).normalize()
    out.up.lerpVectors(a.up, b.up, blend).normalize()
    out.normal.lerpVectors(a.normal, b.normal, blend).normalize()
    return out
  }
  const calm = (distance: number, out: THREE.Vector3) => {
    locate(distance)
    return out.lerpVectors(calmPoints[index], calmPoints[index + 1], blend)
  }
  const at = (mark: Knot['mark']) => distances[knotSamples[EDGE.findIndex((k) => k.mark === mark)]]
  return { length, enter: at('enter'), leave: at('leave'), sample, calm }
}

export interface RollLine {
  /** Length of the line the ball's centre follows. */
  length: number
  /** Ribbon distance once the ball has rolled `travel` along its own line. */
  distanceAt: (travel: number) => number
  /** The same without the changes of pace in the bends, for the camera. */
  evenDistanceAt: (travel: number) => number
}

/**
 * A ball rolls beside the ribbon's middle, so its way is shorter on the inside of a
 * bend and longer on the outside. Measuring that line lets it keep a steady speed.
 */
export function createRollLine(
  path: EdgePath,
  from: number,
  to: number,
  depth: number,
  out: number,
): RollLine {
  const frame = createFrame()
  const point = new THREE.Vector3()
  const previous = new THREE.Vector3()
  const place = (distance: number) => {
    path.sample(distance, frame)
    return point
      .copy(frame.position)
      .addScaledVector(frame.up, -depth)
      .addScaledVector(frame.normal, out)
  }
  const fine = 6000
  const travelled = [0]
  previous.copy(place(from))
  for (let i = 1; i <= fine; i++) {
    place(from + ((to - from) * i) / fine)
    travelled.push(travelled[i - 1] + point.distanceTo(previous))
    previous.copy(point)
  }
  const length = travelled[fine]

  // The inverse, evenly spaced in travel.
  const count = 3000
  const distances: number[] = []
  for (let i = 0, j = 0; i <= count; i++) {
    const travel = (i / count) * length
    while (j < fine - 1 && travelled[j + 1] < travel) j++
    const step = travelled[j + 1] - travelled[j]
    const blend = step > 0 ? Math.min((travel - travelled[j]) / step, 1) : 0
    distances.push(from + ((to - from) * (j + blend)) / fine)
  }
  const reach = Math.round((8 / length) * count)
  const soften = (values: number[]) => {
    const sums = [0]
    for (const v of values) sums.push(sums[sums.length - 1] + v)
    return values.map((_, i) => {
      const r = Math.min(reach, i, count - i)
      return (sums[i + r + 1] - sums[i - r]) / (2 * r + 1)
    })
  }
  const even = soften(soften(distances))
  const read = (table: number[]) => (travel: number) => {
    const x = THREE.MathUtils.clamp(travel / length, 0, 1) * count
    const i = Math.min(Math.floor(x), count - 1)
    return THREE.MathUtils.lerp(table[i], table[i + 1], x - i)
  }
  return { length, distanceAt: read(distances), evenDistanceAt: read(even) }
}

/** Cross-section: a tall slab with rounded edges. y is 0 at the top edge. */
function createProfile() {
  const h = THICKNESS / 2 - CORNER_RADIUS
  const points: { x: number; y: number; edge: number }[] = []
  const corner = (y: number, x: number, quarter: number) => {
    for (let i = 0; i <= CORNER_STEPS; i++) {
      const a = (quarter + i / CORNER_STEPS) * (Math.PI / 2)
      points.push({
        x: x + Math.sin(a) * CORNER_RADIUS,
        y: y + Math.cos(a) * CORNER_RADIUS,
        edge: Math.abs(Math.cos(a)),
      })
    }
  }
  const top = -CORNER_RADIUS
  const foot = -WIDTH + CORNER_RADIUS
  const face = (from: number, to: number, x: number) => {
    for (let i = 1; i < FACE_STEPS; i++) {
      points.push({ x, y: from + ((to - from) * i) / FACE_STEPS, edge: 0 })
    }
  }
  corner(top, -h, -1)
  corner(top, h, 0)
  face(top, foot, THICKNESS / 2)
  corner(foot, h, 1)
  corner(foot, -h, 2)
  face(foot, top, -THICKNESS / 2)
  // The corners meet in the middle of a fully round edge; keep one point of each pair.
  return points.filter((q, i) => {
    const p = points[(i || points.length) - 1]
    return Math.hypot(q.x - p.x, q.y - p.y) > 1e-6
  })
}

export function createRibbon(path: EdgePath) {
  const profile = createProfile()
  const ring = profile.length
  const position = new Float32Array((SAMPLES + 1) * ring * 3)
  // x: along, world units, y: 0 at the foot to 1 at the top edge, z: 1 on the narrow edges
  const surface = new Float32Array((SAMPLES + 1) * ring * 3)
  // Out of the wide face the balls roll on, the same all round the profile.
  const face = new Float32Array((SAMPLES + 1) * ring * 3)
  const index = new Uint32Array(SAMPLES * ring * 6)
  const frame = createFrame()
  const point = new THREE.Vector3()

  let v = 0
  for (let i = 0; i <= SAMPLES; i++) {
    const distance = (i / SAMPLES) * path.length
    path.sample(distance, frame)
    for (const q of profile) {
      point
        .copy(frame.position)
        .addScaledVector(frame.up, q.y)
        .addScaledVector(frame.normal, q.x)
        .toArray(position, v * 3)
      frame.normal.toArray(face, v * 3)
      surface[v * 3] = distance
      surface[v * 3 + 1] = 1 + q.y / WIDTH
      surface[v * 3 + 2] = q.edge
      v++
    }
  }
  // Far end first: the glass blends over what is already drawn, and both the opening
  // view and the ride look along the ribbon from its start.
  let n = 0
  for (let i = SAMPLES - 1; i >= 0; i--) {
    for (let j = 0; j < ring; j++) {
      const a = i * ring + j
      const b = i * ring + ((j + 1) % ring)
      index.set([a, a + ring, b, b, a + ring, b + ring], n)
      n += 6
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('aSurface', new THREE.BufferAttribute(surface, 3))
  geometry.setAttribute('aFace', new THREE.BufferAttribute(face, 3))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.computeVertexNormals()
  return geometry
}

/** Specks floating around the sheet, densest close to it. */
export function createDust(path: EdgePath, count: number) {
  const position = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  const frame = createFrame()
  const point = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    path.sample(Math.random() * path.length, frame)
    const spread = (0.4 + Math.random() ** 2 * 5) * (Math.random() < 0.5 ? -1 : 1)
    point
      .copy(frame.position)
      .addScaledVector(frame.up, 3 - Math.random() * (WIDTH + 3))
      .addScaledVector(frame.normal, spread)
      .toArray(position, i * 3)
    seed[i] = Math.random()
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  return geometry
}
