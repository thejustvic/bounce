import {CardChecklistProgress} from '@/components/cards/card-checklist/card-checklist-progress'
import tw from '@/components/common/tw-styled-components'
import {Button, ButtonProps} from '@/components/daisyui/button'
import {Card as CardUI} from '@/components/daisyui/card'
import {useBoolean} from '@/hooks/use-boolean'
import {useUpdateSearchParams} from '@/hooks/use-update-search-params'
import {DraggableAttributes} from '@dnd-kit/core'
import {SyntheticListenerMap} from '@dnd-kit/core/dist/hooks/utilities'
import {observer} from 'mobx-react-lite'
import {useGlobalStore} from '../../global-provider/global-store'
import {useSetVisual} from '../card-info/visual-content/visual-content-autumn'
import {Card as CardType, CardVisualType} from '../types'
import {CardActionButtons} from './card-action-buttons'

interface ITwWrapper {
  $isDragging: boolean
}
const TwWrapper = tw.div<ITwWrapper>`
  flex
  flex-1
  flex-col
  justify-between
  gap-1
  ${({$isDragging}) => $isDragging && 'cursor-grabbing'}
`

const TwCardTitle = tw(CardUI.Title)`
  flex
  justify-between
`

const TwCardActions = tw(CardUI.Actions)`
  justify-between
  flex
  flex-nowrap
`

export const TwCardText = tw.div`
  text-base-content/50
  line-clamp-3
  drop-shadow-xl/25
  self-start
  wrap-break-words
  wrap-anywhere
`

interface CardProps {
  my?: boolean
  card: CardType
  remove: () => void
  dragListeners: SyntheticListenerMap | undefined
  dragAttributes?: DraggableAttributes
}
export const CardBody = observer(
  ({my, card, remove, dragListeners, dragAttributes}: CardProps) => {
    const [state] = useGlobalStore()
    const updateSearchParams = useUpdateSearchParams()
    const hovered = useBoolean(false)

    const onClickHandler = async () => {
      await updateSearchParams('card', card.id)
    }

    return (
      <TwWrapper
        $isDragging={Boolean(state.draggingCard)}
        onMouseOver={() => {
          if (!hovered.value) {
            hovered.turnOn()
          }
        }}
        onMouseLeave={hovered.turnOff}
      >
        {state.leftDrawerOpen ? (
          <>
            <TwCardTitle>
              <TwCardText>{card.text}</TwCardText>
              {my && (
                <CardActionButtons
                  isDragging={Boolean(state.draggingCard)}
                  hovered={hovered.value}
                  remove={remove}
                  dragListeners={dragListeners}
                  dragAttributes={dragAttributes}
                />
              )}
            </TwCardTitle>
            <TwCardActions>
              <Button
                soft
                color="primary"
                className="flex-1 items-center"
                onClick={onClickHandler}
              >
                <CardChecklistProgress id={card.id} />
              </Button>
              <VisualButton card={card} />
            </TwCardActions>
          </>
        ) : (
          <>
            <TwCardTitle className="text-sm">
              <TwCardText>{card.text}</TwCardText>
              {my && (
                <CardActionButtons
                  isDragging={Boolean(state.draggingCard)}
                  hovered={hovered.value}
                  remove={remove}
                  dragListeners={dragListeners}
                  dragAttributes={dragAttributes}
                />
              )}
            </TwCardTitle>
            <TwCardActions>
              <Button
                soft
                size="sm"
                color="primary"
                className="flex-1 p-1 max-w-[60px] w-full self-end"
                onClick={onClickHandler}
              >
                <CardChecklistProgress id={card.id} />
              </Button>
              <VisualButton card={card} size="sm" />
            </TwCardActions>
          </>
        )}
      </TwWrapper>
    )
  }
)

interface VisualButtonProps extends ButtonProps {
  card: CardType
}

const TwButton = tw(Button)`
  transition-all
  duration-300
  hover:-translate-y-1.5
  hover:shadow-x
`

const VISUAL_CONFIG: Record<
  CardVisualType[number],
  {className: string; emoji: string}
> = {
  spring: {
    className: 'bg-emerald-500/20 border-emerald-500/30',
    emoji: '🌷'
  },
  summer: {
    className: 'bg-rose-500/20 border-rose-500/30',
    emoji: '🏎️'
  },
  autumn: {
    className: 'bg-orange-500/20 border-orange-500/30',
    emoji: '🍂'
  },
  winter: {
    className: 'bg-sky-500/20 border-sky-500/30',
    emoji: '🎄'
  }
}

const VisualButton = observer(({card, size}: VisualButtonProps) => {
  const [, store] = useGlobalStore()
  const updateSearchParams = useUpdateSearchParams()
  const {setVisual} = useSetVisual()

  const currentVisual =
    (card?.selected_visual as CardVisualType[number]) ?? 'winter'
  const {className, emoji} = VISUAL_CONFIG[currentVisual]

  const onClickHandler = async () => {
    await updateSearchParams('card', card.id)
    setVisual(currentVisual)
    store.setTab('visual')
  }

  return (
    <TwButton
      shape="circle"
      size={size}
      className={className}
      onClick={onClickHandler}
    >
      {emoji}
    </TwButton>
  )
})
