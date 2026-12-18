import {useCoopStore} from '@/components/coop/coop-store'
import {useFrame} from '@react-three/fiber'
import type {RapierRigidBody} from '@react-three/rapier'
import {RefObject, useRef} from 'react'
import type {Group} from 'three'
import {MathUtils, Vector3} from 'three'
import {
  CarTelemetry,
  ModelCharacteristics
} from '../cards/visual/ui/use-character-logic'

const _currPos = new Vector3()

export const useRemoteCharacterCharacteristics = (
  groupRef: RefObject<Group | null>,
  userId: string
): ModelCharacteristics => {
  const [, coopStore] = useCoopStore()
  const prevPosRef = useRef(new Vector3())
  const isInitialized = useRef(false)

  const dummyRigidBodyRef = useRef<RapierRigidBody | null>(null)
  const dummyMoveData = useRef({x: 0, y: 0})
  const carTelemetryRef = useRef<CarTelemetry>({
    currentSpeed: 0,
    currentSteer: 0,
    acceleration: 0,
    verticalSpeed: 0
  })

  const characteristicsRef = useRef<ModelCharacteristics>({
    isThirdPersonView: true,
    is3DSceneLocked: false,
    isFlying: false,
    isJumping: false,
    isFalling: false,
    isPreparingJump: false,
    justDropped: false,
    speed: 0,
    carTelemetryRef,
    rigidBodyRef: dummyRigidBodyRef,
    moveData: dummyMoveData,
    remoteActions: {
      isShooting: false,
      isSitting: false
    }
  })

  useFrame((_, rawDelta) => {
    if (!groupRef.current) {
      return
    }
    const live = coopStore.liveTransforms.get(userId)
    if (!live) {
      return
    }

    const delta = Math.min(Math.max(rawDelta, 0.001), 0.1)

    if (!isInitialized.current) {
      prevPosRef.current.copy(groupRef.current.position)
      isInitialized.current = true
      return
    }

    _currPos.copy(groupRef.current.position)

    // horizontal and vertical velocity
    const dx = _currPos.x - prevPosRef.current.x
    const dz = _currPos.z - prevPosRef.current.z
    const dy = _currPos.y - prevPosRef.current.y

    const verticalSpeed = dy / delta

    // car nose direction vector
    const forwardX = Math.sin(groupRef.current.rotation.y)
    const forwardZ = Math.cos(groupRef.current.rotation.y)

    // scalar product (> 0 forward, < 0 reverse)
    const forwardMovement = dx * forwardX + dz * forwardZ
    const signedSpeed = forwardMovement / delta

    const smoothedSpeed = MathUtils.lerp(
      characteristicsRef.current.speed,
      signedSpeed,
      Math.min(1, delta * 10)
    )
    characteristicsRef.current.speed = smoothedSpeed
    dummyMoveData.current.y = Math.abs(smoothedSpeed) > 0.2 ? 1 : 0

    // car/Sled telemetry
    const prevSpeed = carTelemetryRef.current.currentSpeed
    carTelemetryRef.current.currentSpeed = smoothedSpeed
    carTelemetryRef.current.currentSteer = MathUtils.lerp(
      carTelemetryRef.current.currentSteer,
      live.steer,
      Math.min(1, delta * 12)
    )
    const rawAccel = (smoothedSpeed - prevSpeed) / delta
    carTelemetryRef.current.acceleration = MathUtils.lerp(
      carTelemetryRef.current.acceleration,
      rawAccel,
      Math.min(1, delta * 8)
    )
    carTelemetryRef.current.verticalSpeed = verticalSpeed

    // the state of flight, jumping, and falling
    characteristicsRef.current.isFlying = live.isFlying

    if (!live.isFlying) {
      characteristicsRef.current.isJumping = verticalSpeed > 0.5
      characteristicsRef.current.isFalling =
        verticalSpeed < -0.5 && _currPos.y > 0.5
      characteristicsRef.current.isPreparingJump = live.isPreparingJump
    } else {
      characteristicsRef.current.isJumping = false
      characteristicsRef.current.isFalling = false
      characteristicsRef.current.isPreparingJump = false
    }

    prevPosRef.current.copy(_currPos)

    // instant actions with liveTransforms without re-rendering
    if (characteristicsRef.current.remoteActions) {
      characteristicsRef.current.remoteActions.isShooting = live.isShooting
      characteristicsRef.current.remoteActions.isSitting = live.isSitting
    }

    characteristicsRef.current.is3DSceneLocked = live.is3DSceneLocked
  })

  return characteristicsRef.current
}
