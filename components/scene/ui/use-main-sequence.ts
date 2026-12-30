import {Checkbox} from '@/components/cards/card-checklist/types'
import {Card} from '@/components/cards/types'
import {ArrUtil} from '@/utils/arr-util'
import {Dispatch, SetStateAction, useEffect} from 'react'
import {
  generateNonOverlappingPoints,
  Point,
  PositionType
} from '../utils/helpers'

export const useMainSequence = ({
  updatePositions,
  updateShouldShrink,
  updateCardData,
  calcPositions,
  checklist,
  cardData,
  card,
  minRequiredDistance,
  fieldRadius
}: {
  card: Card | undefined
  checklist: Checkbox[] | undefined
  minRequiredDistance: number
  fieldRadius: number
  updatePositions: Dispatch<SetStateAction<PositionType[]>>
  updateShouldShrink: Dispatch<SetStateAction<boolean>>
  cardData: {
    card: Card | undefined
    checklist: Checkbox[] | undefined
  }
  updateCardData: Dispatch<
    SetStateAction<{
      card: Card | undefined
      checklist: Checkbox[] | undefined
    }>
  >
  calcPositions: (newData: Point[]) => PositionType[]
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
        //shrink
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
          numberOfItems: checklist?.length ?? 0,
          fieldRadius,
          minRequiredDistance,
          seedKey: `${card?.id ?? 'card'}-${checklist?.length ?? 0}`
        })
        const positions = calcPositions(newData)
        updatePositions(positions)
        //grow
        updateShouldShrink(false)
      }
    }
    void runSequence()

    return () => {
      isCancelled = true
    }
  }, [card, checklist, fieldRadius, minRequiredDistance])
}
