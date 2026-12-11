'use client'

import {DragDrawerSide} from '@/components/common/drag-drawer-side/drag-drawer-side'
import tw from '@/components/common/tw-styled-components'
import {Tabs} from '@/components/daisyui/tabs'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useResize} from '@/hooks/use-resize'
import {minDrawerWidth, minMainPanelWidth} from '@/utils/const'
import {observer} from 'mobx-react-lite'
import {useEffect} from 'react'
import {isMobile} from 'react-device-detect'
import {ChatWithInput, TwMenu} from '../drawer-menu'
import {DrawerTabChat} from './drawer-tab-chat'
import {DrawerTabChecklist} from './drawer-tab-checklist'
import {DrawerTabInfo} from './drawer-tab-info'
import {DrawerTabVisual} from './drawer-tab-visual'

const TwTabsWrapper = tw.div`
  h-full
  border
  border-y-0
  border-base-300/50
  bg-base-300/30
`

export const TabsComponent = observer(() => {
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
    <TwTabsWrapper style={isMobile ? {} : {width: state.rightDrawerWidth}}>
      <TwMenu $withGradient>
        <ChatWithInput />
      </TwMenu>
    </TwTabsWrapper>
  )
})

const useAdjustingDrawerWidth = (mainPanelWidth: number) => {
  const [globalState, globalStore] = useGlobalStore()
  useEffect(() => {
    // wait until the data is restored from localStorage and the real width of the navbar is measured
    if (
      isMobile ||
      !globalState.isHydrated ||
      !mainPanelWidth ||
      mainPanelWidth <= 0
    ) {
      return
    }

    globalStore.setMainPanelWidth(mainPanelWidth)

    const threshold = minMainPanelWidth - 100
    if (mainPanelWidth >= threshold) {
      return
    }

    const gap = threshold - mainPanelWidth
    const {rightDrawerWidth, leftDrawerWidth} = globalState

    // calculate how many pixels the right panel can actually output.
    const availableRightReduction = Math.max(
      0,
      rightDrawerWidth - minDrawerWidth
    )
    const actualRightReduction = Math.min(gap, availableRightReduction)

    if (actualRightReduction > 0) {
      globalStore.setRightDrawerWidth(rightDrawerWidth - actualRightReduction)
    }

    // calculate the remaining deficit that the right panel could not cover
    const remainingGap = gap - actualRightReduction

    // if there is still some space left, shrink the left panel (but not less than minDrawerWidth)
    if (remainingGap > 0) {
      const newLeftWidth = Math.max(
        minDrawerWidth,
        leftDrawerWidth - remainingGap
      )
      if (newLeftWidth !== leftDrawerWidth) {
        globalStore.setLeftDrawerWidth(newLeftWidth)
      }
    }
  }, [mainPanelWidth, isMobile, globalState.isHydrated])
}

export const AllTabs = observer(() => {
  const [state] = useGlobalStore()

  const {ref, width: mainPanelWidth} = useResize()
  useAdjustingDrawerWidth(mainPanelWidth)

  return (
    <div
      ref={ref}
      className={
        state.leftDrawerOpen && isMobile
          ? 'hidden'
          : !state.leftDrawerOpen && isMobile
            ? 'w-full h-full'
            : 'w-full h-full'
      }
    >
      <Tabs className="flex py-0 justify-between rounded-none">
        {state.leftDrawerOpen && <DragDrawerSide drawer="left" />}
        <DrawerTabInfo />
        <DrawerTabVisual />
        {isMobile && <DrawerTabChat />}
        <DrawerTabChecklist />
        {state.rightDrawerOpen && <DragDrawerSide drawer="right" />}
      </Tabs>
    </div>
  )
})

export const TwTab = tw(Tabs.Tab)`
  flex
  flex-1
`
