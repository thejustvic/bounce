/* eslint-disable max-lines */
/* eslint-disable max-lines-per-function */
import {Checkbox} from '@/components/cards/card-checklist/types'
import {ArrUtil} from '@/utils/arr-util'
import {Cone} from '@react-three/drei'
import {useFrame} from '@react-three/fiber'
import {easing} from 'maath'
import {observer} from 'mobx-react-lite'
import {Dispatch, SetStateAction, useEffect, useRef, useState} from 'react'
import {Group} from 'three'

import {useCardChecklistStore} from '@/components/cards/card-checklist/card-checklist-store'
import {
  CardInfoStore,
  useCardInfoStore
} from '@/components/cards/card-info/card-info-store'
import {getSearchCard} from '@/components/cards/get-search-card'
import {Card} from '@/components/cards/types'
import {TreeModel} from '../components/tree-model'
import {
  createSeededRandom,
  hashStringToSeed,
  seededRandomRange
} from '../utils/helpers'
import {BaseSphere} from './base-sphere'

type Position = [number, number, number]

/**
 * helper function to calculate distance between two 3d points
 */
const distanceBetweenPoints = (p1: Position, p2: Position): number => {
  const dx = p1[0] - p2[0]
  const dy = p1[1] - p2[1]
  const dz = p1[2] - p2[2]
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

interface SphereData {
  position: Position
  theta: number
}

/**
 *  generates deterministic non-overlapping points on the cone's surface
 */
const generateNonOverlappingPoints = ({
  numberOfSpheres: count,
  coneRadius,
  coneHeight,
  minRequiredDistance: minDistance,
  seedKey = 'default-cone-seed'
}: {
  numberOfSpheres: number
  coneRadius: number
  coneHeight: number
  minRequiredDistance: number
  seedKey?: string
}): SphereData[] => {
  const random = createSeededRandom(hashStringToSeed(seedKey))
  const points: SphereData[] = []
  const maxAttemptsPerPoint = 1000
  let attempts = 0

  while (points.length < count && attempts < count * maxAttemptsPerPoint) {
    attempts++

    const topThreshold = 0.01
    const h_frac = (1 - Math.sqrt(random())) * (1 - topThreshold)
    const theta = seededRandomRange(random, 0, Math.PI * 2)
    const sphereY = -coneHeight / 2 + h_frac * coneHeight
    const currentRadius = coneRadius * (1 - h_frac)
    const sphereX = currentRadius * Math.cos(theta)
    const sphereZ = currentRadius * Math.sin(theta)
    const candidatePoint: Position = [sphereX, sphereY, sphereZ]

    let isOverlapping = false
    for (const existingPoint of points) {
      if (
        distanceBetweenPoints(candidatePoint, existingPoint.position) <
        minDistance
      ) {
        isOverlapping = true
        break
      }
    }

    if (!isOverlapping) {
      points.push({position: candidatePoint, theta})
      attempts = 0
    }
  }

  return points
}

const getBaseConstant = (checklist: Checkbox[] | undefined) => {
  const referenceCount = 15
  const scaleFactor = Math.sqrt(
    Math.max(referenceCount, checklist?.length ?? 0) / referenceCount
  )

  const treeGroundY = 0
  const baseTreeScale = 0.15
  const dynamicTreeScale = baseTreeScale * scaleFactor
  const scaleTreeDiff = dynamicTreeScale - baseTreeScale
  const dynamicTreeY = treeGroundY - scaleTreeDiff

  const coneGroundY = 0.7
  const baseConeHeight = 2.5
  const baseConeRadius = 1
  const coneHeight = baseConeHeight * scaleFactor
  const coneRadius = baseConeRadius * scaleFactor
  // Since the cone object grows from the center, raise its center by half the height
  const dynamicConeY = coneGroundY + scaleTreeDiff + coneHeight / 2

  const sphereRadius = 0.15
  const minRequiredDistance = sphereRadius * 3

  return {
    referenceCount,
    scaleFactor,
    treeGroundY,
    baseTreeScale,
    dynamicTreeScale,
    scaleTreeDiff,
    dynamicTreeY,
    coneGroundY,
    baseConeHeight,
    baseConeRadius,
    coneHeight,
    coneRadius,
    dynamicConeY,
    sphereRadius,
    minRequiredDistance
  }
}

const useMainSequence = ({
  updateShouldShrink,
  updateSpherePositions,
  updateCardData,
  cardData,
  checklist,
  card,
  coneRadius,
  coneHeight,
  minRequiredDistance
}: {
  updateShouldShrink: Dispatch<SetStateAction<boolean>>
  updateSpherePositions: Dispatch<SetStateAction<SphereData[]>>
  updateCardData: Dispatch<SetStateAction<CardDataProps>>
  cardData: CardDataProps
  checklist: Checkbox[] | undefined
  card: Card | undefined
  coneRadius: number
  coneHeight: number
  minRequiredDistance: number
}) => {
  useEffect(() => {
    if (!cardData) {
      return
    }
    let isCancelled = false

    const runSequence = async () => {
      const notEqualButSameLength =
        ArrUtil.areListsNotEqual(checklist ?? [], cardData.checklist ?? []) &&
        checklist?.length === cardData.checklist?.length
      if (!notEqualButSameLength) {
        //shrink spheres
        updateShouldShrink(true)
        //wait
        await new Promise(res => setTimeout(res, 500))
        if (isCancelled) {
          return
        }
      }
      //updates
      updateCardData({
        card: card,
        checklist: checklist
      })
      if (!notEqualButSameLength) {
        const newData = generateNonOverlappingPoints({
          numberOfSpheres: checklist?.length ?? 0,
          coneRadius,
          coneHeight,
          minRequiredDistance,
          // same seed for all players in this game
          seedKey: `${card?.id ?? 'tree'}-${checklist?.length ?? 0}`
        })
        updateSpherePositions(newData)
        //grow spheres
        updateShouldShrink(false)
      }
    }
    void runSequence()

    return () => {
      isCancelled = true
    }
  }, [card, checklist, coneRadius, coneHeight, minRequiredDistance])
}

interface CardDataProps {
  card: Card | undefined
  checklist: Checkbox[] | undefined
}

export const ConeWithSpheres = observer(() => {
  const id = String(getSearchCard())
  const [, cardChecklistStore] = useCardChecklistStore()
  const [cardInfoState] = useCardInfoStore()

  const checklist = cardChecklistStore.getAllCheckboxes(id)
  const card = cardInfoState.card

  const treeRef = useRef<Group>(null)
  const [spherePositions, updateSpherePositions] = useState<SphereData[]>([])
  const [shouldShrink, updateShouldShrink] = useState(false)
  const [cardData, updateCardData] = useState<CardDataProps>({
    card: card,
    checklist: checklist
  })

  const {
    treeGroundY,
    baseTreeScale,
    dynamicTreeScale,
    dynamicTreeY,
    coneHeight,
    coneRadius,
    dynamicConeY,
    sphereRadius,
    minRequiredDistance
  } = getBaseConstant(checklist)

  useMainSequence({
    updateShouldShrink,
    updateSpherePositions,
    updateCardData,
    cardData,
    checklist,
    card,
    coneRadius,
    coneHeight,
    minRequiredDistance
  })

  useFrame((_state, delta) => {
    if (treeRef.current) {
      easing.damp3(
        treeRef.current.scale,
        [dynamicTreeScale, dynamicTreeScale, dynamicTreeScale],
        0.25,
        delta
      )
      easing.damp(treeRef.current.position, 'y', dynamicTreeY, 0.25, delta)
    }
  })

  return (
    <>
      <group position={[0, dynamicConeY, 114]}>
        <Cone args={[coneRadius, coneHeight, 32] as const}>
          {/* change opacity to see the cone */}
          <meshStandardMaterial color="hotpink" transparent opacity={0} />
        </Cone>
        <Spheres
          radius={sphereRadius}
          cardData={cardData.card}
          spherePositions={spherePositions}
          checklist={cardData.checklist}
          shouldShrink={shouldShrink}
        />
      </group>
      <group
        ref={treeRef}
        position={[0, treeGroundY, 114]}
        scale={baseTreeScale}
      >
        <TreeModel />
      </group>
    </>
  )
})

const Spheres = ({
  radius,
  cardData,
  shouldShrink,
  spherePositions,
  checklist
}: {
  radius: number
  cardData: CardInfoStore['state']['card']
  shouldShrink: boolean
  spherePositions: SphereData[]
  checklist: Checkbox[] | undefined
}) => {
  const sphereBgColorCompleted = cardData?.bauble_color_completed ?? '#00ff00'
  const sphereBgColorNotCompleted =
    cardData?.bauble_color_not_completed ?? '#ff0000'

  const sphereTextColorCompleted =
    cardData?.bauble_text_color_completed ?? '#ffffff'
  const sphereTextColorNotCompleted =
    cardData?.bauble_text_color_not_completed ?? '#ffffff'

  return spherePositions.map((data, index) => {
    const {position, theta} = data
    const offsetX = theta / (2 * Math.PI)

    const checkbox = checklist?.[index]
    const isCompleted = checkbox?.is_completed
    const text = checkbox?.title ?? ''

    return (
      <BaseSphere
        key={index}
        radius={radius}
        shouldShrink={shouldShrink}
        position={position}
        text={text}
        checkbox={checkbox}
        sphereColor={
          isCompleted ? sphereBgColorCompleted : sphereBgColorNotCompleted
        }
        textColor={
          isCompleted ? sphereTextColorCompleted : sphereTextColorNotCompleted
        }
        textOffsetX={offsetX}
      />
    )
  })
}
