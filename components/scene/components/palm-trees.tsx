import {useGLTF} from '@react-three/drei'
import {useFrame} from '@react-three/fiber'
import {RigidBody} from '@react-three/rapier'
import {
  getTerrainHeight,
  getTrackInfo,
  TERRAIN_CONFIG
} from '@scene/core/terrain-utils'
import {useEffect, useMemo, useRef} from 'react'
import {Mesh, MeshPhysicalMaterial, MeshStandardMaterial} from 'three'
import {GLTF} from 'three-stdlib'

type GLTFResult = GLTF & {
  nodes: {
    palm_leaves_palm_leaves_0: Mesh
    palm_trunk_palm_trunk_0: Mesh
  }
  materials: {
    palm_leaves: MeshPhysicalMaterial
    palm_trunk: MeshStandardMaterial
  }
}

interface PalmData {
  position: [number, number, number]
  rotationY: number
  scale: number
  phase: number
}

export const PalmTrees = ({count = 10}: {count?: number}) => {
  const {nodes, materials} = useGLTF(
    '/models/tropical-palm-tree.glb'
  ) as unknown as GLTFResult
  const leavesRefs = useRef<(Mesh | null)[]>([])
  const windTime = useRef({value: 0})

  // 1. Generating valid positions on the island, off the track
  const palms = useMemo<PalmData[]>(() => {
    const result: PalmData[] = []
    let attempts = 0
    // Pseudo randomness or a fixed seed, so the palms don't jump around during re-rendering.
    let seed = 42
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }

    while (result.length < count && attempts < 500) {
      attempts++
      // Placed within a radius of 10 to 88 meters (land area up to the coastline START_Y = 100)
      const angle = rand() * Math.PI * 2
      const radius = 10 + rand() * 88
      const worldX = Math.cos(angle) * radius
      const worldZ = Math.sin(angle) * radius

      // Checking the distance to the track (due to rotation by -PI/2, world Z = -localY)
      const localY = -worldZ
      const {dist} = getTrackInfo(worldX, localY)

      // Distance from the route centerline: at least 11 meters (half-width of 6 m + a 2 m margin)
      if (dist < TERRAIN_CONFIG.TRACK_WIDTH * 0.5 + 2) {
        continue
      }

      // check to ensure the palms aren't too close to each other.
      const tooClose = result.some(p => {
        const dx = p.position[0] - worldX
        const dz = p.position[2] - worldZ
        return dx * dx + dz * dz < 64 // at least 8 meters between the palm trees
      })
      if (tooClose) {
        continue
      }

      // determine the ground elevation and sink the trunk slightly deeper (-0.15 m) so that the roots do not hang in the air.
      const height = getTerrainHeight(worldX, localY) - 0.15

      result.push({
        position: [worldX, height, worldZ],
        rotationY: rand() * Math.PI * 2,
        // The model is in large units (~2000 units in height); we scale it to ~7–10 meters.
        scale: 0.009 + rand() * 0.0018,
        phase: rand() * Math.PI * 2
      })
    }

    return result
  }, [count])

  // 2. add a shader-based sway to the leaf tips, simulating the effect of wind.
  useEffect(() => {
    const mat = materials.palm_leaves
    mat.onBeforeCompile = shader => {
      shader.uniforms.uTime = windTime.current

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
         uniform float uTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `
            #include <begin_vertex>
            // Determine the distance from the center of the crown along all axes (in case the mesh is rotated).
            float distFromCenter = length(position);
            float bendFactor = smoothstep(80.0, 650.0, distFromCenter);

            // Quick gusts + slight trembling of individual leaves
            float gust = sin(uTime * 3.8 + position.x * 0.015) * 0.65
                    + sin(uTime * 6.5 + position.z * 0.025) * 0.35;
            float flutter = sin(uTime * 12.0 + (position.x + position.y + position.z) * 0.05) * 0.25;

            float totalWind = (gust + flutter) * 12.0 * bendFactor;

            // Shift along the Y and Z axes (depending on the geometry orientation in the GLB)
            transformed.y += totalWind;
            transformed.z += totalWind * 0.5;
          `
        )
    }
    mat.needsUpdate = true
  }, [materials.palm_leaves])

  // 3. update the wind timing and add a subtle, individual sway to each treetop.
  useFrame((state, delta) => {
    windTime.current.value += delta
    const t = state.clock.getElapsedTime()

    for (let i = 0; i < palms.length; i++) {
      const leafMesh = leavesRefs.current[i]
      if (leafMesh) {
        const phase = palms[i].phase
        leafMesh.rotation.z = Math.sin(t * 1.3 + phase) * 0.025
        leafMesh.rotation.x = Math.cos(t * 1.1 + phase) * 0.02
      }
    }
  })

  return (
    <group>
      {palms.map((palm, idx) => (
        <RigidBody type="fixed" colliders="hull" key={idx}>
          <group
            position={palm.position}
            rotation={[0, palm.rotationY, 0]}
            scale={palm.scale}
          >
            <mesh
              ref={el => (leavesRefs.current[idx] = el)}
              geometry={nodes.palm_leaves_palm_leaves_0.geometry}
              material={materials.palm_leaves}
              position={[317.129, 1885.193, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={nodes.palm_trunk_palm_trunk_0.geometry}
              material={materials.palm_trunk}
              castShadow
              receiveShadow
            />
          </group>
        </RigidBody>
      ))}
    </group>
  )
}
