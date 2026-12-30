'use client'

import {useSetFocusAfterTransitionEnd} from '@/components/cards/modal-card/use-set-focus-after-transitionend'
import {CardVisualTab} from '@/components/common/drawer/drawer-tab-visual'
import {Modal} from '@/components/common/modal'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useBoolean} from '@/hooks/use-boolean'
import {useUpdateSearchParams} from '@/hooks/use-update-search-params'
import {getSearchParam} from '@/utils/nextjs-utils/getSearchParam'
import {observer} from 'mobx-react-lite'
import {useCallback, useEffect} from 'react'

export const ModalVisualTab = observer(() => {
  const [state, store] = useGlobalStore()
  const updateSearchParams = useUpdateSearchParams()
  const visualTab = getSearchParam('visual-tab')

  const goBack = useCallback(() => {
    if (visualTab) {
      void updateSearchParams('visual-tab')

      if (state.alwaysShowVisualTabFullscreen) {
        store.setTab('info')
      }
    }
  }, [
    visualTab,
    state.alwaysShowVisualTabFullscreen,
    updateSearchParams,
    store
  ])

  return (
    <Modal
      id="modal-visual-tab"
      open={Boolean(visualTab)}
      goBack={goBack}
      header={<Header />}
      body={Boolean(visualTab) && <VisualTab />}
      classNameModalBox="container flex flex-col h-[calc(100dvh-2rem)] max-h-[calc(100dvh-2rem)]! overflow-hidden"
      classNameBody="relative flex-1 min-h-0 w-full overflow-hidden"
    />
    // The min-h-0 class is critical for flex-1;
    // otherwise, <CardVisualTab /> — the 3D canvas — won't shrink in height
    // and will still stretch the container.
  )
})

const Header = observer(() => {
  const [globalState] = useGlobalStore()

  return <div className="capitalize">{globalState.selectedVisualMode}</div>
})

const VisualTab = observer(() => {
  const [state] = useGlobalStore()
  const transitionFinished = useBoolean(false)

  const visualTab = getSearchParam('visual-tab')

  useSetFocusAfterTransitionEnd(
    {id: 'dialog-modal-visual-tab', dep: visualTab},
    () => state.isVisualModalFromRightDrawerOpen && transitionFinished.turnOn(),
    () => {}
  )

  // loaded URL with modal-visual-tab parameter
  useEffect(() => {
    if (
      Boolean(visualTab) &&
      !transitionFinished.value &&
      !state.isVisualModalFromRightDrawerOpen
    ) {
      transitionFinished.turnOn()
    }
  }, [visualTab])

  return transitionFinished.value && <CardVisualTab />
})
