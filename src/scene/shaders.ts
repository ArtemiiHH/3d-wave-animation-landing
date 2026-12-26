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

/** Slow swell shared by ribbon, dust and ball so they move together. Mirrored by driftPoint(). */
const drift = /* glsl */ `
  uniform float uTime;
  vec3 drift(vec3 p) {
    return p + sin(p.zxy * 0.38 + uTime * vec3(0.31, 0.37, 0.27)) * 0.13;
  }
`

export const ribbonVertex = /* glsl */ `
  attribute vec3 aSurface;
  attribute vec3 aTop;
  varying vec3 vTop;
  varying vec3 vSurface;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying vec3 vRest;
  ${drift}
  void main() {
    vSurface = aSurface;
    vTop = aTop;
    vRest = position;
    vNormalW = normal;
    vWorld = drift(position);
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
  uniform float uRide;
  uniform float uFogShift;
  uniform vec4 uBalls[BALL_COUNT]; // xyz: position, w: radius, 0 when unused
  varying vec3 vSurface;
  varying vec3 vTop; // direction the top face points here
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying vec3 vRest;
  ${grain}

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
    float wall = smoothstep(0.5, 0.95, vSurface.z);
    // In the opening view only the arch exists; the rest of the track is for the ride.
    if (along > mix(60.0, 400.0, uRide)) discard;

    vec3 L = normalize(vec3(-0.25, 0.75, 0.6));
    float key = pow(dot(N, L) * 0.5 + 0.5, uContrast);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    float idle = 0.03 + key * 0.6 + rim * 0.04;
    // While riding, some light travels with the camera so no stretch goes black.
    float ride = 0.12 + key * 0.42 + max(dot(N, V), 0.0) * 0.25 + rim * 0.12;
    float light = mix(idle, ride, uRide);

    // Each face climbs out of its neighbour's shadow on the left.
    light *= mix(0.1, 1.0, smoothstep(-0.05, 0.75, across));
    light += 0.03 * sin(along * 0.3);
    // The right wall is the bright edge; it dims as it goes over the back.
    light = mix(light, 0.14 + 0.55 * smoothstep(-0.9, 0.6, vTop.y + vTop.z), wall);
    // Past the crest the bands sink into darkness.
    light *= mix(1.0 - smoothstep(-0.2, -1.0, vTop.z), 1.0, uRide);

    // Balls darken the band where they touch and focus light beside them.
    for (int i = 0; i < BALL_COUNT; i++) {
      float r = uBalls[i].w;
      if (r <= 0.0) continue;
      float gap = length(vWorld - uBalls[i].xyz) / r - 1.0;
      if (gap > 4.0) continue;
      light *= mix(0.35, 1.0, smoothstep(0.0, 0.9, gap));
      vec3 focus = vWorld - (uBalls[i].xyz - L * r * 1.3);
      light += 0.7 * exp(-dot(focus, focus) / (r * r * 0.4));
    }

    float g = surfaceGrain(vRest) - 0.5;
    // Strongest in the mid-tones, where it breaks the gradient into stipple.
    light += g * uGrain * (0.25 + 0.75 * smoothstep(0.02, 0.4, light)) * (1.0 - 0.5 * wall);

    vec3 color = ramp(clamp(light, 0.0, 1.2));
    float fogStart = mix(17.0 + uFogShift, 9.0, uRide);
    float fogEnd = mix(38.0 + uFogShift, 34.0, uRide);
    color = mix(color, uShadow, smoothstep(fogStart, fogEnd, dist));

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
  uniform vec3 uShadow;
  uniform vec3 uDeep;
  uniform float uTime;
  uniform float uGrain;
  uniform float uRide;
  uniform float uAspect;
  varying vec2 vUv;
  ${grain}
  void main() {
    vec2 p = (vUv - vec2(0.64, 0.6)) * vec2(uAspect, 1.0);
    float glow = exp(-dot(p, p) * 2.4) * 0.6;
    vec2 q = (vUv - vec2(0.05, 0.0)) * vec2(uAspect, 1.0);
    glow += exp(-dot(q, q) * 3.5) * 0.2;
    glow *= 1.0 - 0.55 * uRide;

    vec2 cell = floor(gl_FragCoord.xy / (uGrainSize * uPixelRatio));
    float g = hash21(cell + floor(uTime * 12.0) * 17.0);
    // Multiplying keeps black areas quiet and makes the glow itself granular.
    glow *= mix(1.0, g * 2.0, clamp(uGrain, 0.0, 1.0));
    gl_FragColor = vec4(mix(uShadow, uDeep, glow), 1.0);
    #include <colorspace_fragment>
  }
`
