import {getSearchCard} from '@/components/cards/get-search-card'
import {ChatBase} from '@/components/chat/chat'
import {ChatInput} from '@/components/chat/chat-input'
import tw from '@/components/common/tw-styled-components'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {minDrawerWidth} from '@/utils/const'
import {observer} from 'mobx-react-lite'
import {useEffect} from 'react'
import {isMobile} from 'react-device-detect'
import {CardsList} from '../cards/cards-list'
import {SimpleScrollbar} from './simple-scrollbar'

const gradient = `
  bg-linear-to-b
  from-blue-500/10
  via-blue-400/10
  via-blue-500/10
  via-yellow-500/10
  to-yellow-600/10
`

interface ITwMenu {
  $withGradient: boolean
}
export const TwMenu = tw.div<ITwMenu>`
  ${({$withGradient}) => ($withGradient ? gradient : 'bg-base-300/30')}
  text-base-content
  flex
  flex-col
  flex-nowrap
  h-full
`

export const DrawerCardsMenu = observer(() => {
  const [state, store] = useGlobalStore()

  useEffect(() => {
    if (isMobile) {
      return
    }
    if (state.leftDrawerWidth >= window.innerWidth) {
      store.setLeftDrawerWidth(minDrawerWidth)
    }
  }, [store, state.leftDrawerWidth])

  const menuClassName = [
    'h-full',
    isMobile
      ? state.leftDrawerOpen
        ? 'w-screen'
        : 'w-0 overflow-hidden'
      : 'w-full'
  ]
    .filter(Boolean)
    .join(' ')

  const menuStyle: React.CSSProperties = {
    width: isMobile
      ? undefined
      : state.leftDrawerOpen
        ? state.leftDrawerWidth
        : '150px'
  }

  return (
    <TwMenu $withGradient style={menuStyle} className={menuClassName}>
      <SimpleScrollbar>
        <CardsWrapper />
      </SimpleScrollbar>
    </TwMenu>
  )
})

const TwCardsWrapper = tw.div`
  relative
`

const TwChatBase = tw.div`
  flex
  flex-col
  justify-between
  flex-1
  gap-3
  pt-6
  h-full
  pb-16
`

const TwChatInput = tw.div`
  absolute
  bottom-0
  right-0
  left-0
`

export const CardsWrapper = () => {
  return (
    <TwCardsWrapper>
      <CardsList />
    </TwCardsWrapper>
  )
}

export const ChatWithInput = () => {
  const cardId = getSearchCard()
  return (
    <>
      <TwChatBase>
        <ChatBase />
      </TwChatBase>
      {cardId && (
        <TwChatInput>
          <ChatInput />
        </TwChatInput>
      )}
    </>
  )
}
