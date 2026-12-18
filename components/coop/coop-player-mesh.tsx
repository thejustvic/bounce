import {PlayerSizeType} from '@/components/cards/types'
import {CoopPlayer, useCoopStore} from '@/components/coop/coop-store'
import {Html} from '@react-three/drei'
import {useFrame, useThree} from '@react-three/fiber'
import {useMemo, useRef} from 'react'
import type {Group} from 'three'
import {MathUtils, Vector3} from 'three'
import {ModelRenderer} from '../cards/visual/ui/base-character'
import {useCarEngineSound} from '../cards/visual/ui/use-car-engine-sound'
import {getPlayerStartPosition} from '../cards/visual/utils/helpers'
import {useGlobalStore} from '../global-provider/global-store'
import {useRemoteCharacterCharacteristics} from './use-remote-character-characteristics'

const targetPos = new Vector3()
const _camRight = new Vector3()
const _toCar = new Vector3()

const MAX_HEARING_DISTANCE = 45 // meters, then the sound disappears completely
const MIN_HEARING_DISTANCE = 4 // meters, zone of maximum volume
const MAX_CAR_SPEED = 12 // like in BaseCharacter for cars

const getNameTagHeight = (playerSize: PlayerSizeType[number]): number => {
  switch (playerSize) {
    case 'human':
      return 2.4
    case 'bunny':
      return 1.4
    case 'car':
      return 1.3
    case 'sleigh':
      return 1.5
    default:
      return 2.4
  }
}

export const CoopPlayerMesh = ({player}: {player: CoopPlayer}) => {
  const [globalState] = useGlobalStore()
  const [, coopStore] = useCoopStore()
  const groupRef = useRef<Group>(null)
  const {camera} = useThree()

  // set the initial position once during mounting to avoid jumps during re-renders
  const initialPosition = useMemo<[number, number, number]>(
    () =>
      coopStore.liveTransforms.get(player.userId)?.position ??
      getPlayerStartPosition(globalState.selectedVisualMode, player.playerSize),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  const characteristics = useRemoteCharacterCharacteristics(
    groupRef,
    player.userId
  )

  // the engine audio activates only when a remote player is in the vehicle
  const isRemoteCar = player.playerSize === 'car'
  const {updateEngineSound} = useCarEngineSound(isRemoteCar)

  useFrame((_, delta) => {
    if (!groupRef.current) {
      return
    }

    const live = coopStore.liveTransforms.get(player.userId)
    if (!live) {
      return
    }

    targetPos.set(...live.position)

    // Position and Turn
    if (groupRef.current.position.distanceToSquared(targetPos) > 100) {
      groupRef.current.position.copy(targetPos)
      groupRef.current.rotation.y = live.rotationY
    } else {
      groupRef.current.position.lerp(targetPos, Math.min(1, delta * 15))

      const smoothFactor = 1 - Math.exp(-15 * delta)
      groupRef.current.position.lerp(targetPos, smoothFactor)

      const currentY = groupRef.current.rotation.y
      const diff = Math.atan2(
        Math.sin(live.rotationY - currentY),
        Math.cos(live.rotationY - currentY)
      )
      groupRef.current.rotation.y += diff * smoothFactor
    }

    // engine sound of another vehicle (distance + left/right)
    if (isRemoteCar) {
      _toCar.subVectors(groupRef.current.position, camera.position)
      const distance = _toCar.length()

      // panning calculation (-1 = left, +1 = right)
      let pan = 0
      if (distance > 0.01) {
        _toCar.divideScalar(distance)
        _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize()
        pan = _toCar.dot(_camRight)
      }

      // quadratic volume attenuation with distance
      const linearAttenuation = MathUtils.clamp(
        1 -
          (distance - MIN_HEARING_DISTANCE) /
            (MAX_HEARING_DISTANCE - MIN_HEARING_DISTANCE),
        0,
        1
      )
      const volumeMultiplier = linearAttenuation * linearAttenuation

      const telemetry = characteristics.carTelemetryRef.current
      const engineSpeedRatio = Math.min(
        Math.abs(telemetry.currentSpeed) / MAX_CAR_SPEED,
        1
      )
      const isThrottling =
        telemetry.acceleration > 0.5 || engineSpeedRatio > 0.1

      const steerRatio = Math.abs(telemetry.currentSteer) / 0.65
      const skidAmount =
        engineSpeedRatio > 0.45 && steerRatio > 0.6
          ? ((engineSpeedRatio - 0.45) / 0.55) *
            ((steerRatio - 0.6) / 0.4) *
            0.9
          : 0

      updateEngineSound(
        engineSpeedRatio,
        isThrottling,
        skidAmount,
        volumeMultiplier,
        pan
      )
    }
  })

  return (
    <group ref={groupRef} position={initialPosition}>
      <Html
        position={[0, getNameTagHeight(player.playerSize), 0]}
        center
        distanceFactor={10}
      >
        <div className="px-2 py-0.5 rounded bg-black/60 text-white text-xs whitespace-nowrap pointer-events-none select-none">
          {player.name}
        </div>
      </Html>

      <ModelRenderer
        playerSize={player.playerSize}
        characteristics={characteristics}
        isRemote
      />
    </group>
  )
}
