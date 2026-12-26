import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { Leva, useControls } from 'leva'
import * as THREE from 'three'
import { createBeams } from './beams'
import { driftPoint } from './drift'
import { createCrystal, createStudio } from './crystal'
import { PASSING_COUNT, createPassingBalls } from './passingBalls'
import { createDust, createFrame, createPath, createRibbon } from './ribbon'
import {
  backdropFragment,
  backdropVertex,
  beamFragment,
  beamVertex,
  dustFragment,
  dustVertex,
  ribbonFragment,
  ribbonVertex,
} from './shaders'
import { useHold } from './useHold'

/** Slot 0 is the ball you ride with, the rest pass by on their own. */
const BALL_COUNT = PASSING_COUNT + 1
const DUST_COUNT = 30000
const FOV = 38
/** Distance the fog is tuned for; pulling further back shifts the fog with it. */
const FOG_DISTANCE = 15
/** Half-width of the scene that must stay visible on narrow screens. */
const IDLE_HALF_WIDTH = 6.4
/** What the opening view looks at. Left of the folds, to leave room for a headline. */
const IDLE_TARGET = new THREE.Vector3(0, 0, 0)
const IDLE_TARGET_NARROW = new THREE.Vector3(5.4, 0, 0)

/** How far the ride goes on after the folds. The ribbon carries on into the fog. */
const RIDE_BEYOND = 135
const RIDE_RADIUS = 0.54

/** Part of the ride during which the camera leaves the opening view for the ball. */
const SWING_FROM = 0.01
const SWING_TO = 0.15
/** How sharply the ride reaches full speed; higher is more sudden. */
const LAUNCH = 5
const CHASE_DISTANCE = 9
const CHASE_HEIGHT = 4.4

const { damp, lerp, smootherstep, smoothstep } = THREE.MathUtils

// Dev only: ?flight=0.5 opens part-way through the ride, ?angle=30&height=12 turn the
// opening view, ?panel=0 hides the sliders.
const query = new URLSearchParams(import.meta.env.DEV ? window.location.search : '')

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

function Scene() {
  const colors = useControls('Colours', {
    shadow: '#020b08',
    deep: '#06281e',
    body: '#0b4a36',
    bright: '#12805c',
    glow: '#3ddc97',
    contrast: { value: 2.2, min: 0.5, max: 5, step: 0.05 },
  })
  const noise = useControls('Noise', {
    ribbonGrain: { value: 0.12, min: 0, max: 1.5, step: 0.01 },
    backgroundGrain: { value: 0.45, min: 0, max: 1, step: 0.01 },
    grainSize: { value: 0.8, min: 0.4, max: 4, step: 0.1 },
    dust: { value: 0.4, min: 0, max: 1, step: 0.01 },
  })
  const view = useControls('Opening view', {
    distance: { value: 24, min: 8, max: 34, step: 0.5 },
    angle: { value: Number(query.get('angle') ?? 0), min: -80, max: 80, step: 1 },
    height: { value: Number(query.get('height') ?? 38), min: -40, max: 60, step: 1 },
  })
  const ride = useControls('Ride', {
    seconds: { value: 7, min: 2, max: 30, step: 0.5 },
    beams: { value: 1, min: 0, max: 2, step: 0.05 },
    rewind: { value: 2.8, min: 0.5, max: 6, step: 0.1 },
    // Scrubs the ride by hand. At 0, holding the mouse is in control.
    flight: { value: Number(query.get('flight')) || 0, min: 0, max: 1, step: 0.001 },
  })
  const { ballGrain, shine } = useControls('Balls', {
    shine: { value: 1, min: 0, max: 3, step: 0.05 },
    ballGrain: { value: 0.2, min: 0, max: 1.5, step: 0.01 },
  })

  const { gl, size, viewport } = useThree()
  const path = useMemo(createPath, [])
  const ribbonGeometry = useMemo(() => createRibbon(path), [path])
  const dustGeometry = useMemo(() => createDust(path, DUST_COUNT), [path])
  const beams = useMemo(() => createBeams(path), [path])
  const passing = useMemo(() => createPassingBalls(path.enter, path.leave), [path])
  useEffect(() => () => ribbonGeometry.dispose(), [ribbonGeometry])
  useEffect(() => () => dustGeometry.dispose(), [dustGeometry])
  useEffect(() => () => beams.geometry.dispose(), [beams])

  // One set of uniform objects, shared by reference between all materials.
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uRide: { value: 0 },
      uFogShift: { value: 0 },
      uPixelRatio: { value: 1 },
      uAspect: { value: 1 },
      uShadow: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color() },
      uBody: { value: new THREE.Color() },
      uBright: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
      uContrast: { value: 1 },
      uGrain: { value: 0 },
      uGrainSize: { value: 1 },
      uOpacity: { value: 0 },
      uDustScale: { value: 1 },
      uBalls: { value: Array.from({ length: BALL_COUNT }, () => new THREE.Vector4()) },
      uBallGrain: { value: 0 },
      uShine: { value: 0 },
      uResolution: { value: new THREE.Vector2() },
      uLeave: { value: 0 },
      uBeamPower: { value: 0 },
    }),
    [],
  )
  const materials = useMemo(() => {
    const ribbon = new THREE.ShaderMaterial({
      vertexShader: ribbonVertex,
      fragmentShader: ribbonFragment,
      defines: { BALL_COUNT },
      side: THREE.DoubleSide,
    })
    const dust = new THREE.ShaderMaterial({
      vertexShader: dustVertex,
      fragmentShader: dustFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const backdrop = new THREE.ShaderMaterial({
      vertexShader: backdropVertex,
      fragmentShader: backdropFragment,
      depthTest: false,
      depthWrite: false,
    })
    const beams = new THREE.ShaderMaterial({
      vertexShader: beamVertex,
      fragmentShader: beamFragment,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
    ribbon.uniforms = uniforms
    beams.uniforms = uniforms
    dust.uniforms = { ...uniforms, uColor: uniforms.uGlow }
    backdrop.uniforms = { ...uniforms, uGrain: { value: 0 } }
    return { ribbon, dust, beams, backdrop, crystal: createCrystal(uniforms) }
  }, [uniforms])
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials])

  useEffect(() => {
    const studio = createStudio(gl)
    materials.crystal.envMap = studio.texture
    materials.crystal.needsUpdate = true
    return () => studio.dispose()
  }, [gl, materials])

  const aspect = size.width / size.height
  const idleDistance = Math.max(
    view.distance,
    IDLE_HALF_WIDTH / (Math.tan(((FOV / 2) * Math.PI) / 180) * aspect),
  )
  uniforms.uShadow.value.set(colors.shadow)
  uniforms.uDeep.value.set(colors.deep)
  uniforms.uBody.value.set(colors.body)
  uniforms.uBright.value.set(colors.bright)
  uniforms.uGlow.value.set(colors.glow)
  uniforms.uContrast.value = colors.contrast
  uniforms.uGrain.value = noise.ribbonGrain
  uniforms.uGrainSize.value = noise.grainSize
  uniforms.uOpacity.value = noise.dust
  uniforms.uPixelRatio.value = viewport.dpr
  uniforms.uAspect.value = aspect
  uniforms.uResolution.value.set(size.width, size.height).multiplyScalar(viewport.dpr)
  uniforms.uDustScale.value = THREE.MathUtils.clamp(size.height / 800, 0.4, 1.5)
  uniforms.uFogShift.value = idleDistance - FOG_DISTANCE
  uniforms.uBallGrain.value = ballGrain
  uniforms.uShine.value = shine
  materials.backdrop.uniforms.uGrain.value = noise.backgroundGrain

  const narrow = 1 - smoothstep(aspect, 0.7, 1.5)

  const { enter, leave } = path
  uniforms.uLeave.value = leave

  const held = useHold()
  const ballMeshes = useRef<(THREE.Mesh | null)[]>([])
  const state = useRef({ progress: 0, speed: 0, distance: enter, mouse: new THREE.Vector2() })
  const scratch = useMemo(
    () => ({
      frame: createFrame(),
      ball: new THREE.Vector3(),
      idlePosition: new THREE.Vector3(),
      idleTarget: new THREE.Vector3(),
      chasePosition: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
      target: new THREE.Vector3(),
      matrix: new THREE.Matrix4(),
      turn: new THREE.Quaternion(),
      up: new THREE.Vector3(0, 1, 0),
    }),
    [],
  )

  /** Seats a ball on the edge, turned by the distance it has rolled. */
  const placeBall = (slot: number, distance: number, radius: number, time: number) => {
    const { frame, ball } = scratch
    const mesh = ballMeshes.current[slot]
    const uniform = uniforms.uBalls.value[slot]
    path.sample(distance, frame)
    ball.copy(frame.position).addScaledVector(frame.up, radius)
    driftPoint(ball, time)
    uniform.set(ball.x, ball.y, ball.z, radius)
    if (mesh) mesh.visible = radius > 0
    if (mesh && radius > 0) {
      mesh.position.copy(ball)
      mesh.scale.setScalar(radius)
      mesh.quaternion.setFromAxisAngle(frame.normal, distance / radius)
    }
  }

  useFrame(({ camera, pointer }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1)
    const s = state.current
    const q = scratch
    if (!reducedMotion) {
      uniforms.uTime.value += delta
      s.mouse.lerp(pointer, 1 - Math.exp(-delta * 2.5))
    }
    const time = uniforms.uTime.value

    // Hold: build up speed. Release: snap back fast, then settle.
    if (ride.flight > 0) {
      s.progress = ride.flight
      s.speed = 0
    } else if (held.current) {
      const brake = smoothstep(1 - s.progress, 0, 0.12)
      s.speed = damp(Math.max(s.speed, 0), brake / ride.seconds, LAUNCH, delta)
      s.progress = Math.min(1, s.progress + s.speed * delta)
    } else {
      const before = s.progress
      s.progress = damp(s.progress, 0, ride.rewind, delta)
      if (s.progress < 1e-5) s.progress = 0
      s.speed = delta > 0 ? (s.progress - before) / delta : 0
    }
    const chase = smootherstep(s.progress, SWING_FROM, SWING_TO)
    uniforms.uRide.value = chase

    // Balls that pass by on their own. They make way for the one you ride with.
    const alone = 1 - smoothstep(s.progress, 0, 0.03)
    if (!reducedMotion && alone > 0) passing.update(delta)
    passing.balls.forEach((b, i) =>
      placeBall(i + 1, b.distance, b.active && !reducedMotion ? b.radius * alone : 0, time),
    )

    // The ridden ball waits out of sight below. Placed last: the camera uses its frame.
    const distance = lerp(enter, leave + RIDE_BEYOND, s.progress)
    placeBall(0, distance, RIDE_RADIUS, time)
    const { ball } = q

    // Opening view, with a little parallax.
    const turn = THREE.MathUtils.degToRad(view.angle) + s.mouse.x * 0.04
    const rise = THREE.MathUtils.degToRad(view.height) + s.mouse.y * 0.03
    q.idleTarget.lerpVectors(IDLE_TARGET, IDLE_TARGET_NARROW, narrow)
    q.idlePosition
      .set(Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise))
      .multiplyScalar(idleDistance)
      .add(q.idleTarget)

    // Chase view: gliding above the middle of the folds while the ball swings
    // from side to side on the edge below.
    path.calm(distance - CHASE_DISTANCE, q.chasePosition)
    q.chasePosition.y += CHASE_HEIGHT
    path.calm(distance + CHASE_DISTANCE, q.ahead)
    // Looking ahead calms the turns; narrow screens must stay closer to the ball.
    q.target.copy(ball).lerp(q.ahead, lerp(0.5, 0.1, narrow))

    camera.position.lerpVectors(q.idlePosition, q.chasePosition, chase)
    // At this speed the crests would jerk the view, so the turning is eased a little.
    // The eye finds the ball before the camera gets there, so the swing never looks away.
    q.target.lerpVectors(q.idleTarget, q.target, smoothstep(chase, 0, 0.5))
    q.turn.setFromRotationMatrix(q.matrix.lookAt(camera.position, q.target, q.up))
    camera.quaternion.slerp(q.turn, ride.flight > 0 ? 1 : 1 - Math.exp(-delta * 14))

    // Beams run at the camera along the ribbon, and away from it on the rewind.
    const pace = ride.flight > 0 ? 1 : THREE.MathUtils.clamp(s.speed * ride.seconds, -2, 1)
    uniforms.uBeamPower.value = reducedMotion ? 0 : chase * Math.min(Math.abs(pace), 1) * ride.beams
    beams.update(distance, distance - s.distance, pace, delta, time)
    s.distance = distance

    // Widen the lens with speed.
    if (camera instanceof THREE.PerspectiveCamera) {
      const rush = reducedMotion ? 0 : Math.min(Math.abs(s.speed) * ride.seconds, 1.6)
      camera.fov = damp(camera.fov, FOV + chase * (16 + rush * 20), 5, delta)
      camera.updateProjectionMatrix()
    }
  })

  return (
    <>
      <mesh material={materials.backdrop} frustumCulled={false} renderOrder={-1}>
        <planeGeometry args={[2, 2]} />
      </mesh>
      <mesh geometry={ribbonGeometry} material={materials.ribbon} frustumCulled={false} />
      {Array.from({ length: BALL_COUNT }, (_, i) => (
        <mesh
          key={i}
          ref={(mesh) => {
            ballMeshes.current[i] = mesh
          }}
          material={materials.crystal}
        >
          <sphereGeometry args={[1, 48, 32]} />
        </mesh>
      ))}
      <mesh
        geometry={beams.geometry}
        material={materials.beams}
        frustumCulled={false}
        renderOrder={2}
      />
      <points geometry={dustGeometry} material={materials.dust} frustumCulled={false} />
    </>
  )
}

export function HeroCanvas() {
  return (
    <div className="hero-canvas" aria-hidden="true">
      <div data-no-hold>
        <Leva
          hidden={!import.meta.env.DEV || query.get('panel') === '0'}
          titleBar={{ title: 'Tune the look' }}
        />
      </div>
      <Canvas
        flat
        dpr={[1, 1.75]}
        camera={{ fov: FOV, near: 0.05, far: 90, position: [0, 0, FOG_DISTANCE] }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
      >
        <Scene />
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur intensity={0.8} luminanceThreshold={0.4} luminanceSmoothing={0.3} />
        </EffectComposer>
      </Canvas>
    </div>
  )
}
