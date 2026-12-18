import {CoopPlayer} from '@/components/coop/coop-store'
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
  player: CoopPlayer
): ModelCharacteristics => {
  // a separate previous-position vector for each network player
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

  // a stable, mutated object that models read within their 'useFrame'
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
    const delta = Math.min(Math.max(rawDelta, 0.001), 0.1)

    if (!isInitialized.current) {
      prevPosRef.current.copy(groupRef.current.position)
      isInitialized.current = true
      return
    }

    _currPos.copy(groupRef.current.position)

    // 1. horizontal and vertical velocity
    const dx = _currPos.x - prevPosRef.current.x
    const dz = _currPos.z - prevPosRef.current.z
    const dy = _currPos.y - prevPosRef.current.y

    const verticalSpeed = dy / delta

    // car's forward direction vector (as in your useCharacterLogic: forwardX = sin, forwardZ = cos)
    const forwardX = Math.sin(groupRef.current.rotation.y)
    const forwardZ = Math.cos(groupRef.current.rotation.y)

    // scalar product of displacement and the viewing vector (> 0 forward, < 0 reverse)
    const forwardMovement = dx * forwardX + dz * forwardZ
    const signedSpeed = forwardMovement / delta

    // smooth speed update directly within characteristicsRef
    const smoothedSpeed = MathUtils.lerp(
      characteristicsRef.current.speed,
      signedSpeed,
      Math.min(1, delta * 10)
    )
    characteristicsRef.current.speed = smoothedSpeed

    // simulate the movement vector for models (speed > 0.2)
    dummyMoveData.current.y = Math.abs(smoothedSpeed) > 0.2 ? 1 : 0

    // use the actual steering angle from the network (it works even when parked!)
    const targetSteer = player.steer ?? 0

    // car/sled telemetry
    const prevSpeed = carTelemetryRef.current.currentSpeed
    carTelemetryRef.current.currentSpeed = smoothedSpeed
    carTelemetryRef.current.currentSteer = MathUtils.lerp(
      carTelemetryRef.current.currentSteer,
      targetSteer,
      Math.min(1, delta * 12)
    )
    const rawAccel = (smoothedSpeed - prevSpeed) / delta
    carTelemetryRef.current.acceleration = MathUtils.lerp(
      carTelemetryRef.current.acceleration,
      rawAccel,
      Math.min(1, delta * 8) // smooth averaging of acceleration
    )
    carTelemetryRef.current.verticalSpeed = verticalSpeed

    // 4. the state of flight, jumping, and falling
    const isFlying = Boolean(player.isFlying)
    characteristicsRef.current.isFlying = isFlying

    if (!isFlying) {
      characteristicsRef.current.isJumping = verticalSpeed > 0.5
      characteristicsRef.current.isFalling =
        verticalSpeed < -0.5 && _currPos.y > 0.5
      characteristicsRef.current.isPreparingJump = Boolean(
        player.isPreparingJump
      )
    } else {
      characteristicsRef.current.isJumping = false
      characteristicsRef.current.isFalling = false
      characteristicsRef.current.isPreparingJump = false
    }

    prevPosRef.current.copy(_currPos)

    if (characteristicsRef.current.remoteActions) {
      characteristicsRef.current.remoteActions.isShooting = Boolean(
        player.isShooting
      )
      characteristicsRef.current.remoteActions.isSitting = Boolean(
        player.isSitting
      )
      characteristicsRef.current.remoteActions.isBraking = Boolean(
        player.isBraking
      )
    }

    characteristicsRef.current.is3DSceneLocked = Boolean(player.is3DSceneLocked)
  })

  return characteristicsRef.current
}
