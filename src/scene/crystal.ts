import * as THREE from 'three'
import { grain } from './shaders'

/** Soft boxes on black: gives the ball crisp highlights without an HDR download. */
export function createStudio(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#04140f')
  const geometry = new THREE.PlaneGeometry(1, 1)
  const box = (color: string, power: number, at: [number, number, number], w: number, h: number) => {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(power),
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.scale.set(w, h, 1)
    mesh.lookAt(0, 0, 0)
    scene.add(mesh)
    return material
  }
  const materials = [
    box('#ffffff', 14, [3, 6, 4], 3.5, 2),
    box('#c9ffe8', 6, [-6, 2, 3], 1, 6),
    box('#8ff5cb', 4, [6, -1, -3], 1.2, 7),
    box('#3ddc97', 2.5, [0, -6, 1], 7, 2),
    box('#eafff6', 5, [-2, 3, -7], 5, 1),
  ]
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromScene(scene, 0.03)
  generator.dispose()
  geometry.dispose()
  materials.forEach((m) => m.dispose())
  return target
}

/** Clear glass with grain in its shell and glitter specks that roll with it. */
export function createCrystal(uniforms: Record<string, THREE.IUniform>) {
  const material = new THREE.MeshPhysicalMaterial({
    color: '#e6fff5',
    transmission: 1,
    ior: 1.45,
    thickness: 0.8,
    roughness: 0,
    dispersion: 2.5,
    specularIntensity: 1,
    clearcoat: 1,
    clearcoatRoughness: 0,
    envMapIntensity: 1.7,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBallGrain = uniforms.uBallGrain
    shader.uniforms.uShine = uniforms.uShine
    shader.uniforms.uGrainSize = uniforms.uGrainSize
    shader.uniforms.uPixelRatio = uniforms.uPixelRatio
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest;\nuniform float uBallGrain;\nuniform float uShine;\n${grain}`)
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        float facing = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
        float shell = pow(1.0 - facing, 3.5);
        float g = surfaceGrain(vRest);
        outgoingLight += vec3(0.50, 0.95, 0.76) * shell * 0.55;
        outgoingLight = outgoingLight * 1.5 + vec3(0.10, 0.30, 0.21) * pow(facing, 2.0) * 0.22;
        // Glow from within, strongest at the rim: bright enough for the bloom to pick up.
        outgoingLight += vec3(0.42, 1.0, 0.74) * (shell * 1.5 + 0.09 * facing) * uShine;
        outgoingLight *= 1.0 + (g - 0.5) * uBallGrain * 1.6;
        outgoingLight += vec3(0.75, 1.0, 0.9) * smoothstep(0.965, 1.0, g) * uBallGrain * 0.8;
        #include <opaque_fragment>`,
      )
  }
  return material
}
