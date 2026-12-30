/* eslint-disable max-lines-per-function */
/* eslint-disable max-lines */
import {useCardChecklistStore} from '@/components/cards/card-checklist/card-checklist-store'
import {Checkbox} from '@/components/cards/card-checklist/types'
import {useCardInfoStore} from '@/components/cards/card-info/card-info-store'
import {getSearchCard} from '@/components/cards/get-search-card'
import {Card, PlayerSizeType} from '@/components/cards/types'
import tw from '@/components/common/tw-styled-components'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {Html} from '@react-three/drei'
import {useFrame} from '@react-three/fiber'
import {CuboidCollider, RigidBody} from '@react-three/rapier'
import {useMainSequence} from '@scene/core/use-main-sequence'
import {easing} from 'maath'
import {observer} from 'mobx-react-lite'
import {Suspense, useMemo, useRef, useState} from 'react'
import {Group} from 'three'
import {LawnInstances} from '../components/lawn-instances'
import {TulipInstances} from '../components/tulip-instances'
import {Point, PositionType} from '../utils/helpers'

const getLawnPosition = (fieldRadius: number) => {
  const positions: PositionType[] = []
  const squareSize = 20 - 0.25 // -0.25 for a little overlap each other

  const gridSteps = Math.ceil((fieldRadius * 2) / squareSize)
  const offset = (gridSteps * squareSize) / 2

  for (let i = 0; i <= gridSteps; i++) {
    for (let j = 0; j <= gridSteps; j++) {
      positions.push([i * squareSize - offset, 0, j * squareSize - offset])
    }
  }

  return positions
}

const calcPositions = (newData: Point[]) => {
  const positions: PositionType[] = []

  newData.forEach(point => {
    positions.push([point.x, -1.3, point.z])
  })
  return positions
}

const getBaseConstants = (checklist: Checkbox[] | undefined) => {
  const baseRadius = 10
  const referenceCount = 4
  const scaleFactor = Math.sqrt(
    Math.max(referenceCount, checklist?.length ?? 0) / referenceCount
  )
  const fieldRadius = baseRadius * scaleFactor

  const tulipRadius = 3
  const minRequiredDistance = tulipRadius * 2

  return {
    baseRadius,
    referenceCount,
    scaleFactor,
    fieldRadius,
    minRequiredDistance
  }
}

interface CardDataProps {
  card: Card | undefined
  checklist: Checkbox[] | undefined
}

export interface PositionsProps {
  position: PositionType
  text: string
  color: string
  plateColor: string
  plateTextColor: string
}

export const Tulip = observer(() => {
  const id = String(getSearchCard())
  const [globalState] = useGlobalStore()
  const [, cardChecklistStore] = useCardChecklistStore()
  const [cardInfoState] = useCardInfoStore()

  const playerSize = globalState.playerSize
  const checklist = cardChecklistStore.getAllCheckboxes(id)
  const card = cardInfoState.card
  const eggsCount = globalState.eggsTotalCount

  const fieldRef = useRef<Group>(null)
  const {fieldRadius, minRequiredDistance} = getBaseConstants(checklist)
  const [positions, updatePositions] = useState<PositionType[]>([])
  const [shouldShrink, updateShouldShrink] = useState(false)
  const [cardData, updateCardData] = useState<CardDataProps>({
    card: card,
    checklist: checklist
  })
  const scale = useMemo(() => getScale(playerSize), [playerSize])
  const lawnPositions = useMemo(
    () => getLawnPosition(fieldRadius + 10), // make it by 10 units bigger
    [fieldRadius]
  )
  useMainSequence({
    updatePositions,
    updateShouldShrink,
    updateCardData,
    calcPositions,
    checklist,
    cardData,
    card,
    minRequiredDistance,
    fieldRadius
  })
  useFrame((_state, delta) => {
    if (fieldRef.current === null) {
      return
    }
    const targetScale = shouldShrink ? 0.5 : 1
    easing.damp3(
      fieldRef.current.scale,
      [targetScale, targetScale, targetScale],
      0.25,
      delta
    )
  })
  return (
    <group scale={scale} position={[0, 0, 120]}>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[500, 0.5, 500]} position={[0, -0.5, 0]} />
      </RigidBody>
      <group ref={fieldRef}>
        <LawnInstances positions={lawnPositions} />
      </group>
      <Suspense fallback={<LoadingTulips />}>
        <TulipInstances
          checklist={cardData.checklist}
          positions={positions}
          shouldShrink={shouldShrink}
          card={cardData.card}
          eggsCount={eggsCount}
        />
      </Suspense>
    </group>
  )
})

const TwWrapper = tw.div`
  text-2xl
  text-white
  bold
  -ml-14
  pb-10
  truncate
`

const LoadingTulips = () => {
  return (
    <Html>
      <TwWrapper>loading tulips...</TwWrapper>
    </Html>
  )
}

const getScale = (playerSize: PlayerSizeType[number]) => {
  const human = 0.2
  const bunny = 0.6
  const car = 0.6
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
    default: {
      return human
    }
  }
}
