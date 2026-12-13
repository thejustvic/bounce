import tw from '@/components/common/tw-styled-components'
import {Input} from '@/components/daisyui/input'
import {Tabs} from '@/components/daisyui/tabs'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {IconCircle, IconCircleCheck} from '@tabler/icons-react'
import {observer} from 'mobx-react-lite'
import {useId} from 'react'
import {useCardChecklistStore} from '../../card-checklist/card-checklist-store'
import {useCardHandlers} from '../../cards-handlers'
import {useCardsStore} from '../../cards-store'
import {getSearchCard} from '../../get-search-card'
import {GameModeType, PlayerSizeType, PlayerViewType} from '../../types'
import {pluralize} from '../../visual/utils/helpers'
import {CardInfoShowData} from '../card-info-show-data'
import {useCardInfoStore} from '../card-info-store'
import {ChooseColorData} from './visual-content'
import {useSetVisual} from './visual-content-autumn'

export const VisualContentSpring = observer(() => {
  const [globalState] = useGlobalStore()
  const [state] = useCardInfoStore()
  const {updateCardVisual} = useCardHandlers()
  const id = String(getSearchCard())
  const {setVisual} = useSetVisual()

  if (!state.card) {
    return null
  }

  const checked = globalState.selectedVisualMode === 'spring'

  return (
    <>
      <Tabs.Tab
        value="spring"
        onChange={({target: {value}}) => {
          void updateCardVisual(value, id)
          setVisual('spring')
        }}
        label="spring"
        groupName="tabs-visual"
        checked={checked}
        icon={checked ? IconCircleCheck : IconCircle}
      />
      <Tabs.TabContent className="p-2">
        <SpringContent />
      </Tabs.TabContent>
    </>
  )
})

const SpringContent = () => {
  return (
    <>
      <ChooseGameMode />
      <ChoosePlayerSize />
      <ChoosePlayerView />
      <ChooseTulipColor />
    </>
  )
}

const ChooseGameMode = observer(() => {
  const [state] = useCardsStore()
  return (
    <CardInfoShowData
      loading={state.cards.loading}
      error={state.cards.error?.message}
      data={<GameMode />}
      prefix={'game mode'}
      className="items-center"
    />
  )
})

interface IGameModes {
  key: GameModeType[number]
  name: string
}
const gameModes: IGameModes[] = [
  {key: 'none', name: 'not set'},
  {key: 'egg-collecting', name: 'find all Easter eggs'}
]

const GameMode = observer(() => {
  const [state, store] = useGlobalStore()
  return (
    <div className="flex flex-col flex-1 gap-1 mb-2">
      <TwWrapper>
        {gameModes.map(({key, name}) => {
          return (
            <TwRadio key={key} onClick={() => store.setGameMode(key)}>
              <div>{name}</div>
              <input
                type="radio"
                name="radio-game-mode"
                className="radio"
                checked={state?.gameMode === key}
                readOnly
              />
            </TwRadio>
          )
        })}
      </TwWrapper>
      {state?.gameMode === 'egg-collecting' && (
        <>
          <Range />
        </>
      )}
    </div>
  )
})

const Range = observer(() => {
  const id = String(getSearchCard())
  const [, cardChecklistStore] = useCardChecklistStore()
  const [state, store] = useGlobalStore()

  const checklistCount = cardChecklistStore.getAllCheckboxes(id)?.length

  const count = state.eggsTotalCount
  const min = 1
  const max = Number(checklistCount)
  const step = 1
  return (
    <div className="flex flex-col gap-1">
      <p>How many Easter eggs are behind the envelopes?</p>
      <Input
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={count}
        onChange={({currentTarget: {value}}) => {
          const val = Math.round(Number(value))
          store.setEggsTotalCount(val)
          store.setEggsLeftToCollect(val)
        }}
      />
      <p>
        {pluralize(count, 'Easter egg')} behind {pluralize(max, 'envelope')}
      </p>
    </div>
  )
})

export const ChoosePlayerSize = observer(() => {
  const [state] = useCardsStore()
  return (
    <CardInfoShowData
      loading={state.cards.loading}
      error={state.cards.error?.message}
      data={<PlayerSize />}
      prefix={'user size'}
      className="items-center"
    />
  )
})

export const ChoosePlayerView = observer(() => {
  const [state] = useCardsStore()
  return (
    <CardInfoShowData
      loading={state.cards.loading}
      error={state.cards.error?.message}
      data={<PlayerView />}
      prefix={'user view'}
      className="items-center"
    />
  )
})

const TwRadio = tw.div`
  flex
  gap-1
  items-center
  justify-between
  w-[100px]
  bg-base-200
  p-2
  rounded
  cursor-pointer
`

const TwWrapper = tw.div`
  flex
  flex-1
  gap-1
  flex-wrap
`

const playerSizes: PlayerSizeType = ['human', 'bunny', 'car', 'sleigh']

const PlayerSize = observer(() => {
  const [state, store] = useGlobalStore()
  const radioGroupName = useId()
  return (
    <div className="flex flex-col flex-1 gap-1 mb-2">
      <TwWrapper>
        {playerSizes.map(playerSize => {
          return (
            <TwRadio
              key={playerSize}
              onClick={() => store.setPlayerSize(playerSize)}
            >
              <div>{playerSize}</div>
              <input
                type="radio"
                name={`radio-player-size-${radioGroupName}`}
                className="radio"
                checked={state?.playerSize === playerSize}
                readOnly
              />
            </TwRadio>
          )
        })}
      </TwWrapper>
    </div>
  )
})

const playerViews: PlayerViewType = ['first', 'third']

const PlayerView = observer(() => {
  const [state, store] = useGlobalStore()
  const radioGroupName = useId()
  return (
    <div className="flex flex-col flex-1 gap-1 mb-2">
      <TwWrapper>
        {playerViews.map(playerView => {
          return (
            <TwRadio
              key={playerView}
              onClick={() => store.setPlayerView(playerView)}
            >
              <div>{playerView}</div>
              <input
                type="radio"
                name={`radio-player-view-${radioGroupName}`}
                className="radio"
                checked={state?.playerView === playerView}
                readOnly
              />
            </TwRadio>
          )
        })}
      </TwWrapper>
    </div>
  )
})

const ChooseTulipColor = observer(() => {
  const [state] = useCardsStore()

  return (
    <div className="flex mt-4 gap-2 flex-col">
      <CardInfoShowData
        loading={state.cards.loading}
        error={state.cards.error?.message}
        data={
          <ChooseColorData
            colorCompleted="tulip_color_completed"
            colorNotCompleted="tulip_color_not_completed"
          />
        }
        prefix={'tulip color'}
        className="items-center"
      />
      <CardInfoShowData
        loading={state.cards.loading}
        error={state.cards.error?.message}
        data={
          <ChooseColorData
            colorCompleted="tulip_plate_color_completed"
            colorNotCompleted="tulip_plate_color_not_completed"
          />
        }
        prefix={'envelope color'}
        className="items-center"
      />
      <CardInfoShowData
        loading={state.cards.loading}
        error={state.cards.error?.message}
        data={
          <ChooseColorData
            colorCompleted="tulip_plate_text_color_completed"
            colorNotCompleted="tulip_plate_text_color_not_completed"
          />
        }
        prefix={'color of text on envelope'}
        className="items-center"
      />
    </div>
  )
})
