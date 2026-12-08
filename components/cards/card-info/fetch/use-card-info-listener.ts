import {CardInfoStore} from '@/components/cards/card-info/card-info-store'
import {Card, CardVisualType} from '@/components/cards/types'
import {GlobalStore} from '@/components/global-provider/global-store'
import {SupabaseContext} from '@/utils/supabase-utils/supabase-provider'
import {useEffect} from 'react'
import {CardsStore} from '../../cards-store'

interface CardProps {
  cardId: Card['id']
  cardsStore: CardsStore
  cardInfoStore: CardInfoStore
  globalStore: GlobalStore
  user: SupabaseContext['user']
  setVisual: (visual: CardVisualType[number]) => void
}

export const useCardInfoListener = ({
  cardId,
  cardsStore,
  cardInfoStore,
  user,
  setVisual
}: CardProps): void => {
  useEffect(() => {
    const card = cardsStore.getCard(cardId)

    const authorId = card?.author_id

    cardInfoStore.setCard(card)

    if (user && authorId) {
      cardInfoStore.setMy(user.id === authorId)
    }

    // set visual config
    setVisual((card?.selected_visual as CardVisualType[number]) ?? 'winter')
  }, [cardId, user, cardsStore.state.cards])

  useEffect(() => {
    return () => cardInfoStore.clear()
  }, [cardInfoStore])
}
