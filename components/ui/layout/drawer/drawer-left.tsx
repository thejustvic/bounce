import {useGlobalStore} from '@/components/global-provider/global-store'
import {useSupabase} from '@/utils/supabase-utils/supabase-provider'
import {DrawerCardsMenu} from '@ui/layout/drawer/drawer-menu'
import {DrawerContentWrapper} from '@ui/layout/drawer/drawer-wrapper'
import {useLeftDrawerOpenState} from '@ui/layout/drawer/use-drawer-open-state'
import {Drawer} from '@ui/primitives/drawer'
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
