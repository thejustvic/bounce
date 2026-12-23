import {useGLTF} from '@react-three/drei'
import {useFrame} from '@react-three/fiber'
import {useEffect, useLayoutEffect, useRef} from 'react'
import {Group, Mesh, MeshStandardMaterial} from 'three'
import {GLTF} from 'three-stdlib'
import {ModelCharacteristics} from '../ui/use-character-logic'

type GLTFResult = GLTF & {
  nodes: {
    Object_2: Mesh
    Object_3: Mesh
    Object_4: Mesh
    Object_5: Mesh
    Object_6: Mesh
    Object_7: Mesh
  }
  materials: {
    Sleigh_NoLight1: MeshStandardMaterial
    Sleigh_NoLight2: MeshStandardMaterial
    Sleigh_NoLight3: MeshStandardMaterial
    Sleigh_Sleigh: MeshStandardMaterial
    Sleigh_Tech1: MeshStandardMaterial
    Sleigh_Tech2: MeshStandardMaterial
  }
}

interface SleighModelProps {
  characteristics: ModelCharacteristics
  isRemote: boolean
}

export const SteampunkSleighXmasModel = ({
  characteristics,
  isRemote
}: SleighModelProps) => {
  const {nodes, materials} = useGLTF(
    '/models/steampunk-sleigh-xmas.glb'
  ) as unknown as GLTFResult

  const bodyGroup = useRef<Group>(null)
  const smoothPitch = useRef(0)
  const smoothRoll = useRef(0)

  useLayoutEffect(() => {
    if (!isRemote && characteristics.modelGroupRef) {
      characteristics.modelGroupRef.current = bodyGroup.current
      return () => {
        if (characteristics.modelGroupRef) {
          characteristics.modelGroupRef.current = null
        }
      }
    }
  }, [isRemote, characteristics.modelGroupRef])

  useEffect(() => {
    if (bodyGroup.current) {
      bodyGroup.current.rotation.reorder('YXZ')
    }
  }, [])

  useFrame((state, delta) => {
    if (!isRemote && characteristics.is3DSceneLocked) {
      return
    }

    const telemetry = characteristics.carTelemetryRef?.current
    if (!telemetry || !bodyGroup.current) {
      return
    }

    const {
      currentSpeed,
      currentSteer,
      acceleration,
      verticalSpeed = 0
    } = telemetry
    const time = state.clock.getElapsedTime()

    // 1. constant levitation (hovering) effect
    // when the sled is stationary, the swaying is more pronounced; at speed, it stabilizes
    const speedDamping = Math.max(0.2, 1 - Math.abs(currentSpeed) / 15)
    const hoverY = Math.sin(time * 2.5) * 0.08 * speedDamping
    const idleRoll = Math.cos(time * 1.8) * 0.03 * speedDamping

    // 2. pitch (if the nose drops instead of rising during acceleration, change the minus to a plus)
    const effectiveAccel =
      acceleration < 0 && acceleration > -4.5 ? 0 : acceleration
    const accelPitch = -effectiveAccel * 0.04
    const climbPitch = -verticalSpeed * 0.03
    const targetPitch = Math.max(-0.25, Math.min(0.25, accelPitch + climbPitch))

    // 3. heel (if the sled tips to the right when turning left, remove the minus sign before `currentSteer`)
    const speedFactor = Math.min(Math.abs(currentSpeed) / 4, 1)
    const targetRoll = -currentSteer * 0.45 * speedFactor + idleRoll

    // smooth motion interpolation
    const smoothness = 1 - Math.exp(-6 * delta)
    smoothPitch.current += (targetPitch - smoothPitch.current) * smoothness
    smoothRoll.current += (targetRoll - smoothRoll.current) * smoothness

    bodyGroup.current.position.y = hoverY
    bodyGroup.current.rotation.x = smoothPitch.current
    bodyGroup.current.rotation.z = smoothRoll.current
  })

  return (
    <group dispose={null}>
      {/* internal group for animating tilts and levitation */}
      <group ref={bodyGroup}>
        <group rotation={[0, Math.PI / 2, 0]}>
          <mesh
            castShadow
            receiveShadow
            geometry={nodes.Object_2.geometry}
            material={materials.Sleigh_NoLight1}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={0.435}
          />
          <mesh
            castShadow
            receiveShadow
            geometry={nodes.Object_3.geometry}
            material={materials.Sleigh_NoLight2}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={0.435}
          />
          <mesh
            castShadow
            receiveShadow
            geometry={nodes.Object_4.geometry}
            material={materials.Sleigh_NoLight3}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={0.435}
          />
          <mesh
            castShadow
            receiveShadow
            geometry={nodes.Object_5.geometry}
            material={materials.Sleigh_Sleigh}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={0.435}
          />
          <mesh
            castShadow
            receiveShadow
            geometry={nodes.Object_6.geometry}
            material={materials.Sleigh_Tech1}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={0.435}
          />
          <mesh
            castShadow
            receiveShadow
            geometry={nodes.Object_7.geometry}
            material={materials.Sleigh_Tech2}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={0.435}
          />
        </group>
      </group>
    </group>
  )
}
