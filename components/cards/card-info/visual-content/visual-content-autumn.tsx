import {Tabs} from '@/components/daisyui/tabs'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {IconCircle, IconCircleCheck} from '@tabler/icons-react'
import {observer} from 'mobx-react-lite'
import {useCallback} from 'react'
import {useCardHandlers} from '../../cards-handlers'
import {getSearchCard} from '../../get-search-card'
import {CardVisualType} from '../../types'
import {useCardInfoStore} from '../card-info-store'
import {ChoosePlayerSize, ChoosePlayerView} from './visual-content-spring'

export const useSetVisual = () => {
  const [, globalStore] = useGlobalStore()

  const setVisual = useCallback(
    (selectedVisual: CardVisualType[number]) => {
      switch (selectedVisual) {
        case 'spring': {
          globalStore.setSelectedVisualMode('spring')
          globalStore.setPlayerSize('bunny')
          globalStore.setPlayerView('third')
          break
        }
        case 'summer': {
          globalStore.setSelectedVisualMode('summer')
          globalStore.setPlayerSize('car')
          globalStore.setPlayerView('third')
          break
        }
        case 'autumn': {
          globalStore.setSelectedVisualMode('autumn')
          globalStore.setPlayerSize('human')
          globalStore.setPlayerView('third')
          break
        }
        case 'winter': {
          globalStore.setSelectedVisualMode('winter')
          globalStore.setPlayerSize('human')
          globalStore.setPlayerView('third')
          break
        }
      }
    },
    [globalStore]
  )

  return {
    setVisual
  }
}

export const VisualContentAutumn = observer(() => {
  const [{selectedVisualMode}] = useGlobalStore()
  const [state] = useCardInfoStore()
  const {updateCardVisual} = useCardHandlers()
  const id = String(getSearchCard())
  const {setVisual} = useSetVisual()

  if (!state.card) {
    return null
  }

  const checked = selectedVisualMode === 'autumn'

  return (
    <>
      <Tabs.Tab
        value="autumn"
        onChange={({target: {value}}) => {
          void updateCardVisual(value, id)
          setVisual('autumn')
        }}
        label="autumn"
        groupName="tabs-visual"
        checked={checked}
        icon={checked ? IconCircleCheck : IconCircle}
      />
      <Tabs.TabContent className="p-2">
        <AutumnContent />
      </Tabs.TabContent>
    </>
  )
})

const AutumnContent = observer(() => {
  return (
    <>
      <ChoosePlayerSize />
      <ChoosePlayerView />
    </>
  )
})
