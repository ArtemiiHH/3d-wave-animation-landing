import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { Leva, useControls } from 'leva'
import * as THREE from 'three'
import { createBeams } from './beams'
import { driftPoint } from './drift'
import { createCrystal, createStudio } from './crystal'
import { PASSING_COUNT, createPassingBalls } from './passingBalls'
import { THICKNESS, WIDTH, createDust, createFrame, createPath, createRibbon, createRollLine } from './ribbon'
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
import { RIPPLE_COUNT, createRipples } from './ripples'
import { createRideClock } from './rideClock'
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
/** On narrow screens the ribbon moves down under the headline, by this part of half the
 * screen's height. */
const IDLE_DROP = 0.7

/** Where the ridden ball waits: just out of sight behind the first fold, so that it
 * comes rolling out right after the press. */
const RIDE_FROM = 11
/** How far the ride goes on after the folds. The ribbon carries on into the fog. */
const RIDE_BEYOND = 240
const RIDE_RADIUS = 0.54

/** Part of the ride during which the camera leaves the opening view for the ball. */
const SWING_FROM = 0.0075
const SWING_TO = 0.1
/** How sharply the ride reaches full speed; higher is more sudden. */
const LAUNCH = 5
/** Through the folds the camera keeps one steady heading, high above them, and never
 * turns with them. This is its offset from the calm line through their middle, picked
 * so that the folds hide the ball as little as possible. */
const FOLD_VIEW = new THREE.Vector3().setFromSphericalCoords(
  10,
  THREE.MathUtils.degToRad(15),
  THREE.MathUtils.degToRad(45),
)
/** After the folds the camera settles over the wide face, right behind the ball. */
const ROAD_DISTANCE = 6
const ROAD_HEIGHT = 2.9
/** The ridden ball rolls along the middle of the ribbon, all the way. */
const RIDE_DEPTH = WIDTH / 2

const { damp, lerp, smootherstep, smoothstep } = THREE.MathUtils

// Dev only: ?flight=0.5 opens part-way through the ride, ?angle=30&height=12 turn the
// opening view, ?panel=1 shows the sliders.
const query = new URLSearchParams(import.meta.env.DEV ? window.location.search : '')

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface RideEvents {
  /** The ride has started, or has rewound. */
  onRide: (riding: boolean) => void
  /** Part of the ride's duration that has passed, 0 to 1, and the seconds since the ball
   * began to race, negative before that. Called on every change; both run backwards while
   * the ride rewinds. */
  onElapsed: (part: number, racingFor: number) => void
}

function Scene({ onRide, onElapsed }: RideEvents) {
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
    backgroundGrain: { value: 0.3, min: 0, max: 1, step: 0.01 },
    grainSize: { value: 0.8, min: 0.4, max: 4, step: 0.1 },
    dust: { value: 0.4, min: 0, max: 1, step: 0.01 },
  })
  const view = useControls('Opening view', {
    distance: { value: 24, min: 8, max: 34, step: 0.5 },
    angle: { value: Number(query.get('angle') ?? 0), min: -80, max: 80, step: 1 },
    height: { value: Number(query.get('height') ?? 38), min: -40, max: 60, step: 1 },
  })
  const { ripple } = useControls('Hover', {
    ripple: { value: 0.1, min: 0, max: 0.6, step: 0.01 },
  })
  const ride = useControls('Ride', {
    /** Units per second: through the folds, and once the ribbon runs straight. */
    curveSpeed: { value: 14, min: 2, max: 30, step: 0.5 },
    fullSpeed: { value: 36, min: 10, max: 80, step: 1 },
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
  const passing = useMemo(() => createPassingBalls(path), [path])
  const line = useMemo(
    () =>
      createRollLine(
        path,
        path.enter + RIDE_FROM,
        path.leave + RIDE_BEYOND,
        RIDE_DEPTH,
        THICKNESS / 2 + RIDE_RADIUS,
      ),
    [path],
  )
  const ripples = useMemo(() => createRipples(path), [path])
  useEffect(() => ripples.dispose, [ripples])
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
      uRipples: { value: [] as THREE.Vector4[] },
      uLeave: { value: 0 },
      uBeamPower: { value: 0 },
    }),
    [],
  )
  const materials = useMemo(() => {
    const ribbon = new THREE.ShaderMaterial({
      vertexShader: ribbonVertex,
      fragmentShader: ribbonFragment,
      defines: { BALL_COUNT, RIPPLE_COUNT, SHEET_WIDTH: WIDTH.toFixed(2) },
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
  uniforms.uResolution.value.set(size.width, size.height).multiplyScalar(viewport.dpr)
  uniforms.uDustScale.value = THREE.MathUtils.clamp(size.height / 800, 0.4, 1.5)
  uniforms.uFogShift.value = idleDistance - FOG_DISTANCE
  uniforms.uBallGrain.value = ballGrain
  uniforms.uShine.value = shine
  materials.backdrop.uniforms.uGrain.value = noise.backgroundGrain

  const narrow = 1 - smoothstep(aspect, 0.7, 1.5)

  const { enter, leave } = path
  uniforms.uRipples.value = ripples.values
  uniforms.uLeave.value = leave

  const held = useHold()
  // Only a real pointer over the page counts: no hover on touch screens.
  const hover = useRef<THREE.Vector2 | null>(null)
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      if (!(e.target instanceof Element) || !e.target.closest('[data-hold-area]')) {
        hover.current = null
        return
      }
      // Measured here, so that it also works through content laid over the canvas.
      const box = gl.domElement.getBoundingClientRect()
      hover.current ??= new THREE.Vector2()
      hover.current.set(
        ((e.clientX - box.left) / box.width) * 2 - 1,
        1 - ((e.clientY - box.top) / box.height) * 2,
      )
    }
    const out = () => {
      hover.current = null
    }
    window.addEventListener('pointermove', move)
    document.documentElement.addEventListener('pointerleave', out)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', out)
    }
  }, [gl])
  const riding = useRef(false)
  const shownProgress = useRef(0)

  /** Speed while held: gentle through the folds, then racing once the ribbon runs straight. */
  const nextSpeed = useCallback(
    (progress: number, speed: number, delta: number) => {
      const distance = line.distanceAt(progress * line.length)
      const open = smootherstep(distance, leave + 6, leave + 50)
      const cruise = lerp(ride.curveSpeed, ride.fullSpeed, open) / line.length
      const brake = smoothstep(1 - progress, 0, 0.12)
      return damp(Math.max(speed, 0), brake * cruise, LAUNCH, delta)
    },
    [line, leave, ride.curveSpeed, ride.fullSpeed],
  )
  const clock = useMemo(() => {
    // A quarter of the way between the two speeds, the ball visibly takes off.
    const racing = (ride.curveSpeed + (ride.fullSpeed - ride.curveSpeed) / 4) / line.length
    return createRideClock(nextSpeed, racing)
  }, [nextSpeed, ride.curveSpeed, ride.fullSpeed, line])
  const ballMeshes = useRef<(THREE.Mesh | null)[]>([])
  const state = useRef({ progress: 0, speed: 0, distance: enter + RIDE_FROM, mouse: new THREE.Vector2() })
  const scratch = useMemo(
    () => ({
      frame: createFrame(),
      ball: new THREE.Vector3(),
      idlePosition: new THREE.Vector3(),
      idleTarget: new THREE.Vector3(),
      chasePosition: new THREE.Vector3(),
      calm: new THREE.Vector3(),
      behind: createFrame(),
      roadPosition: new THREE.Vector3(),
      roadTarget: new THREE.Vector3(),
      lean: new THREE.Vector3(),
      target: new THREE.Vector3(),
      matrix: new THREE.Matrix4(),
      turn: new THREE.Quaternion(),
      spin: new THREE.Quaternion(),
      up: new THREE.Vector3(0, 1, 0),
    }),
    [],
  )

  /** 0 in the folds, 1 once the wide face has become the road. */
  const roadBlend = (distance: number) => smootherstep(distance, leave - 8, leave + 38)

  /** Seats a ball on the wide face, turned by the distance it has rolled. */
  const placeBall = (
    slot: number,
    distance: number,
    depth: number,
    side: number,
    radius: number,
    time: number,
  ) => {
    const { frame, ball } = scratch
    const mesh = ballMeshes.current[slot]
    const uniform = uniforms.uBalls.value[slot]
    path.sample(distance, frame)
    ball
      .copy(frame.position)
      .addScaledVector(frame.up, -depth)
      .addScaledVector(frame.normal, side * (THICKNESS / 2 + radius) + ripples.height(distance, WIDTH - depth))
    driftPoint(ball, time)
    uniform.set(ball.x, ball.y, ball.z, radius)
    if (mesh) mesh.visible = radius > 0
    if (mesh && radius > 0) {
      mesh.scale.setScalar(radius)
      // Turned step by step: the axis tilts along the way, and a turn worked out from the
      // whole distance would jump with it.
      const rolled = ball.distanceTo(mesh.position)
      if (rolled < 3) {
        const way = Math.sign(distance - (mesh.userData.distance ?? distance))
        mesh.quaternion.premultiply(scratch.spin.setFromAxisAngle(frame.up, (-side * way * rolled) / radius))
      }
      mesh.userData.distance = distance
      mesh.position.copy(ball)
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

    // Release: snap back fast, then settle.
    if (ride.flight > 0) {
      s.progress = ride.flight
      s.speed = 0
    } else if (held.current) {
      s.speed = nextSpeed(s.progress, s.speed, delta)
      s.progress = Math.min(1, s.progress + s.speed * delta)
    } else {
      const before = s.progress
      s.progress = damp(s.progress, 0, ride.rewind, delta)
      if (s.progress < 1e-5) s.progress = 0
      s.speed = delta > 0 ? (s.progress - before) / delta : 0
    }
    if (s.progress !== shownProgress.current) {
      shownProgress.current = s.progress
      const part = clock.elapsed(s.progress)
      onElapsed(part, part * clock.seconds - clock.racingFrom)
    }
    const nowRiding = held.current || s.progress > 0.03
    if (nowRiding !== riding.current) {
      riding.current = nowRiding
      onRide(nowRiding)
    }
    const chase = smootherstep(s.progress, SWING_FROM, SWING_TO)
    uniforms.uRide.value = chase

    // The ribbon ripples under the pointer, but only while nothing else is going on.
    const still = !held.current && s.progress < 0.004 && ride.flight === 0 && !reducedMotion
    ripples.update(delta, still ? hover.current : null, camera, ripple)

    // Balls that pass by on their own. They make way for the one you ride with.
    const alone = 1 - smoothstep(s.progress, 0, 0.03)
    if (!reducedMotion && alone > 0) passing.update(delta)
    passing.balls.forEach((b, i) => {
      const radius = b.active && !reducedMotion ? b.radius * alone : 0
      placeBall(i + 1, b.distance, b.depth, b.side, radius, time)
    })

    // The ridden ball waits out of sight. Placed last: the camera uses its frame.
    // It keeps a steady speed over the surface; the camera follows a softened version.
    const travel = s.progress * line.length
    const distance = line.distanceAt(travel)
    const cameraDistance = line.evenDistanceAt(travel)
    placeBall(0, distance, RIDE_DEPTH, 1, RIDE_RADIUS, time)
    const { ball } = q

    // Opening view, with a little parallax.
    const turn = THREE.MathUtils.degToRad(view.angle) + s.mouse.x * 0.04
    const rise = THREE.MathUtils.degToRad(view.height) + s.mouse.y * 0.03
    q.idleTarget.lerpVectors(IDLE_TARGET, IDLE_TARGET_NARROW, narrow)
    q.idleTarget.y += narrow * IDLE_DROP * idleDistance * Math.tan(((FOV / 2) * Math.PI) / 180)
    q.idlePosition
      .set(Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise))
      .multiplyScalar(idleDistance)
      .add(q.idleTarget)

    // Through the folds: gliding along above them, looking between the ball and the
    // calm line. Narrow screens stay closer to the ball.
    path.calm(cameraDistance, q.calm)
    q.chasePosition.copy(q.calm).add(FOLD_VIEW)
    q.calm.y -= RIDE_DEPTH
    q.target.copy(ball).lerp(q.calm, lerp(0.7, 0.2, narrow))

    // After the folds: down on the wide face, which becomes the ground.
    const road = roadBlend(cameraDistance)
    if (road > 0) {
      const behind = path.sample(distance - ROAD_DISTANCE, q.behind)
      q.roadPosition
        .copy(behind.position)
        .addScaledVector(behind.up, -RIDE_DEPTH)
        .addScaledVector(behind.normal, ROAD_HEIGHT)
      q.roadTarget.copy(ball).addScaledVector(q.frame.normal, 0.5).addScaledVector(q.frame.tangent, 1.5)
      q.chasePosition.lerp(q.roadPosition, road)
      q.target.lerp(q.roadTarget, road)
      q.lean.lerpVectors(q.up, behind.normal, road).normalize()
    } else {
      q.lean.copy(q.up)
    }

    camera.position.lerpVectors(q.idlePosition, q.chasePosition, chase)
    // At this speed the crests would jerk the view, so the turning is eased a little.
    // The eye finds the ball before the camera gets there, so the swing never looks away.
    q.target.lerpVectors(q.idleTarget, q.target, smoothstep(chase, 0, 0.5))
    q.turn.setFromRotationMatrix(q.matrix.lookAt(camera.position, q.target, q.lean))
    camera.quaternion.slerp(q.turn, ride.flight > 0 ? 1 : 1 - Math.exp(-delta * 14))

    // Beams run at the camera along the ribbon, and away from it on the rewind.
    const pace = ride.flight > 0 ? 1 : THREE.MathUtils.clamp((s.speed * line.length) / ride.fullSpeed, -2, 1)
    uniforms.uBeamPower.value = reducedMotion ? 0 : chase * Math.min(Math.abs(pace), 1) * ride.beams
    beams.update(distance, distance - s.distance, pace, delta, time)
    s.distance = distance

    // Widen the lens with speed.
    if (camera instanceof THREE.PerspectiveCamera) {
      const rush = reducedMotion ? 0 : Math.min(Math.abs(s.speed * line.length) / ride.fullSpeed, 1.6)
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

/** The scene behind the hero. */
export default function HeroCanvas({ onRide, onElapsed }: RideEvents) {
  const box = useRef<HTMLDivElement>(null)
  // Nothing is drawn while the hero is scrolled out of view.
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    // The margin matters: a hero that only touches the edge of the screen counts as visible.
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: '-4px',
    })
    if (box.current) observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="hero-canvas" aria-hidden="true" ref={box}>
      <div data-no-hold>
        <Leva
          hidden={!import.meta.env.DEV || query.get('panel') !== '1'}
          titleBar={{ title: 'Tune the look' }}
        />
      </div>
      <Canvas
        flat
        frameloop={visible ? 'always' : 'never'}
        dpr={[1, 1.75]}
        camera={{ fov: FOV, near: 0.05, far: 90, position: [0, 0, FOG_DISTANCE] }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
      >
        <Scene onRide={onRide} onElapsed={onElapsed} />
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur intensity={0.8} luminanceThreshold={0.4} luminanceSmoothing={0.3} />
        </EffectComposer>
      </Canvas>
    </div>
  )
}
