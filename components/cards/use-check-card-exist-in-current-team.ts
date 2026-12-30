import {useCardsStore} from '@/components/cards/cards-store'
import {getSearchCard} from '@/components/cards/get-search-card'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useTeamStore} from '@/components/team/team-store'
import {useUpdateSearchParams} from '@/hooks/use-update-search-params'
import {useEffect} from 'react'

export const useCheckCardExistInCurrentTeam = (): void => {
  const [teamState] = useTeamStore()
  const [cardState] = useCardsStore()
  const [globalState] = useGlobalStore()
  const updateSearchParams = useUpdateSearchParams()
  const cardId = getSearchCard()

  const cards = cardState.cards.data
  const loading = cardState.cards.loading
  const currentTeamId = teamState.currentTeamId
  const lastCardId = globalState.lastCardId

  useEffect(() => {
    // 1. waiting for the cards to finish loading and for the team to be available
    if (loading || !cards || !currentTeamId) {
      return
    }

    // 2. if cards from another team are still loaded in the store, we wait
    if (cards.length > 0 && cards[0].team_id !== currentTeamId) {
      return
    }

    // 3. if the team has no cards, remove the parameter from the URL
    if (cards.length === 0) {
      if (cardId) {
        void updateSearchParams('card')
      }
      return
    }

    // 4. if the current `cardId` from the URL is among the cards of THIS team, everything is fine—we leave the URL as is
    if (cardId && cards.some(c => c.id === cardId)) {
      return
    }

    // 5. search for `lastCardId` ONLY among the cards of the current team
    const validLastCard = lastCardId && cards.find(c => c.id === lastCardId)
    const targetCardId = validLastCard ? validLastCard.id : cards[0].id

    // protection against repeated calls with the same ID
    if (cardId !== targetCardId) {
      void updateSearchParams('card', targetCardId)
    }
  }, [cards, loading, currentTeamId, cardId, lastCardId, updateSearchParams])
}
