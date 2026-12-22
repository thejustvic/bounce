import {useCoopStore} from '@/components/coop/coop-store'
import {useFrame} from '@react-three/fiber'
import type {RapierRigidBody} from '@react-three/rapier'
import {RefObject, useRef} from 'react'
import type {Group} from 'three'
import {MathUtils} from 'three'
import {
  CarTelemetry,
  ModelCharacteristics
} from '../cards/visual/ui/use-character-logic'

export const useRemoteCharacterCharacteristics = (
  groupRef: RefObject<Group | null>,
  userId: string
): ModelCharacteristics => {
  const [, coopStore] = useCoopStore()
  const prevYRef = useRef(0)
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
      isInteracting: false,
      isShooting: false,
      isSitting: false,
      aimPitch: 0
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
    const currentY = groupRef.current.position.y

    if (!isInitialized.current) {
      prevYRef.current = currentY
      isInitialized.current = true
      return
    }

    prevYRef.current = currentY

    // smooth velocity in network player physics (without jumps resulting from dx/dz)
    const smoothedSpeed = MathUtils.lerp(
      characteristicsRef.current.speed,
      live.speed,
      1 - Math.exp(-15 * delta)
    )
    characteristicsRef.current.speed = smoothedSpeed
    dummyMoveData.current.y = Math.abs(smoothedSpeed) > 0.2 ? 1 : 0

    const prevSpeed = carTelemetryRef.current.currentSpeed
    carTelemetryRef.current.currentSpeed = smoothedSpeed
    carTelemetryRef.current.currentSteer = MathUtils.lerp(
      carTelemetryRef.current.currentSteer,
      live.steer,
      1 - Math.exp(-15 * delta)
    )
    carTelemetryRef.current.acceleration = (smoothedSpeed - prevSpeed) / delta
    carTelemetryRef.current.verticalSpeed = live.verticalSpeed

    if (!live.isFlying) {
      characteristicsRef.current.isJumping = live.verticalSpeed > 0.5
      characteristicsRef.current.isFalling =
        live.verticalSpeed < -0.5 && currentY > 0.5
      characteristicsRef.current.isPreparingJump = live.isPreparingJump
      characteristicsRef.current.isFlying = false
    } else {
      characteristicsRef.current.isJumping = false
      characteristicsRef.current.isFalling = false
      characteristicsRef.current.isPreparingJump = false
      characteristicsRef.current.isFlying = live.isFlying
    }

    // instant actions with liveTransforms
    if (characteristicsRef.current.remoteActions) {
      characteristicsRef.current.remoteActions.isInteracting =
        live.isInteracting
      characteristicsRef.current.remoteActions.isShooting = live.isShooting
      characteristicsRef.current.remoteActions.isSitting = live.isSitting
      characteristicsRef.current.remoteActions.aimPitch = live.aimPitch ?? 0
    }

    characteristicsRef.current.is3DSceneLocked = live.is3DSceneLocked
  })

  return characteristicsRef.current
}
