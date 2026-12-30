import {getSearchCard} from '@/components/cards/get-search-card'
import tw from '@/components/common/tw-styled-components'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {Tab} from '@/components/global-provider/types'
import {useGlobalKeyDown} from '@/hooks/use-global-key-down'
import {canvasContainerClasses} from '@scene/core/base-scene'
import {Tabs} from '@ui/primitives/tabs'

import {observer} from 'mobx-react-lite'
import dynamic from 'next/dynamic'
import {useEffect} from 'react'

import {useOpenVisualModal} from '@scene/hud/above-canvas-buttons'
import {Loader} from '@ui/feedback/loader'
import {TwTab} from './drawer-tabs'

const CardVisual = dynamic(
  () => import('@/components/cards/card-visual').then(mod => mod.CardVisual),
  {ssr: false, loading: () => <CardVisualLoader />}
)

const TwLoader = tw.div`
  flex
  justify-center
  w-full
  items-center
  h-[calc(100dvh-70px)]
  text-violet-400
`

const CardVisualLoader = () => (
  <TwLoader>
    <Loader />
  </TwLoader>
)

const TwSeeModal = tw.div`
  grid
  place-items-center
`

export const DrawerTabVisual = observer(() => {
  const [state, store] = useGlobalStore()
  const {isVisible, openVisualModal} = useOpenVisualModal()
  const active = state.tab === 'visual'

  // if the 'Visual' tab becomes active, the toggle is enabled, and the modal is not yet open, an effect is triggered that automatically opens it in full-screen mode
  useEffect(() => {
    if (active && state.alwaysShowVisualTabFullscreen && !isVisible) {
      openVisualModal()
    }
  }, [active, state.alwaysShowVisualTabFullscreen, isVisible, openVisualModal])

  return (
    <>
      <TwTab
        value="visual"
        onChange={e => store.setTab(e.target.value as Tab)}
        label="Visual"
        groupName="right_drawer"
        checked={active}
      />
      {isVisible ? (
        <TwSeeModal className={canvasContainerClasses}>see modal</TwSeeModal>
      ) : (
        active && !isVisible && <VisualTabContent />
      )}
    </>
  )
})

const VisualTabContent = () => {
  return (
    <Tabs.TabContent>
      <div className="flex relative">
        <CardVisualTab />
      </div>
    </Tabs.TabContent>
  )
}

export const CardVisualTab = observer(() => {
  usePersonViewToggle()

  return <CardVisual />
})

const usePersonViewToggle = () => {
  const id = String(getSearchCard())
  const [globalState, globalStore] = useGlobalStore()
  useGlobalKeyDown({
    handlers: {
      anyKey: e => {
        if (e.code === 'KeyV') {
          if (globalState.is3DSceneLocked) {
            return
          }
          globalStore.setPlayerView(
            globalState.playerView === 'first' ? 'third' : 'first'
          )
        }
        if (e.code === 'KeyB') {
          if (globalState.is3DSceneLocked) {
            return
          }
          globalStore.setPlayerAutoCenterCamera(
            (globalState.playerAutoCenterCamera =
              !globalState.playerAutoCenterCamera)
          )
        }
        if (e.code === 'KeyN') {
          if (globalState.is3DSceneLocked) {
            return
          }
          globalStore.setDiegeticPlayerMenu(
            (globalState.diegeticPlayerMenu = !globalState.diegeticPlayerMenu)
          )
        }
      }
    },
    id,
    active: Boolean(id)
  })
}
