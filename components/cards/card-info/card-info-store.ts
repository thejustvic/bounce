import {Card} from '@/components/cards/types'
import {createUseStore} from '@/utils/mobx-utils/create-use-store'
import {makeAutoObservable, observable} from 'mobx'

interface State {
  my: boolean | undefined
  card: Card | undefined
}

export class CardInfoStore {
  state: State = {
    my: undefined,
    card: undefined
  }

  constructor() {
    makeAutoObservable(this, {
      state: observable.shallow
    })
  }

  clear = (): void => {
    this.state.card = undefined
  }

  setCard = (card: State['card']): void => {
    this.state.card = card
  }

  setMy = (value: boolean | undefined): void => {
    this.state.my = value
  }
}

const [CardInfoStoreContext, useCardInfoStore] = createUseStore<CardInfoStore>()

export {CardInfoStoreContext, useCardInfoStore}
