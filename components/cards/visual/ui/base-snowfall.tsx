import {useFrame} from '@react-three/fiber'
import {RapierRigidBody} from '@react-three/rapier'
import {RefObject, useEffect, useMemo, useRef} from 'react'
import {Euler, InstancedMesh, Object3D, Quaternion} from 'three'

const NUM_SNOWFLAKES = 1000
const BOX_SIZE = 24 // width and depth of the snow zone around the player
const BOX_HEIGHT = 18 // snow zone height (from -6 to +12 relative to the player)
const HALF_SIZE = BOX_SIZE / 2
const MIN_Y_OFFSET = -6 // how far below the player the snow disappears

export interface SnowflakeMeta {
  speed: number
  driftX: number
  driftZ: number
  spin: Quaternion
}

export const useSnowflakes = () => {
  return useMemo(() => {
    const pos = new Float32Array(NUM_SNOWFLAKES * 3)
    const meta: SnowflakeMeta[] = []

    for (let i = 0; i < NUM_SNOWFLAKES; i++) {
      pos[i * 3] = (Math.random() - 0.5) * BOX_SIZE
      pos[i * 3 + 1] = Math.random() * BOX_HEIGHT + MIN_Y_OFFSET
      pos[i * 3 + 2] = (Math.random() - 0.5) * BOX_SIZE

      const spin = new Quaternion().setFromEuler(
        new Euler(
          Math.random() * 0.02,
          Math.random() * 0.02,
          Math.random() * 0.02
        )
      )

      meta.push({
        speed: 2 + Math.random() * 4,
        driftX: (Math.random() - 0.5) * 0.5,
        driftZ: (Math.random() - 0.5) * 0.5,
        spin
      })
    }

    return {positions: pos, snowflakeMeta: meta}
  }, [])
}

interface SnowfallProps {
  playerRef: RefObject<RapierRigidBody | null>
}

// helper function for cyclically wrapping coordinates within a range
const wrap = (value: number, min: number, range: number) => {
  return ((((value - min) % range) + range) % range) + min
}

export const Snowfall = ({playerRef}: SnowfallProps) => {
  const meshRef = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const {positions, snowflakeMeta} = useSnowflakes()

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) {
      return
    }
    for (let i = 0; i < NUM_SNOWFLAKES; i++) {
      dummy.position.set(
        positions[i * 3],
        positions[i * 3 + 1],
        positions[i * 3 + 2]
      )
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [dummy, positions])

  useFrame((_state, delta) => {
    const mesh = meshRef.current
    const player = playerRef.current
    if (!mesh || !player) {
      return
    }

    // get the player's current position (as in DynamicSun)
    const pPos = player.translation()

    for (let i = 0; i < NUM_SNOWFLAKES; i++) {
      const meta = snowflakeMeta[i]

      // 1. updating the snowflake's world coordinates (wind and falling)
      positions[i * 3] += meta.driftX * delta
      positions[i * 3 + 1] -= meta.speed * delta
      positions[i * 3 + 2] += meta.driftZ * delta

      // 2. wrap the snowflake around the player's current position along the X, Y, and Z axes.
      const x = wrap(positions[i * 3], pPos.x - HALF_SIZE, BOX_SIZE)
      const y = wrap(positions[i * 3 + 1], pPos.y + MIN_Y_OFFSET, BOX_HEIGHT)
      const z = wrap(positions[i * 3 + 2], pPos.z - HALF_SIZE, BOX_SIZE)

      dummy.position.set(x, y, z)
      dummy.quaternion.multiply(meta.spin)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    // the snow is in world coordinates
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, NUM_SNOWFLAKES]}
      frustumCulled={false} // important: to prevent Three.js from hiding the snow when the player moves away from [0,0,0]
    >
      <sphereGeometry args={[0.05, 6, 6]} />
      <meshBasicMaterial color="white" transparent opacity={0.7} />
    </instancedMesh>
  )
}
