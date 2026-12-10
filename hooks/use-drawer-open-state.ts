import {getSearchCard} from '@/components/cards/get-search-card'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useEffect} from 'react'
import {useMousePosition} from './use-mouse-position'

export const useRightDrawerOpenState = (): void => {
  const {x} = useMousePosition()
  const [state, store] = useGlobalStore()
  const cardId = getSearchCard()

  useEffect(() => {
    if (x === null) {
      return
    }
    if (!state.showRightMenuOnHover) {
      return
    }
    if (
      !state.rightDrawerOpen &&
      !state.drawerOpenByHover &&
      cardId &&
      Number(x) < 10
    ) {
      store.setRightDrawerOpen(true)
    }
    if (
      state.rightDrawerOpen &&
      state.drawerOpenByHover &&
      Number(x) > state.rightDrawerWidth + 40
    ) {
      store.setRightDrawerClosed(false)
    }
  }, [x])
}

export const useLeftDrawerOpenState = (): void => {
  const [, store] = useGlobalStore()
  const cardId = getSearchCard()
  useEffect(() => {
    if (cardId) {
      store.setLastCardId(cardId)
    }
  }, [cardId, store])

  useEffect(() => {
    if (cardId) {
      store.setLastCardId(cardId)
    }
  }, [cardId, store])
}
