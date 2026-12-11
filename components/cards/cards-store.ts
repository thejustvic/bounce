import {SupabaseQuery} from '@/hooks/use-supabase-fetch'
import {createUseStore} from '@/utils/mobx-utils/create-use-store'
import {Util} from '@/utils/util'
import {makeAutoObservable, observable} from 'mobx'
import type {Card} from './types'

interface State {
  cards: SupabaseQuery<Card[]>
  searchValue: string
  idCardToDelete: string | null
}

export class CardsStore {
  state: State = {
    cards: {
      loading: false,
      data: null,
      error: null
    },
    searchValue: '',
    idCardToDelete: null
  }

  constructor() {
    makeAutoObservable(this, {
      state: observable.shallow
    })
  }

  clear = (): void => {
    this.state.cards = {
      loading: false,
      data: null,
      error: null
    }
    this.state.searchValue = ''
    this.state.idCardToDelete = null
  }

  setIdCardToDelete = (id: string | null) => {
    this.state.idCardToDelete = id
  }

  setCards(cards: State['cards']): void {
    const sorted = cards?.data
      ? cards.data.toSorted((a, b) =>
          a.position < b.position ? -1 : a.position > b.position ? 1 : 0
        )
      : null

    this.state.cards = {
      ...cards,
      data: sorted
    }
  }

  handleUpdate = (oldCard: Card, newCard: Card): void => {
    const cards = this.state.cards.data?.map(card => {
      if (card.id === oldCard.id) {
        return newCard
      }
      return card
    })

    if (cards) {
      this.setCards({
        ...this.state.cards,
        data: cards
      })
    }
  }

  handleInsert = (newCard: Card): void => {
    const currentData = this.state.cards.data
    if (!currentData) {
      return
    }
    // protection against duplication if the card has already been added optimistically
    if (currentData.some(card => card.id === newCard.id)) {
      return
    }
    this.setCards({
      ...this.state.cards,
      data: [...currentData, newCard]
    })
  }

  handleDelete = (oldCard: Partial<Card>): void => {
    const currentData = this.state.cards.data
    if (!oldCard.id || !currentData) {
      return
    }

    // if there is no card with such an ID in the current team, simply exit
    if (!currentData.some(card => card.id === oldCard.id)) {
      return
    }

    this.setCards({
      ...this.state.cards,
      data: currentData.filter(card => card.id !== oldCard.id)
    })
  }

  setSearchValue = (value: string): void => {
    this.state.searchValue = value
  }

  searchedCards = (): Card[] => {
    const cards = Util.clone(this.state.cards.data)
    if (!cards) {
      return []
    }
    return cards.filter(card => card.text.includes(this.state.searchValue))
  }

  getCard = (id: string): Card | undefined => {
    const card = this.state.cards.data?.find(card => card.id === id)
    return card ? Util.clone(card) : undefined
  }
}

const [CardsContext, useCardsStore] = createUseStore<CardsStore>()
export {CardsContext, useCardsStore}
