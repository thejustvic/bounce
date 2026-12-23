import {RapierRigidBody} from '@react-three/rapier'
import {observer} from 'mobx-react-lite'
import {RefObject, useRef} from 'react'
import {GlobalStore, useGlobalStore} from '../global-provider/global-store'
import {getSearchCard} from './get-search-card'
import {BaseCharacter} from './visual/ui/base-character'
import {BasicScene} from './visual/ui/base-scene'
import {Snowfall} from './visual/ui/base-snowfall'
import {ConeWithSpheres} from './visual/ui/cone'
import {Forest} from './visual/ui/forest'
import {Ocean} from './visual/ui/ocean'
import {Snowland} from './visual/ui/snowland'
import {TetrominoBox} from './visual/ui/tetromino/tetromino-box'
import {Tulip} from './visual/ui/tulip'

type Vector2 = {x: number; y: number}

export const CardVisual = observer(() => {
  const [globalState] = useGlobalStore()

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
      <BaseCharacter
        key={`${globalState.selectedVisualMode}-${globalState.playerSize}`}
        moveData={moveData}
        lookData={lookData}
        rigidBodyRef={rigidBodyRef}
      />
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
