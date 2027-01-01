import {PlayerSizeType} from '@/components/cards/types'
import {CoopPlayer, useCoopStore} from '@/components/coop/coop-store'
import {Center, Text3D} from '@react-three/drei'
import {useFrame, useThree} from '@react-three/fiber'
import {ModelRenderer} from '@scene/entities/base-character'
import {useCarEngineSound} from '@scene/entities/use-car-engine-sound'
import {getPlayerStartPosition} from '@scene/utils/helpers'
import {Loader3D} from '@ui/feedback/loader/loader-3d'
import {observer} from 'mobx-react-lite'
import {useMemo, useRef} from 'react'
import type {Group} from 'three'
import {MathUtils, Vector3} from 'three'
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
      return 3
    case 'bunny':
      return 2
    case 'car':
      return 2
    case 'sleigh':
      return 2
    default:
      return 3
  }
}

export const CoopPlayerMesh = observer(({player}: {player: CoopPlayer}) => {
  const [globalState] = useGlobalStore()
  const [, coopStore] = useCoopStore()
  const groupRef = useRef<Group>(null)
  const nameTagGroupRef = useRef<Group>(null)
  const spectatorGroupRef = useRef<Group>(null)
  const lockGroupRef = useRef<Group>(null)
  const afkGroupRef = useRef<Group>(null)
  const {camera} = useThree()

  // set the initial position once during mounting to avoid jumps during re-renders
  const initialPosition = useMemo<[number, number, number]>(
    () =>
      coopStore.liveTransforms.get(player.userId)?.position ??
      getPlayerStartPosition(
        globalState.selectedVisualMode,
        player.playerSize,
        player.userId
      ),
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

    /* Adaptive interpolation speed based on packet frequency in the room.
     * Accessing `coopStore.liveTransforms.size` inside non-observable `coopStore.recommendedSmoothRate` costs zero resources (an O(1) Map property read)
     * and ensures that `smoothRate` always reflects the current number of players in the room.
     */
    const smoothRate = coopStore.recommendedSmoothRate

    // turn the entire unit (nickname + menu badge) to face the camera
    if (nameTagGroupRef.current) {
      nameTagGroupRef.current.lookAt(camera.position)
    }

    const showSpectating = Boolean(live.isSpectating)
    const showLock = Boolean(live.is3DSceneLocked)
    const showAfk = Boolean(live.isAfk)

    if (spectatorGroupRef.current) {
      spectatorGroupRef.current.visible = showSpectating
    }
    if (lockGroupRef.current) {
      lockGroupRef.current.visible = showLock
    }
    if (afkGroupRef.current) {
      afkGroupRef.current.visible = showAfk
    }

    // dynamically arrange active tiles from bottom to top, without any empty gaps
    let stackY = 0.45 // starting height above the nickname
    const stepY = 0.55 // spacing between inscriptions

    if (showSpectating && spectatorGroupRef.current) {
      spectatorGroupRef.current.position.y = stackY
      stackY += stepY
    }
    if (showLock && lockGroupRef.current) {
      lockGroupRef.current.position.y = stackY
      stackY += stepY
    }
    if (showAfk && afkGroupRef.current) {
      afkGroupRef.current.position.y = stackY
    }

    targetPos.set(...live.position)

    // Position and Turn
    if (groupRef.current.position.distanceToSquared(targetPos) > 100) {
      groupRef.current.position.copy(targetPos)
      groupRef.current.rotation.y = live.rotationY
    } else {
      const smoothFactor = 1 - Math.exp(-smoothRate * delta)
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
      <group
        ref={nameTagGroupRef}
        position={[0, getNameTagHeight(player.playerSize), 0]}
      >
        <group ref={afkGroupRef} position={[0, 1.3, 0]} visible={false}>
          <Loader3D text="afk" position={[0, 0, 0]} color={'purple'} />
        </group>

        <group ref={lockGroupRef} position={[0, 0.9, 0]} visible={false}>
          <Loader3D text="on pause" position={[0, 0, 0]} color={'red'} />
        </group>

        <group ref={spectatorGroupRef} position={[0, 0.5, 0]} visible={false}>
          <Loader3D text="spectating" position={[0, 0, 0]} color={'orange'} />
        </group>

        <Center key={player.name}>
          <Text3D
            font={'/OpenSans_Regular.json'}
            size={0.15}
            height={0.015}
            bevelEnabled
            bevelSize={0.005}
            bevelThickness={0.015}
            curveSegments={2}
            bevelSegments={1}
          >
            {player.name}
            <meshBasicMaterial
              color="white"
              transparent
              opacity={0.7}
              depthWrite={false}
            />
          </Text3D>
        </Center>
      </group>
      <ModelRenderer
        key={player.playerSize}
        playerSize={player.playerSize}
        characteristics={characteristics}
        isRemote
      />
    </group>
  )
})
