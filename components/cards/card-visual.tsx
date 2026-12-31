import {useBoolean} from '@/hooks/use-boolean'
import {RoundedBox, Text} from '@react-three/drei'
import {type ThreeEvent, useFrame} from '@react-three/fiber'
import {RapierRigidBody} from '@react-three/rapier'
import {observer} from 'mobx-react-lite'
import {RefObject, Suspense, useRef} from 'react'
import {type Group, Quaternion, Vector3} from 'three'
import {GlobalStore, useGlobalStore} from '../global-provider/global-store'
import {getSearchCard} from './get-search-card'
import {PlayerSizeType} from './types'

import {BasicScene} from '@scene/core/base-scene'
import {BaseCharacter} from '@scene/entities/base-character'
import {Forest} from '@scene/environments/autumn/forest'
import {Tulip} from '@scene/environments/spring/tulip'
import {Ocean} from '@scene/environments/summer/ocean/ocean'
import {ConeWithSpheres} from '@scene/environments/winter/cone'
import {Snowfall} from '@scene/environments/winter/snowfall'
import {Snowland} from '@scene/environments/winter/snowland'
import {TetrominoBox} from '@scene/minigames/tetromino/tetromino-box'

type Vector2 = {x: number; y: number}

export const CardVisual = observer(() => {
  const [globalState, globalStore] = useGlobalStore()

  const moveData = useRef<Vector2>({x: 0, y: 0})
  const lookData = useRef<Vector2>({x: 0, y: 0})
  const rigidBodyRef = useRef<RapierRigidBody>(null)

  return (
    <BasicScene
      moveData={moveData}
      lookData={lookData}
      rigidBodyRef={rigidBodyRef}
    >
      <PhysicsContent
        rigidBodyRef={rigidBodyRef}
        selectedVisualMode={globalState.selectedVisualMode}
      />
      <Suspense fallback={null}>
        <BaseCharacter
          moveData={moveData}
          lookData={lookData}
          rigidBodyRef={rigidBodyRef}
        />
      </Suspense>
      <SmoothFollowMenu
        height={getMenuHeight(globalState.playerSize)}
        isOpen={globalState.diegeticPlayerMenu}
        playerRef={rigidBodyRef}
      >
        <DiegeticPlayerMenu
          setPlayerSize={size => {
            globalStore.setPlayerSize(size)
            globalStore.setDiegeticPlayerMenu(false)
          }}
        />
      </SmoothFollowMenu>
    </BasicScene>
  )
})

/**
 *
 *  1. У React 19 + @react-three/fiber v9 компоненти observer(...) з mobx-react-lite (які використовують useSyncExternalStore + useDebugValue + useRef) при розмонтуванні/перемиканні всередині R3F <Suspense> можуть втрачати контекст react-dom під час перемикання, що й викликає Rendered fewer hooks than expected у стеку з useSyncExternalStore.
    2. А ще простіше: CardVisual вже є observer у звичайному DOM! Якщо передати selectedVisualMode та playerSize у PhysicsContent і BaseCharacter як звичайні пропси з CardVisual, PhysicsContent взагалі не потребує обгортки observer!
 */

interface PhysicsContentProps {
  rigidBodyRef: RefObject<RapierRigidBody | null>
  selectedVisualMode: GlobalStore['state']['selectedVisualMode']
}
const PhysicsContent = ({
  rigidBodyRef,
  selectedVisualMode
}: PhysicsContentProps) => {
  return (
    <>
      {selectedVisualMode === 'spring' && (
        <>
          <Tulip />
        </>
      )}
      {selectedVisualMode === 'winter' && (
        <>
          <ConeWithSpheres />
          <Snowfall playerRef={rigidBodyRef} />
          <Snowland />
          <TetrominoBox
            seedKey={String(getSearchCard() ?? 'cat-tetromino-default')}
            position={[4, 1, 110]}
            scale={0.3}
          />
        </>
      )}
      {selectedVisualMode === 'summer' && <Ocean />}
      {selectedVisualMode === 'autumn' && <Forest />}
    </>
  )
}

const getMenuHeight = (playerSize: PlayerSizeType[number]) => {
  const human = 2
  const bunny = 1.1
  const car = 1.1
  const sleigh = 2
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

const targetPos = new Vector3()
const forwardDir = new Vector3()
const playerQuat = new Quaternion()
const playerWorldPos = new Vector3()

export const SmoothFollowMenu = ({
  playerRef,
  isOpen,
  distance = 2.5,
  height = 1.0,
  children
}: {
  playerRef: RefObject<RapierRigidBody | null>
  isOpen: boolean
  distance?: number
  height?: number
  children: React.ReactNode
}) => {
  const menuGroupRef = useRef<Group>(null)

  useFrame((_, delta) => {
    if (!isOpen || !playerRef.current || !menuGroupRef.current) {
      return
    }

    // 1. Позиція гравця
    const {x, y, z} = playerRef.current.translation()
    playerWorldPos.set(x, y + height, z)

    // 2. Отримуємо обертання гравця з Rapier
    const rot = playerRef.current.rotation()
    playerQuat.set(rot.x, rot.y, rot.z, rot.w)

    // 3. Вектор погляду гравця (якщо до цього меню було зліва при (0, 0, 1),
    // то "вперед" для вашої моделі — це вісь X: спробуйте (1, 0, 0) або (-1, 0, 0))
    forwardDir.set(0, 1, 2).applyQuaternion(playerQuat).setY(0).normalize()

    // 4. Точка попереду обличчя гравця
    targetPos.copy(playerWorldPos).addScaledVector(forwardDir, distance)

    // 5. Плавне переміщення по колу навколо гравця при його повороті
    menuGroupRef.current.position.lerp(targetPos, 1 - Math.exp(-30 * delta))

    // 6. Повертаємо меню обличчям прямо на гравця
    menuGroupRef.current.lookAt(playerWorldPos)
  })

  if (!isOpen) {
    return null
  }

  return <group ref={menuGroupRef}>{children}</group>
}

export const DiegeticPlayerMenu = ({
  setPlayerSize
}: {
  setPlayerSize: (playerSize: PlayerSizeType[number]) => void
}) => {
  const setHuman = () => setPlayerSize('human')
  const setCar = () => setPlayerSize('car')
  const setBunny = () => setPlayerSize('bunny')
  const setSleigh = () => setPlayerSize('sleigh')
  return (
    <group>
      {/* Підкладка меню */}
      <RoundedBox args={[1.8, 1.8, 0.05]} radius={0.08} smoothness={4}>
        <meshStandardMaterial color="#111827" transparent opacity={0.85} />
      </RoundedBox>

      {/* Інтерактивна 3D-кнопка */}
      <Button3d text="Human" onClick={setHuman} position={[0, -0.6, 0]} />
      <Button3d text="RC Car" onClick={setCar} position={[0, 0.2, 0]} />
      <Button3d text="Bunny" onClick={setBunny} position={[0, -0.2, 0]} />
      <Button3d text="Sleigh" onClick={setSleigh} position={[0, 0.6, 0]} />
    </group>
  )
}

const Button3d = ({
  position,
  onClick,
  text
}: {
  onClick: () => void
  text: string
  position: [number, number, number]
}) => {
  const hover = useBoolean(false)
  const handler = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    onClick()
  }
  return (
    <group
      position={[position[+0], position[+1], position[+2]]}
      onPointerDown={handler}
      onPointerOver={hover.turnOn}
      onPointerOut={hover.turnOff}
    >
      <RoundedBox args={[1.3, 0.35, 0.04]} radius={0.05}>
        <meshStandardMaterial color={hover.value ? '#3b82f6' : '#1f2937'} />
      </RoundedBox>
      <Text fontSize={0.14} color="white" position={[0, 0, 0.03]}>
        {text}
      </Text>
    </group>
  )
}
