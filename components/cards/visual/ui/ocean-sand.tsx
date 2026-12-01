import {useFrame, useLoader} from '@react-three/fiber'
import {
  CuboidCollider,
  HeightfieldCollider,
  RigidBody
} from '@react-three/rapier'
import {useMemo, useRef} from 'react'
import {
  CatmullRomCurve3,
  Color,
  DataTexture,
  DoubleSide,
  IUniform,
  LinearFilter,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  Texture,
  TextureLoader,
  Vector2,
  Vector3
} from 'three'
import CustomShaderMaterial from 'three-custom-shader-material'
import {EXRLoader} from 'three-stdlib'
import {oceanSandFragmentShader} from './shaders/ocean-sand-fragment-shader'
import {oceanSandVertexShader} from './shaders/ocean-sand-vertex-shader'

interface OceanSandUniforms {
  uTime: IUniform<number>
  uCausticsTex: IUniform<Texture | null>
  uWaterColor: IUniform<Color>
  uDeepColor: IUniform<Color>
  [key: string]: IUniform
}

export const OceanSand = () => {
  const materialRef = useRef(null)
  const [sandDiff, sandRough, sandDisp] = useLoader(TextureLoader, [
    '/textures/sand_diff.jpg',
    '/textures/sand_rough.jpg',
    '/textures/sand_disp.png'
  ])
  const sandNormal = useLoader(EXRLoader, '/textures/sand_nor.exr')
  const causticsTexture = useLoader(TextureLoader, '/textures/caustic.jpg')

  const textures = [sandDiff, sandRough, sandDisp, sandNormal, causticsTexture]

  useMemo(() => {
    textures.forEach(t => {
      t.wrapS = t.wrapT = RepeatWrapping
      t.repeat.set(100, 100)
    })
  }, [textures])

  const {geometry, heights, trackMaskTex} = useMemo(createSlopedBottom, [])

  const uniforms = useMemo<OceanSandUniforms>(
    () => ({
      uTime: {value: 0},
      uCausticsTex: {value: causticsTexture},
      uWaterColor: {value: new Color('#004466')},
      uDeepColor: {value: new Color('#001122')},
      uTrackMask: {value: trackMaskTex} // <-- додаємо маску в uniforms
    }),
    [causticsTexture, trackMaskTex]
  )
  const size = TERRAIN_CONFIG.TOTAL_RADIUS * 2

  useFrame(state => {
    uniforms.uTime.value = state.clock.getElapsedTime()
  })

  return (
    <RigidBody type="fixed" colliders={false}>
      {/* Visual Mesh */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <primitive object={geometry} attach="geometry" />
        <CustomShaderMaterial
          ref={materialRef}
          baseMaterial={MeshStandardMaterial}
          side={DoubleSide}
          uniforms={uniforms}
          vertexShader={oceanSandVertexShader}
          fragmentShader={oceanSandFragmentShader}
          // MeshStandardMaterial props
          map={sandDiff}
          roughnessMap={sandRough}
          normalMap={sandNormal}
          normalScale={new Vector2(1, 1)} // microrelief strength control
          displacementMap={sandDisp}
          displacementScale={0} // height of sand mounds (e.g. 10cm)
        />
      </mesh>

      {/* Optimized Physical Landscape Collider */}
      <HeightfieldCollider
        args={[
          TERRAIN_CONFIG.SEGMENTS, // number of segments along Z (rows)
          TERRAIN_CONFIG.SEGMENTS, // number of segments along X (cols)
          heights as unknown as number[], // elevation array
          {x: size, y: 1, z: size} // scale: width X, height multiplier Y (1), length Z
        ]}
      />

      {/* invisible support at depth MAX_DEPTH for the entire ocean (1000x1000 m) */}
      <CuboidCollider
        args={[500, 0.5, 500]}
        position={[0, TERRAIN_CONFIG.MAX_DEPTH - 0.5, 0]}
      />
    </RigidBody>
  )
}

const TERRAIN_CONFIG = {
  SEGMENTS: 512,
  TOTAL_RADIUS: 300,
  MAX_DEPTH: -10,
  SURFACE_Z: 0,
  START_Y: 100,
  END_Y: 200,
  TRACK_WIDTH: 12 // track width (12 meters)
}

const createSlopedBottom = () => {
  const {
    SEGMENTS,
    TOTAL_RADIUS,
    MAX_DEPTH,
    SURFACE_Z,
    START_Y,
    END_Y,
    TRACK_WIDTH
  } = TERRAIN_CONFIG

  // closed zigzag-shaped track
  const trackCurve = new CatmullRomCurve3(
    [
      new Vector3(0, 68, 0),
      new Vector3(45, 58, 0),
      new Vector3(72, 22, 0),
      new Vector3(42, 5, 0),
      new Vector3(68, -28, 0),
      new Vector3(45, -62, 0),
      new Vector3(0, -42, 0),
      new Vector3(-42, -65, 0),
      new Vector3(-72, -30, 0),
      new Vector3(-45, 0, 0),
      new Vector3(-70, 35, 0),
      new Vector3(-42, 62, 0)
    ],
    true
  )

  const TRACK_SAMPLES = 400
  const trackPoints = trackCurve.getSpacedPoints(TRACK_SAMPLES)

  // auxiliary function for finding the nearest point of the route and its normal
  const getTrackInfo = (x: number, y: number) => {
    let minDistSq = Infinity
    let closestIdx = 0

    for (let s = 0; s < TRACK_SAMPLES; s++) {
      const pt = trackPoints[s]
      const dx = x - pt.x
      const dy = y - pt.y
      const dSq = dx * dx + dy * dy
      if (dSq < minDistSq) {
        minDistSq = dSq
        closestIdx = s
      }
    }

    const dist = Math.sqrt(minDistSq)
    const t = closestIdx / TRACK_SAMPLES

    // determine on which side of the track centerline the point is located (for paired wheel tracks)
    const pt = trackPoints[closestIdx]
    const nextPt = trackPoints[(closestIdx + 1) % TRACK_SAMPLES]
    const tangentX = nextPt.x - pt.x
    const tangentY = nextPt.y - pt.y
    const cross = tangentX * (y - pt.y) - tangentY * (x - pt.x)
    const signedDist = cross >= 0 ? dist : -dist

    return {dist, signedDist, t}
  }

  // generating 3D geometry and a height array for physics
  const size = TOTAL_RADIUS * 2
  const geo = new PlaneGeometry(size, size, SEGMENTS, SEGMENTS)
  const attr = geo.getAttribute('position')
  const pos = attr.array as Float32Array
  const cols = SEGMENTS + 1
  const rows = SEGMENTS + 1
  const heights = new Float32Array(cols * rows)
  const halfWidth = TRACK_WIDTH * 0.5

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const vertexIndex = (row * cols + col) * 3
      const x = pos[vertexIndex]
      const y = pos[vertexIndex + 1]
      const distance = Math.sqrt(x * x + y * y)

      let z = MAX_DEPTH
      if (distance <= START_Y) {
        const {dist, t} = getTrackInfo(x, y)

        const trackMask = Math.max(
          0,
          Math.min(1, (dist - halfWidth * 0.75) / (halfWidth * 0.55))
        )
        const smoothTrackMask = trackMask * trackMask * (3 - 2 * trackMask)

        // 5 jumps along the circuit
        const trackJumps = Math.max(0, Math.sin(t * Math.PI * 2 * 5)) * 1.5

        // slightly depressed track (-0.18 m) and gentle dunes all around
        const trackBed = -0.18 * (1 - smoothTrackMask)

        // a separate mask specifically for the gradual increase in dune height beyond the track
        const duneFade = Math.max(
          0,
          Math.min(1, (dist - halfWidth * 0.9) / (halfWidth * 2.2))
        )
        const smoothDuneFade = duneFade * duneFade * (3 - 2 * duneFade)

        const offTrackDunes =
          (Math.sin(x * 0.12) * Math.cos(y * 0.12) * 1.3 +
            Math.sin((x + y) * 0.07) * 1.1) *
          (1 - Math.pow(distance / START_Y, 4))

        z =
          SURFACE_Z +
          trackBed +
          trackJumps * (1 - smoothTrackMask) +
          offTrackDunes * smoothDuneFade
      } else if (distance <= END_Y) {
        const t = (distance - START_Y) / (END_Y - START_Y)
        const smoothT = t * t * (3 - 2 * t)
        z = SURFACE_Z + smoothT * (MAX_DEPTH - SURFACE_Z)
      }

      pos[vertexIndex + 2] = z
      heights[col * rows + row] = z
    }
  }

  attr.needsUpdate = true

  // --- TRIMMING CORNERS TO A ROUND SHAPE ---
  const indexAttr = geo.getIndex()
  if (indexAttr) {
    const oldIndices = indexAttr.array
    const newIndices: number[] = []
    const maxRadiusSq = Math.pow(TERRAIN_CONFIG.TOTAL_RADIUS - 2, 2)

    for (let i = 0; i < oldIndices.length; i += 3) {
      const a = oldIndices[i]
      const b = oldIndices[i + 1]
      const c = oldIndices[i + 2]

      const distASq = pos[a * 3] ** 2 + pos[a * 3 + 1] ** 2
      const distBSq = pos[b * 3] ** 2 + pos[b * 3 + 1] ** 2
      const distCSq = pos[c * 3] ** 2 + pos[c * 3 + 1] ** 2

      if (
        distASq <= maxRadiusSq &&
        distBSq <= maxRadiusSq &&
        distCSq <= maxRadiusSq
      ) {
        newIndices.push(a, b, c)
      }
    }

    geo.setIndex(newIndices)
  }
  // --- END OF TRIMMING CORNERS TO A ROUND SHAPE ---

  geo.computeVertexNormals()
  geo.computeBoundingSphere()

  // generate a high-precision track mask texture (1024x1024 for the island zone -100..+100)
  const MASK_SIZE = 1024
  const maskData = new Uint8Array(MASK_SIZE * MASK_SIZE * 4)

  for (let py = 0; py < MASK_SIZE; py++) {
    for (let px = 0; px < MASK_SIZE; px++) {
      // convert the pixel to world coordinates [-START_Y, +START_Y]
      const wx = ((px / (MASK_SIZE - 1)) * 2 - 1) * START_Y
      const wy = ((py / (MASK_SIZE - 1)) * 2 - 1) * START_Y

      const {dist, signedDist} = getTrackInfo(wx, wy)

      // R: mask of the beaten path (1 inside, 0 outside)
      const roadFactor =
        1 -
        Math.max(0, Math.min(1, (dist - halfWidth * 0.72) / (halfWidth * 0.35)))
      const smoothRoad = roadFactor * roadFactor * (3 - 2 * roadFactor)

      // G: mask of sand berms along the edges of the track
      const edgeDist = Math.abs(dist - halfWidth * 0.95)
      const edgeFactor = Math.max(0, 1 - edgeDist / (halfWidth * 0.25))

      // B: tire marks (several longitudinal tracks within the course)
      const tireRuts =
        smoothRoad *
        (0.5 +
          0.5 *
            Math.cos((signedDist / halfWidth) * Math.PI * 3.5) *
            Math.cos((signedDist / halfWidth) * Math.PI * 1.5))

      const pIdx = (py * MASK_SIZE + px) * 4
      maskData[pIdx] = Math.round(smoothRoad * 255)
      maskData[pIdx + 1] = Math.round(edgeFactor * 255)
      maskData[pIdx + 2] = Math.round(tireRuts * 255)
      maskData[pIdx + 3] = 255
    }
  }

  const trackMaskTex = new DataTexture(
    maskData,
    MASK_SIZE,
    MASK_SIZE,
    RGBAFormat
  )
  trackMaskTex.minFilter = LinearFilter
  trackMaskTex.magFilter = LinearFilter
  trackMaskTex.needsUpdate = true

  return {geometry: geo, heights, trackMaskTex}
}
