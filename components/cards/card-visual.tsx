import {RapierRigidBody} from '@react-three/rapier'
import {observer} from 'mobx-react-lite'
import {RefObject, useRef} from 'react'
import {useGlobalStore} from '../global-provider/global-store'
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
      <PhysicsContent rigidBodyRef={rigidBodyRef} />
      <BaseCharacter
        key={`${globalState.selectedVisualMode}-${globalState.playerSize}`}
        moveData={moveData}
        lookData={lookData}
        rigidBodyRef={rigidBodyRef}
      />
    </BasicScene>
  )
})

interface PhysicsContentProps {
  rigidBodyRef: RefObject<RapierRigidBody | null>
}
const PhysicsContent = observer(({rigidBodyRef}: PhysicsContentProps) => {
  const [globalState] = useGlobalStore()

  return (
    <>
      {globalState.selectedVisualMode === 'spring' && (
        <>
          <Tulip />
        </>
      )}
      {globalState.selectedVisualMode === 'winter' && (
        <>
          <ConeWithSpheres />
          <Snowfall playerRef={rigidBodyRef} />
          <Snowland />
          <TetrominoBox
            seedKey={String(getSearchCard() ?? 'cat-tetromino-default')}
            position={[-10, 1, 120]}
            scale={0.3}
          />
        </>
      )}
      {globalState.selectedVisualMode === 'summer' && <Ocean />}
      {globalState.selectedVisualMode === 'autumn' && <Forest />}
    </>
  )
})
