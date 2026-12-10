import {DrawerCardsMenu} from '@/components/common/drawer-menu'
import {DrawerContentWrapper} from '@/components/common/drawer/drawer-wrapper'
import {Drawer} from '@/components/daisyui/drawer'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useLeftDrawerOpenState} from '@/hooks/use-drawer-open-state'
import {useSupabase} from '@/utils/supabase-utils/supabase-provider'
import {observer} from 'mobx-react-lite'
import {PropsWithChildren} from 'react'

export const DrawerLeft = observer(({children}: PropsWithChildren) => {
  useLeftDrawerOpenState()
  const [, store] = useGlobalStore()
  const {user} = useSupabase()

  const onLeftDrawerClickOverlay = () => {
    store.setLeftDrawerClosed()
  }

  // disable swipe
  // const leftSwipeHandlers = useSwipeable({
  //   onSwipedLeft: () => store.setLeftDrawerClosed()
  // })

  return (
    <Drawer
      id="left-drawer"
      open
      side={user && <LeftDrawerSide />}
      onClickOverlay={onLeftDrawerClickOverlay}
      // {...leftSwipeHandlers} // disable swipe
    >
      {children}
    </Drawer>
  )
})

const LeftDrawerSide = () => {
  return (
    <DrawerContentWrapper>
      <DrawerCardsMenu />
    </DrawerContentWrapper>
  )
}
