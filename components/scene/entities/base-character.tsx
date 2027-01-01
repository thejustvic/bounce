import {useCoopStore} from '@/components/coop/coop-store'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useSupabase} from '@/utils/supabase-utils/supabase-provider'
import {useFrame, useThree} from '@react-three/fiber'
import type {RapierRigidBody} from '@react-three/rapier'
import {CapsuleCollider, RigidBody} from '@react-three/rapier'
import {observer} from 'mobx-react-lite'
import {RefObject, useEffect, useMemo, useRef} from 'react'
import {isMobile} from 'react-device-detect'
import {Euler, MathUtils, Quaternion} from 'three'

import {PlayerSizeType} from '@/components/cards/types'
import {useCustomPointerLock} from '@scene/core/use-custom-pointer-lock'
import {BunnyModel} from '@scene/entities/characters/bunny-model'
import {HumanModel} from '@scene/entities/characters/human-model'
import {
  HeadPointType,
  ModelCharacteristics,
  useCharacterLogic
} from '@scene/entities/use-character-logic'
import {CarModel} from '@scene/entities/vehicles/car-model'
import {SteampunkSleighXmasModel} from '@scene/entities/vehicles/steampunk-sleigh-xmas-model'
import {Vector2} from '@scene/hud/joystick'
import {getPlayerStartPosition, usePlayerControls} from '../utils/helpers'

// • a lower value (5–8) means the camera lags significantly, moving in a very "jelly-like" and smooth manner
// • a medium setting (12–18) results in a smooth, pleasant lag, without the subject leaving the frame during a rapid turn
// • a high value (25–40) means the camera follows the model almost instantly, smoothing out only the tiniest, micro-level jerks.
// this value in the lerp formula is the stiffness coefficient of the camera-character connection
const firstPersonViewSmoothnessFactor = 25
const thirdPersonViewSmoothnessFactor = 21

interface BaseCharacterProps {
  moveData: RefObject<Vector2>
  lookData: RefObject<Vector2>
  rigidBodyRef: RefObject<RapierRigidBody | null>
}

const sittingSpeed = 1
const walkSpeed = 2
const runSpeed = 6

const _euler = new Euler()
const _quat = new Quaternion()

export const BaseCharacter = observer(
  ({moveData, lookData, rigidBodyRef}: BaseCharacterProps) => {
    const {user} = useSupabase()
    const [globalState, globalStore] = useGlobalStore()
    const {camera} = useThree()
    const [coopState, coopStore] = useCoopStore()
    const lastSentTime = useRef(0)
    const lastPos = useRef<[number, number, number]>([0, 0, 0])
    const lastAimPitch = useRef(0)
    const lastRotY = useRef(0)
    const lastSteer = useRef(0) // ref for the last steering angle
    const wasMovingRef = useRef(false)
    const prevHasRemoteRef = useRef(false)
    const hasRemotePlayers = coopStore.hasRemotePlayers

    const is3DSceneLocked = globalState.is3DSceneLocked
    const playerSize = globalState.playerSize
    const isThirdPersonView = globalState.playerView === 'third'
    const isPlayerAutoCenterCamera = globalState.playerAutoCenterCamera

    const initialRotation = useMemo<[number, number, number]>(
      () => [
        0,
        (playerSize === 'car' || playerSize === 'sleigh') && !isThirdPersonView
          ? Math.PI
          : 0,
        0
      ],
      // eslint-disable-next-line react-hooks/exhaustive-deps
      []
    )
    const startPosition = useMemo(
      () =>
        getPlayerStartPosition(
          globalState.selectedVisualMode,
          playerSize,
          user?.id // passing the current user's ID
        ),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      []
    )

    useCustomPointerLock({
      selector: '#enter-btn',
      lookData,
      onLock: () => globalStore.setIs3DSceneLocked(false),
      onUnlock: () => globalStore.setIs3DSceneLocked(true)
    })

    const {shift, sitDown, leftClick, interact} = usePlayerControls({
      is3DSceneLocked: is3DSceneLocked || coopState.isSessionLimitReached,
      withClickTimer: true
    })

    const isVehicle = playerSize === 'car' || playerSize === 'sleigh'
    const effectiveSitDown = playerSize === 'human' ? sitDown : false
    const speed = effectiveSitDown
      ? isVehicle
        ? 12
        : sittingSpeed
      : shift
        ? isVehicle
          ? 6
          : walkSpeed
        : isVehicle
          ? 12
          : runSpeed
    const smoothnessFactor = isThirdPersonView
      ? thirdPersonViewSmoothnessFactor
      : firstPersonViewSmoothnessFactor

    // скидання lastRotY.current для коопу при перемиканні, щоб у інших гравців не залишився старий кут
    useEffect(() => {
      if (!rigidBodyRef.current) {
        return
      }
      const r = rigidBodyRef.current.rotation()
      _quat.set(r.x, r.y, r.z, r.w)
      _euler.setFromQuaternion(_quat, 'YXZ')
      lastRotY.current = _euler.y
    }, [isVehicle, rigidBodyRef])

    // Скидання обертання RigidBody в нульовий кватерніон при перемиканні з транспорту на пішохода
    useEffect(() => {
      const body = rigidBodyRef.current
      if (!body) {
        return
      }
      if (!isVehicle) {
        // Скидаємо обертання та кутову швидкість фізичного тіла при поверненні до пішохода
        body.setRotation({x: 0, y: 0, z: 0, w: 1}, true)
        body.setAngvel({x: 0, y: 0, z: 0}, true)
      }
    }, [isVehicle, rigidBodyRef])

    const characteristics = useCharacterLogic({
      rigidBodyRef,
      movement: {
        moveData,
        lookData
      },
      characteristics: {
        is3DSceneLocked,
        isSpectatorMode: coopState.isSessionLimitReached,
        smoothnessFactor,
        isThirdPersonView,
        speed,
        headPoint: getHeadPoint({
          playerSize,
          sitDown: effectiveSitDown,
          isThirdPersonView
        }),
        jumpForce: getJumpForce(playerSize),
        playerSize,
        isPlayerAutoCenterCamera
      }
    })

    const {argsCapsuleCollider, positionCapsuleCollider} =
      getCapsuleColliderProps(playerSize)

    // track changes in action states and instantly send them to other players
    useEffect(() => {
      if (!coopState.isConnected) {
        return
      }
      coopStore.sendAction({
        isInteracting: interact,
        isShooting: leftClick,
        isSitting: effectiveSitDown,
        isPreparingJump: characteristics.isPreparingJump,
        isFlying: characteristics.isFlying,
        is3DSceneLocked,
        playerSize
      })
    }, [
      coopState.isConnected,
      coopStore,
      interact,
      leftClick,
      effectiveSitDown,
      characteristics.isPreparingJump,
      characteristics.isFlying,
      is3DSceneLocked,
      playerSize
    ])

    // instantly send the current position when the first player enters an empty room
    useEffect(() => {
      if (
        !prevHasRemoteRef.current &&
        hasRemotePlayers &&
        rigidBodyRef.current &&
        coopState.isConnected
      ) {
        const t = rigidBodyRef.current.translation()
        coopStore.sendTransform({
          position: [t.x, t.y, t.z],
          aimPitch: lastAimPitch.current,
          rotationY: lastRotY.current,
          playerSize,
          isFlying: characteristics.isFlying,
          steer: lastSteer.current,
          speed: 0,
          verticalSpeed: 0,
          isInteracting: interact,
          isShooting: leftClick,
          isSitting: effectiveSitDown,
          isPreparingJump: characteristics.isPreparingJump,
          is3DSceneLocked
        })
      }
      prevHasRemoteRef.current = hasRemotePlayers
    }, [hasRemotePlayers, coopState.isConnected])

    useFrame(({clock}) => {
      if (coopState.isSessionLimitReached) {
        return
      }
      if (!rigidBodyRef.current || !coopState.isConnected) {
        return
      }

      const sendInterval = coopStore.recommendedSendInterval
      if (sendInterval === Infinity) {
        return
      }

      const now = clock.getElapsedTime()
      if (now - lastSentTime.current < sendInterval) {
        // transformation dispatch cycle occurring once every sendInterval
        return
      }

      const t = rigidBodyRef.current.translation()
      const vel = rigidBodyRef.current.linvel()

      let rotY = 0
      if (isVehicle) {
        const r = rigidBodyRef.current.rotation()
        _quat.set(r.x, r.y, r.z, r.w)
        _euler.setFromQuaternion(_quat, 'YXZ')
        rotY = _euler.y
      } else if (!isThirdPersonView) {
        const horizontalSpeed = Math.hypot(vel.x, vel.z)

        if (horizontalSpeed > 0.2) {
          // while moving, the body faces the direction of movement
          rotY = Math.atan2(vel.x, vel.z)
        } else {
          // without moving: take the camera angle
          _euler.setFromQuaternion(camera.quaternion, 'YXZ')
          const cameraYaw = _euler.y + Math.PI

          // the shortest angular difference between the camera's view and the body's current rotation (-π .. +π)
          const angleDiff = Math.atan2(
            Math.sin(cameraYaw - lastRotY.current),
            Math.cos(cameraYaw - lastRotY.current)
          )

          const turnThreshold = 0.65 // ~37 degrees (deadzone)
          if (Math.abs(angleDiff) > turnThreshold) {
            // the body smoothly "follows" the camera, staying at the edge of the deadzone
            rotY = cameraYaw - Math.sign(angleDiff) * turnThreshold
          } else {
            rotY = lastRotY.current
          }
        }
      } else {
        const horizontalSpeed = Math.hypot(vel.x, vel.z)
        if (horizontalSpeed > 0.2) {
          rotY = Math.atan2(vel.x, vel.z)
        } else if (leftClick) {
          rotY = _euler.y + Math.PI
        } else {
          rotY = lastRotY.current
        }
      }

      const currentSteer = isVehicle
        ? (characteristics.carTelemetryRef.current?.currentSteer ?? 0)
        : 0

      const currentSpeed = isVehicle
        ? (characteristics.carTelemetryRef.current?.currentSpeed ?? 0)
        : Math.hypot(vel.x, vel.z)

      _euler.setFromQuaternion(camera.quaternion, 'YXZ')
      const aimPitch = leftClick
        ? Number(
            MathUtils.clamp(
              _euler.x + (isThirdPersonView ? 0.15 : 0),
              -1.1,
              1.1
            ).toFixed(2)
          )
        : 0

      const isLocallyPaused = !isMobile && is3DSceneLocked

      const moved =
        !isLocallyPaused &&
        (Math.abs(t.x - lastPos.current[0]) > 0.01 ||
          Math.abs(t.y - lastPos.current[1]) > 0.01 ||
          Math.abs(t.z - lastPos.current[2]) > 0.01 ||
          Math.abs(aimPitch - lastAimPitch.current) > 0.05 || // з порогом 0.05 рад, щоб не спамити пакетами при мікротремтінні миші
          Math.abs(rotY - lastRotY.current) > 0.02 ||
          Math.abs(currentSteer - lastSteer.current) > 0.03 ||
          Math.abs(currentSpeed) > 0.1 ||
          Math.abs(vel.y) > 0.1)

      if (moved || wasMovingRef.current) {
        wasMovingRef.current = moved
        const currentPos: [number, number, number] = [t.x, t.y, t.z]
        coopStore.sendTransform({
          position: currentPos,
          aimPitch: aimPitch,
          rotationY: rotY,
          playerSize: playerSize,
          isFlying: characteristics.isFlying,
          steer: currentSteer,
          speed: moved ? currentSpeed : 0, // when any player releases the movement keys, a final packet with speed: 0 is guaranteed to stop their animation for everyone in the room
          verticalSpeed: vel.y,
          isInteracting: interact,
          isShooting: leftClick,
          isSitting: effectiveSitDown,
          isPreparingJump: characteristics.isPreparingJump,
          is3DSceneLocked
        })
        lastPos.current = currentPos
        lastAimPitch.current = aimPitch
        lastRotY.current = rotY
        lastSteer.current = currentSteer
        lastSentTime.current = now
      }
    })

    return (
      <RigidBody
        ref={rigidBodyRef}
        position={startPosition}
        rotation={initialRotation}
        gravityScale={playerSize === 'sleigh' ? 0 : 1}
        colliders={false}
        angularDamping={10} // Щоб зіткнення капсули з нерівностями підлоги не передавали випадкові паразитні повороти в body.rotation()
        enabledRotations={
          isVehicle ? [false, true, false] : [false, false, false]
        } // щоб дозволити фізичному тілу вільно обертатися навколо осі Y, залишаючи заблокованими нахили X та Z
      >
        {/* visual */}
        <ModelRenderer
          playerSize={playerSize}
          characteristics={characteristics}
        />
        {/* physics collider */}
        <CapsuleCollider
          args={argsCapsuleCollider}
          position={positionCapsuleCollider}
          friction={0}
          restitution={0}
        />
      </RigidBody>
    )
  }
)

const getJumpForce = (playerSize: PlayerSizeType[number]) => {
  const human = 4
  const bunny = 5
  const car = 5
  const sleigh = 5
  switch (playerSize) {
    case 'human': {
      return human
    }
    case 'bunny': {
      return bunny
    }
    case 'car': {
      return car
    }
    case 'sleigh': {
      return sleigh
    }
    default: {
      return human
    }
  }
}
interface HeadPintProps {
  playerSize: PlayerSizeType[number]
  sitDown: boolean
  isThirdPersonView: boolean
}
const getHeadPoint = ({
  playerSize,
  sitDown,
  isThirdPersonView
}: HeadPintProps): HeadPointType => {
  const human = sitDown ? {x: 0, y: 1.1, z: -0.6} : {x: 0.05, y: 2.1, z: -0.6} // z: -0.5 will move the camera a bit forward
  const bunny = {x: 0, y: 1, z: -0.65}
  const car = {x: 0, y: 0.9, z: 0.3}
  const sleigh = {x: 0, y: 1.2, z: -0.5} // z: -0.5 — a little back, since the body is looking in +Z

  if (isThirdPersonView) {
    const human = sitDown ? {x: 0, y: 1.1, z: 0} : {x: 0.05, y: 2.1, z: 0}
    if (playerSize === 'human') {
      return human
    } else {
      return {x: 0, y: 1, z: 0}
    }
  }
  switch (playerSize) {
    case 'human':
      return human
    case 'bunny':
      return bunny
    case 'car':
      return car
    case 'sleigh':
      return sleigh
    default:
      return human
  }
}

interface ICapsuleCollider {
  argsCapsuleCollider: [number, number]
  positionCapsuleCollider: [number, number, number]
}
const getCapsuleColliderProps = (
  playerSize: PlayerSizeType[number]
): ICapsuleCollider => {
  // adjust these two values until the mesh "hugs" the model in <Physics debug /> mode
  const human: ICapsuleCollider = {
    argsCapsuleCollider: [0.8, 0.5],
    positionCapsuleCollider: [0, 1.2, 0]
  }
  const bunny: ICapsuleCollider = {
    argsCapsuleCollider: [0.4, 0.3],
    positionCapsuleCollider: [0, 0.7, 0]
  }
  const car: ICapsuleCollider = {
    argsCapsuleCollider: [0.4, 0.3],
    positionCapsuleCollider: [0, 0.7, 0]
  }

  const sleigh: ICapsuleCollider = {
    argsCapsuleCollider: [0.4, 0.3],
    positionCapsuleCollider: [0, 0.7, 0]
  }
  switch (playerSize) {
    case 'human': {
      return human
    }
    case 'bunny': {
      return bunny
    }
    case 'car': {
      return car
    }
    case 'sleigh': {
      return sleigh
    }
    default: {
      return human
    }
  }
}

interface ModelRendererProps {
  playerSize: PlayerSizeType[number]
  characteristics: ModelCharacteristics
  isRemote?: boolean
}
export const ModelRenderer = ({
  playerSize,
  characteristics,
  isRemote = false
}: ModelRendererProps) => {
  switch (playerSize) {
    case 'human': {
      return (
        <HumanModel characteristics={characteristics} isRemote={isRemote} />
      )
    }
    case 'bunny': {
      return (
        <BunnyModel characteristics={characteristics} isRemote={isRemote} />
      )
    }
    case 'car': {
      return <CarModel characteristics={characteristics} isRemote={isRemote} />
    }
    case 'sleigh': {
      return (
        <SteampunkSleighXmasModel
          characteristics={characteristics}
          isRemote={isRemote}
        />
      )
    }
    default: {
      return (
        <HumanModel characteristics={characteristics} isRemote={isRemote} />
      )
    }
  }
}
