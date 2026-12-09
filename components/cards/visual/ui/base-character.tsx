import {useGlobalStore} from '@/components/global-provider/global-store'
import {PointerLockControls} from '@react-three/drei'
import type {RapierRigidBody} from '@react-three/rapier'
import {CapsuleCollider, RigidBody} from '@react-three/rapier'
import {observer} from 'mobx-react-lite'
import {RefObject, useLayoutEffect, useRef, useState} from 'react'
import {isMobile} from 'react-device-detect'
import type {Group} from 'three'
import {CardVisualType, PlayerSizeType} from '../../types'
import {BunnyModel} from '../components/bunny-model'
import {CarModel} from '../components/car-model'
import {HumanModel} from '../components/human-model'
import {SteampunkSleighXmasModel} from '../components/steampunk-sleigh-xmas-model'
import {usePlayerControls} from '../utils/helpers'
import {Vector2} from './joystick'
import {
  HeadPointType,
  ModelCharacteristics,
  useCharacterLogic
} from './use-character-logic'

// • a lower value (5–8) means the camera lags significantly, moving in a very "jelly-like" and smooth manner
// • a medium setting (12–18) results in a smooth, pleasant lag, without the subject leaving the frame during a rapid turn
// • a high value (25–40) means the camera follows the model almost instantly, smoothing out only the tiniest, micro-level jerks.
// this value in the lerp formula is the stiffness coefficient of the camera-character connection
const firstPersonViewSmoothnessFactor = 100
const thirdPersonViewSmoothnessFactor = 50

interface BaseCharacterProps {
  moveData: RefObject<Vector2>
  lookData: RefObject<Vector2>
  rigidBodyRef: RefObject<RapierRigidBody | null>
}

const sittingSpeed = 1
const walkSpeed = 2
const runSpeed = 6

export const BaseCharacter = observer(
  ({moveData, lookData, rigidBodyRef}: BaseCharacterProps) => {
    const [globalState, globalStore] = useGlobalStore()

    const is3DSceneLocked = globalState.is3DSceneLocked
    const playerSize = globalState.playerSize
    const isThirdPersonView = globalState.playerView === 'third'

    const visualRef = useRef<Group>(null) // interpolated visual container

    const {shift, sitDown} = usePlayerControls({is3DSceneLocked})
    const [speed, setSpeed] = useState(runSpeed)

    const smoothnessFactor = isThirdPersonView
      ? thirdPersonViewSmoothnessFactor
      : firstPersonViewSmoothnessFactor

    useLayoutEffect(() => {
      const isVehicle = playerSize === 'car' || playerSize === 'sleigh'
      if (sitDown) {
        setSpeed(isVehicle ? 12 : sittingSpeed)
      } else if (shift) {
        setSpeed(isVehicle ? 6 : walkSpeed)
      } else {
        setSpeed(isVehicle ? 12 : runSpeed)
      }
    }, [isThirdPersonView, sitDown, shift, playerSize])

    const characteristics = useCharacterLogic({
      rigidBodyRef,
      visualRef,
      movement: {
        moveData,
        lookData
      },
      characteristics: {
        is3DSceneLocked,
        smoothnessFactor,
        isThirdPersonView,
        speed,
        headPoint: getHeadPoint({playerSize, sitDown, isThirdPersonView}),
        jumpForce: getJumpForce(playerSize),
        playerSize
      }
    })

    const {argsCapsuleCollider, positionCapsuleCollider} =
      getCapsuleColliderProps(playerSize)

    return (
      <>
        {!isMobile && (
          <PointerLockControls
            selector="#enter-btn"
            onLock={() => globalStore.setIs3DSceneLocked(false)}
            onUnlock={() => globalStore.setIs3DSceneLocked(true)}
          />
        )}
        <RigidBody
          ref={rigidBodyRef}
          position={getPlayerStartPosition(
            globalState.selectedVisualMode,
            playerSize
          )}
          rotation={[
            0,
            (playerSize === 'car' || playerSize === 'sleigh') &&
            !isThirdPersonView
              ? Math.PI
              : 0,
            0
          ]}
          gravityScale={playerSize === 'sleigh' ? 0 : 1}
          colliders={false}
          lockRotations
          ccd // prevents sinking into the slope surface at speed
        >
          <group ref={visualRef}>
            {/* visual */}
            <mesh position={[0, 0, 0]} castShadow receiveShadow>
              {getModel({
                playerSize,
                characteristics
              })}
            </mesh>
            {/* physics collider */}
            <CapsuleCollider
              args={argsCapsuleCollider}
              position={positionCapsuleCollider}
              friction={0}
              restitution={0}
            />
          </group>
        </RigidBody>
      </>
    )
  }
)

const getPlayerStartPosition = (
  selectedVisualMode: CardVisualType[number] | undefined,
  playerSize: PlayerSizeType[number]
): [number, number, number] => {
  const spawnHeight = playerSize === 'sleigh' ? 0.8 : 0
  const ocean: [number, number, number] = [0, spawnHeight, 100]
  const land: [number, number, number] = [0, spawnHeight, 120]

  switch (selectedVisualMode) {
    case 'spring': {
      return land
    }
    case 'summer': {
      return ocean
    }
    case 'autumn': {
      return land
    }
    case 'winter': {
      return land
    }
    default: {
      return land
    }
  }
}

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
  const human = sitDown ? {x: 0, y: 1.1, z: -0.6} : {x: 0.05, y: 2.1, z: -0.6} // z: -0.5 відсуне камеру трохи вперед
  const bunny = {x: 0, y: 1.1, z: -0.5}
  const car = {x: 0, y: 0.9, z: 0.3}
  const sleigh = {x: 0, y: 1.2, z: -0.5} // z: -0.5 — трохи назад, оскільки корпус дивиться у +Z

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

interface ModelProps {
  playerSize: PlayerSizeType[number]
  characteristics: ModelCharacteristics
}
const getModel = (props: ModelProps) => {
  const {playerSize, characteristics} = props

  switch (playerSize) {
    case 'human': {
      return <HumanModel characteristics={characteristics} />
    }
    case 'bunny': {
      return <BunnyModel characteristics={characteristics} />
    }
    case 'car': {
      return <CarModel characteristics={characteristics} />
    }
    case 'sleigh': {
      return <SteampunkSleighXmasModel characteristics={characteristics} />
    }
    default: {
      return <HumanModel characteristics={characteristics} />
    }
  }
}
