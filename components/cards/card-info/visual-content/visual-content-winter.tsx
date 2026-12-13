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

export const VisualContentWinter = observer(() => {
  const [globalState] = useGlobalStore()
  const [state] = useCardInfoStore()
  const {updateCardVisual} = useCardHandlers()
  const id = String(getSearchCard())
  const {setVisual} = useSetVisual()

  if (!state.card) {
    return null
  }

  const checked = globalState.selectedVisualMode === 'winter'

  return (
    <>
      <Tabs.Tab
        value="winter"
        onChange={({target: {value}}) => {
          void updateCardVisual(value, id)
          setVisual('winter')
        }}
        label="winter"
        groupName="tabs-visual"
        checked={checked}
        icon={checked ? IconCircleCheck : IconCircle}
      />
      <Tabs.TabContent className="p-2">
        <WinterContent />
      </Tabs.TabContent>
    </>
  )
})

const WinterContent = () => {
  return (
    <>
      <ChoosePlayerSize />
      <ChoosePlayerView />
      <ChooseBaubleColor />
    </>
  )
}

const ChooseBaubleColor = observer(() => {
  const [state] = useCardsStore()

  return (
    <div className="mt-4 flex flex-col gap-2">
      <CardInfoShowData
        loading={state.cards.loading}
        error={state.cards.error?.message}
        data={
          <ChooseColorData
            colorCompleted="bauble_color_completed"
            colorNotCompleted="bauble_color_not_completed"
          />
        }
        prefix={'bauble color'}
        className="items-center"
      />
      <CardInfoShowData
        loading={state.cards.loading}
        error={state.cards.error?.message}
        data={
          <ChooseColorData
            colorCompleted="bauble_text_color_completed"
            colorNotCompleted="bauble_text_color_not_completed"
          />
        }
        prefix={'color of text on bauble'}
        className="items-center"
      />
    </div>
  )
})
