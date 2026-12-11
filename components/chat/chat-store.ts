import {SupabaseQuery} from '@/hooks/use-supabase-fetch'
import {Tables} from '@/utils/database.types'
import {createUseStore} from '@/utils/mobx-utils/create-use-store'
import {Util} from '@/utils/util'
import {makeAutoObservable, observable} from 'mobx'
import {Message, Profile} from './types'

interface State {
  chat: SupabaseQuery<Message[]>
  usersWhoReacted: SupabaseQuery<Profile[]>
  isNeedToUpdateScroll: boolean
}

export class ChatStore {
  state: State = {
    chat: {
      loading: false,
      data: null,
      error: null
    },
    usersWhoReacted: {
      loading: false,
      data: null,
      error: null
    },
    isNeedToUpdateScroll: false
  }

  constructor() {
    makeAutoObservable(this, {
      state: observable.shallow
    })
  }

  clear = (): void => {
    this.state.chat = {
      loading: false,
      data: null,
      error: null
    }
    this.state.usersWhoReacted = {
      loading: false,
      data: null,
      error: null
    }
    this.state.isNeedToUpdateScroll = false
  }

  setIsNeedToUpdateScroll(value: boolean): void {
    this.state.isNeedToUpdateScroll = value
  }

  setChat(chat: State['chat']): void {
    if (!this.state.chat.data) {
      this.setIsNeedToUpdateScroll(true)
    }
    this.state.chat = chat
  }

  setUsersWhoReacted(users: State['usersWhoReacted']): void {
    this.state.usersWhoReacted = users
  }

  handleUpdate = (
    oldMessage: Tables<'messages'>,
    newMessage: Tables<'messages'>
  ): void => {
    const formattedMessage = Util.castMessageReactions(newMessage)

    const messages = this.state.chat.data?.map(message =>
      message.id === oldMessage.id ? formattedMessage : message
    )

    if (messages) {
      this.setChat({
        ...this.state.chat,
        data: messages
      })
    }
  }

  handleInsert = (newMessage: Tables<'messages'>): void => {
    const currentData = this.state.chat.data
    if (!currentData || currentData.some(msg => msg.id === newMessage.id)) {
      return
    }

    const formattedMessage = Util.castMessageReactions(newMessage)

    this.setChat({
      ...this.state.chat,
      data: [...currentData, formattedMessage]
    })
    this.setIsNeedToUpdateScroll(true)
  }

  handleDelete = (oldMessage: Partial<Tables<'messages'>>): void => {
    const currentData = this.state.chat.data
    if (!oldMessage.id || !currentData) {
      return
    }

    // if the message is not from this card, do not touch the store
    if (!currentData.some(message => message.id === oldMessage.id)) {
      return
    }

    this.setChat({
      ...this.state.chat,
      data: currentData.filter(message => message.id !== oldMessage.id)
    })
  }
}

const [ChatContext, useChatStore] = createUseStore<ChatStore>()
export {ChatContext, useChatStore}
