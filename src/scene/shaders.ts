import { rippleShader } from './ripples'

const hash = /* glsl */ `
  float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
`

/** Needs a varying in object space; declares its own size uniforms. */
export const grain = /* glsl */ `
  uniform float uGrainSize;
  uniform float uPixelRatio;
  ${hash}
  // Grain stuck to the surface, but kept at a constant size on screen: pick the
  // cell size from the pixel footprint and cross-fade between two octaves.
  float surfaceGrain(vec3 p) {
    float footprint = max(length(fwidth(p)), 1e-5) * uGrainSize * uPixelRatio;
    float level = log2(footprint);
    float base = floor(level);
    float a = hash31(floor(p / exp2(base)) + 71.0);
    float b = hash31(floor(p / exp2(base + 1.0)) + 71.0);
    return mix(a, b, level - base);
  }
`

/** Slow swell shared by ribbon, dust and ball so they move together. Mirrored by driftPoint() in drift.ts. */
const drift = /* glsl */ `
  uniform float uTime;
  vec3 drift(vec3 p) {
    return p + sin(p.zxy * 0.38 + uTime * vec3(0.31, 0.37, 0.27)) * 0.13;
  }
`

/** The background: black, with dark green only in the bottom right corner. The ribbon
 * fades into the same colours. */
const backdropGlow = /* glsl */ `
  uniform float uRide;
  float backdropGlow(vec2 uv) {
    // 0 in the top left corner, 1 in the bottom right.
    float corner = (uv.x + 1.0 - uv.y) * 0.5;
    return smoothstep(0.76, 1.03, corner) * (1.0 - 0.45 * uRide);
  }
  vec3 backdropColor(float glow) {
    return mix(vec3(0.0), mix(uDeep, uBody, 0.45), glow);
  }
`

export const ribbonVertex = /* glsl */ `
  attribute vec3 aSurface;
  attribute vec3 aFace;
  varying vec3 vSurface;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying vec3 vRest;
  ${drift}
  ${rippleShader}
  void main() {
    vSurface = aSurface;
    vRest = position;
    // Rings under the pointer push the whole sheet in and out, and tilt its light.
    vec3 wave = ripple(vec2(aSurface.x, aSurface.y * SHEET_WIDTH));
    vec3 up = normalize(vec3(0.08, 1.0, 0.0));
    vec3 alongDir = normalize(cross(aFace, up));
    vNormalW = normalize(normal - dot(normal, aFace) * (alongDir * wave.y + up * wave.z));
    vWorld = drift(position + aFace * wave.x);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`

export const ribbonFragment = /* glsl */ `
  uniform vec3 uShadow;
  uniform vec3 uDeep;
  uniform vec3 uBody;
  uniform vec3 uBright;
  uniform vec3 uGlow;
  uniform float uGrain;
  uniform float uContrast;
  uniform vec2 uResolution;
  uniform float uFogShift;
  uniform float uShine;
  uniform float uLeave; // where the ribbon leaves the opening view
  uniform vec4 uBalls[BALL_COUNT]; // xyz: position, w: radius, 0 when unused
  varying vec3 vSurface;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying vec3 vRest;
  ${grain}
  ${backdropGlow}

  vec3 ramp(float x) {
    vec3 c = mix(uShadow, uDeep, smoothstep(0.0, 0.28, x));
    c = mix(c, uBody, smoothstep(0.22, 0.52, x));
    c = mix(c, uBright, smoothstep(0.48, 0.8, x));
    return mix(c, uGlow, smoothstep(0.8, 1.15, x));
  }

  void main() {
    vec3 toCamera = cameraPosition - vWorld;
    float dist = length(toCamera);
    vec3 V = toCamera / dist;
    vec3 N = normalize(vNormalW);
    if (dot(N, V) < 0.0) N = -N;

    float along = vSurface.x;
    float across = vSurface.y;
    // The opening view shows the folds only; the rest of the ribbon is for the ride.
    if (along > mix(uLeave + 5.0, 1000.0, uRide)) discard;

    vec3 L = normalize(vec3(-0.65, 0.35, 0.68));
    // Clamped: rounding can push a dot product past 1, and pow() of a negative is
    // undefined. One such pixel is enough for the bloom to black out the frame.
    float facing = clamp(dot(N, V), 0.0, 1.0);
    float key = pow(clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0), uContrast);
    float rim = pow(1.0 - facing, 3.0);
    float idle = 0.02 + key * 0.62 + rim * 0.3;
    // While riding, some light travels with the camera so no stretch goes black.
    float ride = 0.2 + key * 0.42 + facing * 0.34 + rim * 0.12;
    float light = mix(idle, ride, uRide);

    // The sheet glows along its top and sinks into darkness towards its foot.
    light *= mix(mix(0.16, 0.6, uRide), 1.0, smoothstep(0.1, 0.95, across));
    light += 0.05 * sin(along * 0.22) * across;
    // The narrow edges are the bright lines that draw the shape.
    float edge = smoothstep(0.35, 0.9, vSurface.z);
    light = mix(light, 0.36 + 0.56 * smoothstep(-0.8, 0.9, N.y), edge);

    // Balls darken the ribbon where they touch and focus light beside them.
    for (int i = 0; i < BALL_COUNT; i++) {
      float r = uBalls[i].w;
      if (r <= 0.0) continue;
      float gap = length(vWorld - uBalls[i].xyz) / r - 1.0;
      if (gap > 4.0) continue;
      light *= mix(0.35, 1.0, smoothstep(0.0, 0.7, gap));
      light += uShine * 0.3 * exp(-gap * 1.3) * smoothstep(0.0, 0.5, gap);
      vec3 focus = vWorld - (uBalls[i].xyz - L * r * 1.3);
      light += 0.7 * exp(-dot(focus, focus) / (r * r * 0.4));
    }

    float g = surfaceGrain(vRest) - 0.5;
    // Strongest in the mid-tones, where it breaks the gradient into stipple.
    light += g * uGrain * (0.25 + 0.75 * smoothstep(0.02, 0.4, light)) * (1.0 - 0.5 * edge);

    vec3 color = ramp(clamp(light, 0.0, 1.2));
    float fogStart = mix(24.0 + uFogShift, 14.0, uRide);
    float fogEnd = mix(60.0 + uFogShift, 58.0, uRide);
    vec3 behind = backdropColor(backdropGlow(gl_FragCoord.xy / uResolution));
    // Satin polish: soft lamps mirrored in the bends.
    vec3 R = reflect(-V, N);
    float lamps = pow(max(dot(R, normalize(vec3(-0.8, 0.15, 0.55))), 0.0), 26.0) * 0.3;
    lamps += pow(max(dot(R, normalize(vec3(0.75, 0.3, 0.6))), 0.0), 40.0) * 0.2;
    color += uGlow * lamps * mix(1.0, 0.4, uRide) * smoothstep(0.2, 0.8, across);

    color = mix(color, behind, smoothstep(fogStart, fogEnd, dist));

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`

export const dustVertex = /* glsl */ `
  attribute float aSeed;
  uniform float uPixelRatio;
  uniform float uRide;
  uniform float uDustScale;
  uniform float uFogShift;
  varying float vAlpha;
  ${drift}
  void main() {
    vec3 p = drift(position);
    p += sin(uTime * (0.15 + aSeed * 0.3) + aSeed * vec3(61.0, 97.0, 43.0)) * 0.12;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uDustScale * (9.0 + 20.0 * pow(aSeed, 6.0)) / -mv.z, 1.2, 5.0) * uPixelRatio;
    vAlpha = (0.25 + 0.75 * fract(aSeed * 17.0)) * smoothstep(0.6, 2.5, -mv.z);
    vAlpha *= mix(smoothstep(30.0 + uFogShift, 17.0 + uFogShift, -mv.z), 0.6 * smoothstep(24.0, 8.0, -mv.z), uRide);
  }
`

export const dustFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(uColor, smoothstep(0.5, 0.25, d) * vAlpha * uOpacity);
    #include <colorspace_fragment>
  }
`

export const backdropVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`

export const backdropFragment = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uBody;
  uniform float uTime;
  uniform float uGrain;
  varying vec2 vUv;
  ${grain}
  ${backdropGlow}
  void main() {
    float glow = backdropGlow(vUv);

    vec2 cell = floor(gl_FragCoord.xy / (uGrainSize * uPixelRatio));
    float g = hash21(cell + floor(uTime * 12.0) * 17.0);
    // Multiplying keeps black areas quiet and makes the glow itself granular.
    glow *= mix(1.0, g * 2.0, clamp(uGrain, 0.0, 1.0));
    gl_FragColor = vec4(backdropColor(glow), 1.0);
    #include <colorspace_fragment>
  }
`

/** Positions come ready-made from beams.ts, already bent along the ribbon. */
export const beamVertex = /* glsl */ `
  attribute vec2 aStrip;
  varying vec2 vStrip;
  varying float vDepth;
  void main() {
    vStrip = aStrip;
    vec4 mv = viewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

export const beamFragment = /* glsl */ `
  uniform vec3 uGlow;
  uniform float uBeamPower;
  varying vec2 vStrip;
  varying float vDepth;
  void main() {
    // Antialiased edges can land just outside the strip, hence the clamps.
    float x = clamp(1.0 - abs(vStrip.x), 0.0, 1.0);
    float y = clamp(vStrip.y, 0.0, 1.0);
    float core = smoothstep(0.72, 1.0, x);
    float halo = x * x * 0.3;
    // Bright leading end, long fading tail.
    float along = smoothstep(0.0, 0.06, y) * pow(max(1.0 - y, 0.0), 1.4);
    float haze = 1.0 - smoothstep(28.0, 54.0, vDepth);
    vec3 color = mix(uGlow, vec3(0.9, 1.0, 0.96) * 1.8, core);
    gl_FragColor = vec4(color, (core + halo) * along * haze * uBeamPower);
    #include <colorspace_fragment>
  }
`
