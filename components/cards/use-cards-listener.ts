import {TeamStore, useTeamStore} from '@/components/team/team-store'
import {useSupabaseFetch} from '@/hooks/use-supabase-fetch'
import {useUpdateSearchParams} from '@/hooks/use-update-search-params'
import {SupabaseContext} from '@/utils/supabase-utils/supabase-provider'
import {useCallback, useEffect} from 'react'
import {GlobalStore, useGlobalStore} from '../global-provider/global-store'
import {CardsStore, useCardsStore} from './cards-store'
import {getSearchCard} from './get-search-card'
import type {Card} from './types'

// Fetch cards for a given team
const getMyCards = (
  supabase: SupabaseContext['supabase'],
  currentTeamId: string
) => {
  if (!currentTeamId) {
    throw new Error('Current team ID is required!')
  }

  return supabase
    .from('cards')
    .select()
    .eq('team_id', currentTeamId)
    .order('position', {ascending: true})
}

export const useCheckCardExistInCurrentTeam = (): void => {
  const [teamState] = useTeamStore()
  const [cardState] = useCardsStore()
  const [globalState] = useGlobalStore()
  const updateSearchParams = useUpdateSearchParams()
  const cardId = getSearchCard()

  const cards = cardState.cards?.data
  const loading = cardState.cards?.loading

  useEffect(() => {
    // 1. do not touch the URL while cards are still loading or the store has not been initialized
    if (loading || !cards || !teamState.currentTeamId) {
      return
    }

    // 2. check whether the loaded cards belong to the current team
    // (protection against a stale list of cards when switching teams quickly)
    const isStoreSyncedWithTeam =
      cards.length === 0 || cards[0].team_id === teamState.currentTeamId
    if (!isStoreSyncedWithTeam) {
      return
    }

    // 3. if the team has no cards — clear the URL
    if (cards.length === 0) {
      if (cardId) {
        void updateSearchParams('card')
      }
      return
    }

    // 4. if the current cardId is in the store's current list — everything is fine, exit
    if (cardId && cards.some(c => c.id === cardId)) {
      return
    }

    // 5. if cardId is missing or belongs to a different team, select lastCardId (if it exists within this team) or the first card
    const validLastCard =
      globalState.lastCardId && cards.find(c => c.id === globalState.lastCardId)

    void updateSearchParams(
      'card',
      validLastCard ? validLastCard.id : cards[0].id
    )
  }, [
    cards,
    loading,
    cardId,
    teamState.currentTeamId,
    globalState.lastCardId,
    updateSearchParams
  ])
}

// Reusable Supabase Listener Hook
const useSupabaseListener = (
  supabase: SupabaseContext['supabase'],
  currentTeamId: string | null,
  store: CardsStore
): void => {
  useEffect(() => {
    if (!currentTeamId) {
      return
    }

    const channel = supabase
      .channel('cards')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'cards',
          filter: `team_id=eq.${currentTeamId}`
        },
        payload => store.handleInsert(payload.new as Card)
      )
      .on(
        'postgres_changes',
        {event: 'DELETE', schema: 'public', table: 'cards'},
        payload => store.handleDelete(payload.old as Card)
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'cards',
          filter: `team_id=eq.${currentTeamId}`
        },
        payload => store.handleUpdate(payload.old as Card, payload.new as Card)
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
      store.clear()
    }
  }, [currentTeamId])
}

// Fetch cards and listen for updates
export const useCardsListener = ({
  user,
  supabase,
  store,
  teamState,
  lastCardId
}: {
  user: SupabaseContext['user']
  supabase: SupabaseContext['supabase']
  store: CardsStore
  teamState: TeamStore['state']
  lastCardId: GlobalStore['state']['lastCardId']
}): void => {
  const cardId = getSearchCard()
  const updateSearchParams = useUpdateSearchParams()

  const currentTeamId = teamState.currentTeamId
  const fetchCards = useCallback(() => {
    if (!user) {
      return null
    }
    if (!currentTeamId) {
      return null
    }
    return getMyCards(supabase, currentTeamId)
  }, [user, supabase, currentTeamId])

  const {data, loading, error} = useSupabaseFetch(fetchCards, [currentTeamId])

  useEffect(() => {
    store.setCards({loading, data, error})
  }, [store, data, loading, error])

  useEffect(() => {
    // waiting for the current team's cards to actually load
    if (loading || !data) {
      return
    }

    // if the team has no cards at all, remove the parameter from the URL
    if (data.length === 0) {
      if (cardId) {
        void updateSearchParams('card')
      }
      return
    }

    // check whether the current cardId from the URL belongs to the cards of THIS team
    const isCurrentCardValid = cardId && data.some(card => card.id === cardId)
    if (isCurrentCardValid) {
      return
    }

    // if the current card is invalid or missing, we look for `lastCardId` among the cards of THIS team
    const validLastCard =
      lastCardId && data.find(card => card.id === lastCardId)

    if (validLastCard) {
      void updateSearchParams('card', validLastCard.id)
    } else {
      // otherwise, we are guaranteed to take the team's first card
      void updateSearchParams('card', data[0].id)
    }
  }, [data, loading, cardId, lastCardId, updateSearchParams])

  useSupabaseListener(supabase, currentTeamId, store)
}
