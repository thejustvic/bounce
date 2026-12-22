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
  const [, store] = useGlobalStore()

  const setVisual = useCallback(
    (selectedVisual: CardVisualType[number]) => {
      switch (selectedVisual) {
        case 'spring': {
          store.setSelectedVisualMode('spring')
          store.setPlayerSize('bunny')
          break
        }
        case 'summer': {
          store.setSelectedVisualMode('summer')
          store.setPlayerSize('car')
          store.setPlayerView('third')
          break
        }
        case 'autumn': {
          store.setSelectedVisualMode('autumn')
          store.setPlayerSize('human')
          break
        }
        case 'winter': {
          store.setSelectedVisualMode('winter')
          store.setPlayerSize('bunny')
          break
        }
      }
    },
    [store]
  )

  return {
    setVisual
  }
}

export const VisualContentAutumn = observer(() => {
  const [globalState] = useGlobalStore()
  const [state] = useCardInfoStore()
  const {updateCardVisual} = useCardHandlers()
  const id = String(getSearchCard())
  const {setVisual} = useSetVisual()

  if (!state.card) {
    return null
  }

  const checked = globalState.selectedVisualMode === 'autumn'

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
