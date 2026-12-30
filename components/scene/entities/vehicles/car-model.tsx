/* eslint-disable max-lines-per-function */
import {useGLTF} from '@react-three/drei'
import {useFrame, useGraph} from '@react-three/fiber'
import {useRapier} from '@react-three/rapier'
import {snowTracksManager} from '@scene/environments/winter/snow-tracks-store'
import {useEffect, useLayoutEffect, useMemo, useRef} from 'react'
import {
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3
} from 'three'
import {GLTF, SkeletonUtils} from 'three-stdlib'
import {ModelCharacteristics} from '../use-character-logic'

type GLTFResult = GLTF & {
  nodes: {
    Cube006: Mesh
    Cube006_1: Mesh
    Cube006_2: Mesh
    Cube006_3: Mesh
    Cube006_4: Mesh
    Cube006_5: Mesh
    Cube015: Mesh
    Cube015_1: Mesh
    Cube010: Mesh
    Cube010_1: Mesh
    Cube013: Mesh
    Cube013_1: Mesh
    Cube014: Mesh
    Cube014_1: Mesh
  }
  materials: {
    ['body light blue']: MeshStandardMaterial
    ['body black']: MeshStandardMaterial
    windows: MeshStandardMaterial
    ['body grey']: MeshStandardMaterial
    headlights: MeshStandardMaterial
    ['rear lights']: MeshStandardMaterial
    tires: MeshStandardMaterial
    wheels: MeshStandardMaterial
  }
}

interface CarModelProps {
  characteristics: ModelCharacteristics
  isRemote?: boolean
}
export const CarModel = ({
  characteristics,
  isRemote = false
}: CarModelProps) => {
  const group = useRef<Group>(null)
  const bodyGroup = useRef<Group>(null)

  const {rapier, world} = useRapier()

  // auxiliary vectors and quaternions
  const worldPos = useMemo(() => new Vector3(), [])
  const worldQuat = useMemo(() => new Quaternion(), [])
  const upVector = useMemo(() => new Vector3(0, 1, 0), [])
  const localNormal = useMemo(() => new Vector3(), [])
  const targetSlopeQuat = useMemo(() => new Quaternion(), [])

  const _wheelWorldPos = useMemo(() => new Vector3(), [])
  const _wheelPrevPositions = useRef<(Vector3 | null)[]>([
    null,
    null,
    null,
    null
  ])

  const {scene} = useGLTF('/models/car.glb')
  const clone = useMemo(() => SkeletonUtils.clone(scene), [scene])
  const {nodes, materials} = useGraph(clone) as unknown as GLTFResult

  const wheelFL_Group = useRef<Group>(null)
  const wheelFR_Group = useRef<Group>(null)
  const wheelRL_Group = useRef<Group>(null)
  const wheelRR_Group = useRef<Group>(null)

  // variables for smooth visual body smoothing
  const smoothPitch = useRef(0)
  const smoothRoll = useRef(0)

  const brakeHoldUntilRef = useRef(0)

  // cloning the material for the taillights specifically for this car
  const rearLightsMat = useMemo(() => {
    const mat = materials['rear lights'].clone()
    mat.emissive = new Color('#ff0000')
    mat.emissiveIntensity = 0.2
    mat.toneMapped = false
    return mat
  }, [materials])

  useLayoutEffect(() => {
    if (!isRemote && characteristics.modelGroupRef) {
      characteristics.modelGroupRef.current = group.current
      return () => {
        if (characteristics.modelGroupRef) {
          characteristics.modelGroupRef.current = null
        }
      }
    }
  }, [isRemote, characteristics.modelGroupRef])

  useEffect(() => {
    // changing the rotation order for the front wheels
    if (wheelFL_Group.current) {
      wheelFL_Group.current.rotation.reorder('YXZ')
    }
    if (wheelFR_Group.current) {
      wheelFR_Group.current.rotation.reorder('YXZ')
    }
  }, [])

  useFrame((_state, delta) => {
    if (!isRemote && characteristics.is3DSceneLocked) {
      return
    }

    const telemetry = characteristics.carTelemetryRef?.current
    if (!telemetry) {
      return
    }
    // if null is passed to castRayAndGetNormal, Rapier may throw an error,
    // whereas undefined is correctly interpreted as a missing optional argument
    const rigidBody = characteristics.rigidBodyRef?.current ?? undefined

    const {currentSpeed, currentSteer, acceleration} = telemetry

    const nowMs = performance.now()
    const isReversing = currentSpeed < -0.25

    if (currentSpeed > 0.3 && !isReversing && acceleration < -1.8) {
      // keep the brake light on for at least 250 ms so that it does not flicker between frames
      brakeHoldUntilRef.current = nowMs + 250
    }

    const isBraking = !isReversing && nowMs < brakeHoldUntilRef.current

    if (isReversing) {
      // white reversing light
      rearLightsMat.color.set('#ffffff')
      rearLightsMat.emissive.set('#e0f2fe')
      rearLightsMat.emissiveIntensity = 1.8
    } else if (isBraking) {
      // bright red stop light
      rearLightsMat.color.set('#ef4444')
      rearLightsMat.emissive.set('#ff1111')
      rearLightsMat.emissiveIntensity = 2.2
    } else {
      // standard dimensions
      rearLightsMat.color.set('#991b1b')
      rearLightsMat.emissive.set('#ff0000')
      rearLightsMat.emissiveIntensity = 0.25
    }

    // front wheel turning precisely matches the physical angle of the steering wheel
    if (wheelFL_Group.current) {
      wheelFL_Group.current.rotation.y = currentSteer
    }
    if (wheelFR_Group.current) {
      wheelFR_Group.current.rotation.y = currentSteer
    }

    // rotation of all 4 wheels in accordance with actual speed (including coasting)
    // WHEEL_RADIUS — adjust based on the model scale (e.g., 0.35 – 0.5) to prevent slippage
    const WHEEL_RADIUS = 0.4
    const wheelRotationDelta = (currentSpeed / WHEEL_RADIUS) * delta

    if (Math.abs(wheelRotationDelta) > 0.0001) {
      ;[wheelFL_Group, wheelFR_Group, wheelRL_Group, wheelRR_Group].forEach(
        ref => {
          if (ref.current) {
            ref.current.rotation.x += wheelRotationDelta
          }
        }
      )
    }

    // aligning the entire machine (base unit) with the slope terrain
    if (group.current) {
      group.current.getWorldPosition(worldPos)

      // forward direction in world coordinates (taking into account the rotation of the parent group)
      const forwardWorld = new Vector3(0, 0, 1)
      if (group.current.parent) {
        group.current.parent.getWorldQuaternion(worldQuat)
        forwardWorld.applyQuaternion(worldQuat)
      }

      // a beam under the front wheels and under the rear wheels (a wheelbase of ~0.5 m in global scale)
      const wheelbaseOffset = 0.5
      const frontOrigin = {
        x: worldPos.x + forwardWorld.x * wheelbaseOffset,
        y: worldPos.y + 0.6,
        z: worldPos.z + forwardWorld.z * wheelbaseOffset
      }
      const rearOrigin = {
        x: worldPos.x - forwardWorld.x * wheelbaseOffset,
        y: worldPos.y + 0.6,
        z: worldPos.z - forwardWorld.z * wheelbaseOffset
      }

      // актуальна сигнатура World.castRayAndGetNormal:
      // 1. ray — сам промінь (new rapier.Ray(...)).
      // 2. maxToi — максимальна довжина променя (1.1).
      // 3. solid — чи рахувати влучання, якщо старт променя вже всередині колайдера (true).
      // 4. filterFlags — rapier.QueryFilterFlags.EXCLUDE_DYNAMIC (ігнорує динамічні тіла).
      // 5. filterGroups — undefined (групи колізій).
      // 6. filterExcludeCollider — undefined (конкретний колайдер).
      // 7. filterExcludeRigidBody — rigidBody (ігнорує всі колайдери, прикріплені до цього RapierRigidBody).

      // Важлива деталь щодо EXCLUDE_DYNAMIC

      // • Якщо твоя земля, міст або платформа, по якій їде авто/персонаж, має тип kinematicPosition або dynamic (наприклад, рухома платформа чи інша машина), то прапорець QueryFilterFlags.EXCLUDE_DYNAMIC проігнорує їх, і промінь пролетить крізь них.
      // • Якщо хочеш бачити динамічні об'єкти (інші авто, коробки), але не чіпати себе — передай undefined замість QueryFilterFlags.EXCLUDE_DYNAMIC, оскільки 7-й аргумент (rigidBody) і так надійно відфільтрує сам об'єкт гравця.

      const frontHit = world.castRayAndGetNormal(
        new rapier.Ray(frontOrigin, {x: 0, y: -1, z: 0}),
        1.1,
        true,
        rapier.QueryFilterFlags.EXCLUDE_DYNAMIC,
        undefined,
        undefined,
        rigidBody // <-- excludes the player's own collider
      )
      const rearHit = world.castRayAndGetNormal(
        new rapier.Ray(rearOrigin, {x: 0, y: -1, z: 0}),
        1.1,
        true,
        rapier.QueryFilterFlags.EXCLUDE_DYNAMIC,
        undefined,
        undefined,
        rigidBody // <-- excludes the player's own collider
      )

      const bothGrounded = Boolean(frontHit && rearHit)
      const fullyAirborne = !frontHit && !rearHit

      if (bothGrounded && frontHit?.normal && rearHit?.normal) {
        // averaging the normals of the front and rear axes for smoothness
        localNormal
          .set(
            (frontHit.normal.x + rearHit.normal.x) * 0.5,
            (frontHit.normal.y + rearHit.normal.y) * 0.5,
            (frontHit.normal.z + rearHit.normal.z) * 0.5
          )
          .normalize()

        if (group.current.parent) {
          group.current.parent.getWorldQuaternion(worldQuat)
          localNormal.applyQuaternion(worldQuat.invert())
        }

        targetSlopeQuat.setFromUnitVectors(upVector, localNormal)
      } else if (fullyAirborne) {
        // in flight, the craft smoothly levels out with the horizon
        targetSlopeQuat.identity()
      }
      // if frontHit === null and rearHit !== null (the moment of taking off from the edge of the ramp!),
      // do NOT change targetSlopeQuat — the car maintains its incline angle!

      // variable speed: on the ground, the suspension reacts quickly (10); in flight, inertia maintains the angle (1.2)
      const responsiveness = bothGrounded ? 10 : 1.2
      const slopeSmoothness = 1 - Math.exp(-responsiveness * delta)
      group.current.quaternion.slerp(targetSlopeQuat, slopeSmoothness)

      // ---> ДОДАЄМО ЛОГІКУ СЛІДІВ ТУТ (всередині if (group.current)) <---
      group.current.updateWorldMatrix(true, false)

      const wheels = [
        {ref: wheelFL_Group, isGrounded: Boolean(frontHit)},
        {ref: wheelFR_Group, isGrounded: Boolean(frontHit)},
        {ref: wheelRL_Group, isGrounded: Boolean(rearHit)},
        {ref: wheelRR_Group, isGrounded: Boolean(rearHit)}
      ]

      wheels.forEach((wheel, index) => {
        const wheelObj = wheel.ref.current
        if (!wheelObj) {
          return
        }

        if (!wheel.isGrounded) {
          _wheelPrevPositions.current[index] = null
          return
        }

        wheelObj.updateWorldMatrix(true, false)
        wheelObj.getWorldPosition(_wheelWorldPos)

        // Використовуємо 0.55 як надійний поріг висоти для рівної дороги (Y ~ 0.46)
        if (_wheelWorldPos.y > 0.55) {
          _wheelPrevPositions.current[index] = null
          return
        }

        const prev = _wheelPrevPositions.current[index]
        if (!prev) {
          _wheelPrevPositions.current[index] = _wheelWorldPos.clone()
          return
        }

        const dist = Math.hypot(
          _wheelWorldPos.x - prev.x,
          _wheelWorldPos.z - prev.z
        )

        if (dist >= 0.25) {
          snowTracksManager.addTireSegment(
            prev.x,
            prev.z,
            _wheelWorldPos.x,
            _wheelWorldPos.z,
            0.2
          )
          prev.copy(_wheelWorldPos)
        }
      })
    }

    // smooth body tilt—forward/backward (pitch) and side-to-side (roll)
    if (bodyGroup.current) {
      // during acceleration (acceleration > 0), the nose rises slightly (-X); during braking, it pitches forward (+X)
      // ignore coasting (from 0 to -4.5); react only to sharp braking (below -4.5)
      const effectiveAccel =
        acceleration < 0 && acceleration > -4.5 ? 0 : acceleration
      const targetPitch = Math.max(
        -0.08,
        Math.min(0.08, -effectiveAccel * 0.04)
      )

      // lateral tilt is proportional to the steering angle and current speed (the body does not tilt when stationary)
      const speedFactor = Math.min(Math.abs(currentSpeed) / 5, 1)
      const targetRoll = -currentSteer * 0.18 * speedFactor

      const suspensionSmoothness = 1 - Math.exp(-8 * delta)
      smoothPitch.current +=
        (targetPitch - smoothPitch.current) * suspensionSmoothness
      smoothRoll.current +=
        (targetRoll - smoothRoll.current) * suspensionSmoothness

      bodyGroup.current.rotation.x = smoothPitch.current
      bodyGroup.current.rotation.z = smoothRoll.current
    }
  })

  return (
    <group ref={group} dispose={null} scale={0.3}>
      <group ref={bodyGroup} position={[0, 1.8, -0.1]}>
        <mesh
          castShadow
          receiveShadow
          geometry={nodes.Cube006.geometry}
          material={materials['body light blue']}
        />
        <mesh
          castShadow
          receiveShadow
          geometry={nodes.Cube006_1.geometry}
          material={materials['body black']}
        />
        <mesh
          castShadow
          receiveShadow
          geometry={nodes.Cube006_2.geometry}
          material={materials.windows}
        />
        <mesh
          castShadow
          receiveShadow
          geometry={nodes.Cube006_3.geometry}
          material={materials['body grey']}
        />
        <mesh
          castShadow
          receiveShadow
          geometry={nodes.Cube006_4.geometry}
          material={materials.headlights}
        />
        <mesh
          castShadow
          receiveShadow
          geometry={nodes.Cube006_5.geometry}
          material={rearLightsMat}
        />
      </group>
      <group ref={wheelFL_Group} position={[-1.725, 0.858, 1.745]}>
        {/** front left */}
        <mesh
          geometry={nodes.Cube010.geometry}
          material={materials.tires}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={nodes.Cube010_1.geometry}
          material={materials.wheels}
          castShadow
          receiveShadow
        />
      </group>
      <group ref={wheelFR_Group} position={[1.725, 0.858, 1.745]}>
        {/** front right */}
        <mesh
          geometry={nodes.Cube014.geometry}
          material={materials.tires}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={nodes.Cube014_1.geometry}
          material={materials.wheels}
          castShadow
          receiveShadow
        />
      </group>
      <group ref={wheelRL_Group} position={[1.724, 0.858, -1.455]}>
        {/** back left */}
        <mesh
          geometry={nodes.Cube015.geometry}
          material={materials.tires}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={nodes.Cube015_1.geometry}
          material={materials.wheels}
          castShadow
          receiveShadow
        />
      </group>
      <group ref={wheelRR_Group} position={[-1.722, 0.858, -1.455]}>
        {/** back right */}
        <mesh
          geometry={nodes.Cube013.geometry}
          material={materials.tires}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={nodes.Cube013_1.geometry}
          material={materials.wheels}
          castShadow
          receiveShadow
        />
      </group>
    </group>
  )
}
