import * as THREE from 'three'

/** One band of the bundle. All bands follow the same track side by side. */
interface Band {
  /** Sideways position of its centre line. */
  lane: number
  width: number
  /** How far it rises above (or sinks below) the shared track. */
  lift: number
}

export const BANDS: Band[] = [
  { lane: -8.6, width: 2, lift: -3.6 },
  { lane: -6.5, width: 1.5, lift: -2.2 },
  { lane: -4.4, width: 2.2, lift: -0.8 },
  { lane: -2.95, width: 0.7, lift: -2 },
  { lane: -1.8, width: 1.3, lift: 1 },
  { lane: 0, width: 2, lift: -0.5 },
  { lane: 1.75, width: 1.2, lift: 0.8 },
]
/** The band the held ball rides on. Passing balls use the others. */
export const RIDE_BAND = 5

interface Knot {
  at: [number, number, number]
  /** Banking in degrees, like a race track. */
  roll: number
  /** How much of each band's lift applies here; changing it makes bands weave. */
  spread: number
}

/** The shared track: up from below, over the arch, then away on long curves. */
const TRACK: Knot[] = [
  { at: [0, -27, 23], roll: 0, spread: 0.7 },
  { at: [0, -18, 15.6], roll: 0, spread: 0.7 },
  { at: [0, -10, 9.2], roll: 0, spread: 0.75 },
  { at: [0, -4.4, 5], roll: 0, spread: 0.85 },
  { at: [0, -0.5, 2.2], roll: 0, spread: 1 },
  { at: [0, 1.3, -0.6], roll: 0, spread: 1 },
  { at: [0, 0.2, -3.3], roll: 0, spread: 1 },
  { at: [0, -3.6, -5.2], roll: 0, spread: 0.9 },
  { at: [0, -9.5, -8], roll: 0, spread: 0.7 },
  { at: [1, -14.5, -14], roll: 8, spread: 0.6 },
  { at: [4.5, -15.5, -23], roll: 24, spread: 0.8 },
  { at: [12, -11, -31], roll: 26, spread: 1.1 },
  { at: [20, -5, -38], roll: 6, spread: 1.2 },
  { at: [26, -4.5, -47], roll: -18, spread: 0.9 },
  { at: [26, -10, -58], roll: -32, spread: 0.7 },
  { at: [18, -15, -68], roll: -26, spread: 0.9 },
  { at: [8, -11, -77], roll: 0, spread: 1.2 },
  { at: [2, -4, -88], roll: 18, spread: 1 },
  { at: [2, -2, -102], roll: 10, spread: 0.8 },
  { at: [6, -7, -118], roll: 0, spread: 0.8 },
]

export const THICKNESS = 0.5
const SAMPLES = 620
const SMOOTHING_PASSES = 50
const FACE_STEPS = 6
const CORNER_STEPS = 4
const CORNER_RADIUS = 0.05
const UP = new THREE.Vector3(0, 1, 0)

/** Position and orientation of a band at one point of its length. */
export interface BandFrame {
  position: THREE.Vector3
  tangent: THREE.Vector3
  /** Direction across the band. */
  side: THREE.Vector3
  /** Points out of the top face, where balls travel. */
  normal: THREE.Vector3
}

export interface BandPath {
  band: Band
  length: number
  /** Writes the frame at `distance` from the start into `out`. */
  sample: (distance: number, out: BandFrame) => BandFrame
}

export function createFrame(): BandFrame {
  return {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    side: new THREE.Vector3(),
    normal: new THREE.Vector3(),
  }
}

function smooth(points: THREE.Vector3[]) {
  let current = points
  for (let pass = 0; pass < SMOOTHING_PASSES; pass++) {
    const previous = current
    current = previous.map((q, i) =>
      i === 0 || i === previous.length - 1
        ? q
        : q.clone().multiplyScalar(2).add(previous[i - 1]).add(previous[i + 1]).multiplyScalar(0.25),
    )
  }
  return current
}

/** Sideways direction at every knot: level with the ground, then banked. */
function trackSides() {
  const at = TRACK.map((k) => new THREE.Vector3(...k.at))
  return at.map((_, i) => {
    const heading = at[Math.min(i + 1, at.length - 1)].clone().sub(at[Math.max(i - 1, 0)])
    heading.y = 0
    heading.normalize()
    return new THREE.Vector3()
      .crossVectors(heading, UP)
      .applyAxisAngle(heading, THREE.MathUtils.degToRad(TRACK[i].roll))
  })
}

export function createPaths(): BandPath[] {
  const sides = trackSides()
  return BANDS.map((band) => {
    const line = new THREE.CatmullRomCurve3(
      TRACK.map((k, i) =>
        new THREE.Vector3(...k.at)
          .addScaledVector(sides[i], band.lane)
          .addScaledVector(UP, band.lift * k.spread),
      ),
      false,
      'centripetal',
    )
    line.arcLengthDivisions = 1600
    const spans = TRACK.length - 1
    const rawPositions: THREE.Vector3[] = []
    const rawSides: THREE.Vector3[] = []
    for (let i = 0; i <= SAMPLES; i++) {
      const u = line.getUtoTmapping(i / SAMPLES, 0)
      const k = Math.min(Math.floor(u * spans), spans - 1)
      rawPositions.push(line.getPoint(u))
      rawSides.push(sides[k].clone().lerp(sides[k + 1], u * spans - k))
    }
    const positions = smooth(rawPositions)
    const smoothSides = smooth(rawSides)

    const distances = [0]
    const frames = positions.map((position, i): BandFrame => {
      if (i > 0) distances.push(distances[i - 1] + position.distanceTo(positions[i - 1]))
      const tangent = positions[Math.min(i + 1, SAMPLES)]
        .clone()
        .sub(positions[Math.max(i - 1, 0)])
        .normalize()
      const side = smoothSides[i].addScaledVector(tangent, -smoothSides[i].dot(tangent)).normalize()
      return { position, tangent, side, normal: new THREE.Vector3().crossVectors(side, tangent) }
    })
    const length = distances[SAMPLES]

    const sample = (distance: number, out: BandFrame) => {
      const d = THREE.MathUtils.clamp(distance, 0, length)
      // Samples are almost evenly spaced, so the guess is at most a step or two off.
      let i = Math.min(Math.floor((d / length) * SAMPLES), SAMPLES - 1)
      while (i > 0 && distances[i] > d) i--
      while (i < SAMPLES - 1 && distances[i + 1] < d) i++
      const f = (d - distances[i]) / (distances[i + 1] - distances[i])
      const a = frames[i]
      const b = frames[i + 1]
      out.position.lerpVectors(a.position, b.position, f)
      out.tangent.lerpVectors(a.tangent, b.tangent, f).normalize()
      out.side.lerpVectors(a.side, b.side, f).normalize()
      out.normal.lerpVectors(a.normal, b.normal, f).normalize()
      return out
    }
    return { band, length, sample }
  })
}

/** Cross-section: a slab with slightly rounded edges. */
function createProfile(width: number) {
  const hw = width / 2 - CORNER_RADIUS
  const hh = THICKNESS / 2 - CORNER_RADIUS
  const points: { x: number; y: number; wall: number }[] = []
  const corner = (cx: number, cy: number, quarter: number) => {
    for (let i = 0; i <= CORNER_STEPS; i++) {
      const a = (quarter + i / CORNER_STEPS) * (Math.PI / 2)
      const x = Math.cos(a)
      points.push({ x: cx + x * CORNER_RADIUS, y: cy + Math.sin(a) * CORNER_RADIUS, wall: x })
    }
  }
  const face = (from: number, y: number) => {
    for (let i = 1; i < FACE_STEPS; i++) {
      points.push({ x: from * (1 - (2 * i) / FACE_STEPS), y, wall: 0 })
    }
  }
  corner(hw, -hh, -1)
  corner(hw, hh, 0)
  face(hw, THICKNESS / 2)
  corner(-hw, hh, 1)
  corner(-hw, -hh, 2)
  face(-hw, -THICKNESS / 2)
  return points
}

export function createBandGeometry(path: BandPath) {
  const { width } = path.band
  const profile = createProfile(width)
  const ring = profile.length
  const position = new Float32Array((SAMPLES + 1) * ring * 3)
  // x: along, world units, y: across 0-1, z: 1 on the right wall, -1 on the left
  const surface = new Float32Array((SAMPLES + 1) * ring * 3)
  const top = new Float32Array((SAMPLES + 1) * ring * 3)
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
        .addScaledVector(frame.side, q.x)
        .addScaledVector(frame.normal, q.y)
        .toArray(position, v * 3)
      frame.normal.toArray(top, v * 3)
      surface[v * 3] = distance
      surface[v * 3 + 1] = q.x / width + 0.5
      surface[v * 3 + 2] = q.wall
      v++
    }
  }
  let n = 0
  for (let i = 0; i < SAMPLES; i++) {
    for (let j = 0; j < ring; j++) {
      const a = i * ring + j
      const b = i * ring + ((j + 1) % ring)
      index.set([a, b, a + ring, b, b + ring, a + ring], n)
      n += 6
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('aSurface', new THREE.BufferAttribute(surface, 3))
  geometry.setAttribute('aTop', new THREE.BufferAttribute(top, 3))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.computeVertexNormals()
  return geometry
}

/** Specks floating around the bands, densest close to them. */
export function createDust(paths: BandPath[], count: number) {
  const position = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  const frame = createFrame()
  const point = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    const path = paths[Math.floor(Math.random() * paths.length)]
    path.sample(Math.random() * path.length, frame)
    const angle = Math.random() * Math.PI * 2
    const spread = 0.2 + Math.random() ** 2 * 5
    point
      .copy(frame.position)
      .addScaledVector(frame.side, (Math.random() - 0.5) * path.band.width + Math.cos(angle) * spread)
      .addScaledVector(frame.normal, Math.sin(angle) * (THICKNESS / 2 + spread))
      .toArray(position, i * 3)
    seed[i] = Math.random()
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  return geometry
}
