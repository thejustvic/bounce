import {getSearchCard} from '@/components/cards/get-search-card'
import {ChatBase} from '@/components/chat/chat'
import {ChatInput} from '@/components/chat/chat-input'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useRightDrawerOpenState} from '@/hooks/use-drawer-open-state'
import {minDrawerWidth} from '@/utils/const'
import {useSupabase} from '@/utils/supabase-utils/supabase-provider'
import {Drawer} from '@ui/primitives/drawer'
import {observer} from 'mobx-react-lite'
import {PropsWithChildren, useEffect} from 'react'
import {isMobile} from 'react-device-detect'
import {TwMenu} from './drawer-menu'

import tw from '@/components/common/tw-styled-components'
import {DrawerContentWrapper} from './drawer-wrapper'

export const DrawerRight = observer(({children}: PropsWithChildren) => {
  useRightDrawerOpenState()
  const [state, store] = useGlobalStore()
  const {user} = useSupabase()

  // disable swipe
  // const {handleRightSwipe, handleLeftSwipe} = useSwipeableHandlers()
  // const rightSwipeHandlers = useSwipeable({
  //   onSwipedRight: handleRightSwipe,
  //   onSwipedLeft: handleLeftSwipe
  // })

  const rightDrawerOpen = () => {
    if (user) {
      if (state.drawerOpenByHover) {
        return true
      }
      if (!state.drawerOpenByHover) {
        return state.rightDrawerOpen
      } else {
        return false
      }
    } else {
      return false
    }
  }

  return (
    <Drawer
      id="right-drawer"
      end
      open={rightDrawerOpen()}
      mobile={state.drawerOpenByHover}
      side={user && <RightDrawerSide />}
      onClickOverlay={store.setRightDrawerClosed}
      // {...rightSwipeHandlers} // disable swipe
    >
      {children}
    </Drawer>
  )
})

const RightDrawerSide = () => {
  return (
    <DrawerContentWrapper>
      <ChatComponent />
    </DrawerContentWrapper>
  )
}

const TwChatWrapper = tw.div`
  h-full
  border
  border-y-0
  border-base-300/50
  bg-base-300/30
`

const ChatComponent = observer(() => {
  const [state, store] = useGlobalStore()

  useEffect(() => {
    if (isMobile) {
      return
    }
    if (state.rightDrawerWidth >= window.innerWidth) {
      store.setRightDrawerWidth(minDrawerWidth)
    }
  }, [state.rightDrawerWidth, store])

  return (
    <TwChatWrapper style={isMobile ? {} : {width: state.rightDrawerWidth}}>
      <TwMenu $withGradient>
        <ChatWithInput />
      </TwMenu>
    </TwChatWrapper>
  )
})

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

interface Handlers {
  handleRightSwipe: () => void
  handleLeftSwipe: () => void
}

export const useSwipeableHandlers = (): Handlers => {
  const [state, store] = useGlobalStore()

  const handleRightSwipe = () => {
    switch (state.tab) {
      case 'info': {
        store.setRightDrawerClosed()
        return
      }
      case 'checklist': {
        store.setTab('info')
        return
      }
      case 'chat': {
        store.setTab('checklist')
        return
      }
      case 'visual': {
        store.setTab('chat')
        return
      }
    }
  }

  const handleLeftSwipe = () => {
    switch (state.tab) {
      case 'info': {
        store.setTab('checklist')
        return
      }
      case 'checklist': {
        store.setTab('chat')
        return
      }
      case 'chat': {
        store.setTab('visual')
        return
      }
    }
  }

  return {
    handleRightSwipe,
    handleLeftSwipe
  }
}
