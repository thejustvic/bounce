import {Tabs} from '@/components/daisyui/tabs'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {IconCircle, IconCircleCheck} from '@tabler/icons-react'
import {observer} from 'mobx-react-lite'
import {useCardHandlers} from '../../cards-handlers'
import {useCardsStore} from '../../cards-store'
import {getSearchCard} from '../../get-search-card'
import {CardInfoShowData} from '../card-info-show-data'
import {useCardInfoStore} from '../card-info-store'
import {ChooseColorData} from './visual-content'
import {useSetVisual} from './visual-content-autumn'
import {ChoosePlayerSize, ChoosePlayerView} from './visual-content-spring'

export const VisualContentSummer = observer(() => {
  const [globalState] = useGlobalStore()
  const [state] = useCardInfoStore()
  const {updateCardVisual} = useCardHandlers()
  const id = String(getSearchCard())
  const {setVisual} = useSetVisual()

  if (!state.card) {
    return null
  }

  const checked = globalState.selectedVisualMode === 'summer'

  return (
    <>
      <Tabs.Tab
        value="summer"
        onChange={({target: {value}}) => {
          void updateCardVisual(value, id)
          setVisual('summer')
        }}
        label="summer"
        groupName="tabs-visual"
        checked={checked}
        icon={checked ? IconCircleCheck : IconCircle}
      />
      <Tabs.TabContent className="p-2">
        <SummerContent />
      </Tabs.TabContent>
    </>
  )
})

const SummerContent = observer(() => {
  return (
    <>
      <ChoosePlayerSize />
      <ChoosePlayerView />
      <ChooseJellyfishColor />
    </>
  )
})

const ChooseJellyfishColor = observer(() => {
  const [state] = useCardsStore()

  return (
    <div className="mt-4 flex flex-col gap-2">
      <CardInfoShowData
        loading={state.cards.loading}
        error={state.cards.error?.message}
        data={
          <ChooseColorData
            colorCompleted="jellyfish_color_completed"
            colorNotCompleted="jellyfish_color_not_completed"
          />
        }
        prefix={'jellyfish color'}
        className="items-center"
      />
    </div>
  )
})
