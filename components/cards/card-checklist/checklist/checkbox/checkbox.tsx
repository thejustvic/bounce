import {CheckboxEdit} from '@/components/cards/card-checklist/checklist/checkbox/checkbox-edit'
import {useCheckboxHandlers} from '@/components/cards/card-checklist/checklist/checkbox/checkbox-handlers'
import {
  CheckboxContext,
  CheckboxStore,
  useCheckboxStore
} from '@/components/cards/card-checklist/checklist/checkbox/checkbox-store'
import {Checkbox} from '@/components/cards/card-checklist/checklist/types'
import tw from '@/components/common/tw-styled-components'
import {Button} from '@/components/daisyui/button'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {DraggableAttributes} from '@dnd-kit/core'
import {SyntheticListenerMap} from '@dnd-kit/core/dist/hooks/utilities'
import {IconGripVertical} from '@tabler/icons-react'
import {observer} from 'mobx-react-lite'
import {PropsWithChildren, useState} from 'react'
import {twJoin} from 'tailwind-merge'

const TwWrapper = tw.div`
  flex
  items-center
  gap-3
  py-1
  px-3
  rounded-box
  hover:bg-accent/20
`

interface ITwTitleWrap {
  $isEmpty: boolean
}
const TwTitleWrap = tw.div<ITwTitleWrap>`
  flex
  flex-1
  min-w-0
  ${({$isEmpty}) => $isEmpty && 'h-6'}
`

const TwTitle = tw.span`
  wrap-break-words
  wrap-anywhere
  text-base-content/60
  leading-normal
`

const TwUnsavedTitle = tw.div`
  text-accent
  text-xs
  m-2
  px-10
`
export interface CheckboxProps extends PropsWithChildren {
  checkbox: Checkbox
  dragListeners?: SyntheticListenerMap | undefined
  dragAttributes?: DraggableAttributes
}
const CheckboxBase = observer((props: CheckboxProps) => {
  const {
    checkbox: {id, title, is_completed},
    dragListeners,
    dragAttributes
  } = props
  const [globalState] = useGlobalStore()
  const [state, store] = useCheckboxStore()

  const {updateCheckboxIsCompleted} = useCheckboxHandlers()

  if (state.editing) {
    return <CheckboxEdit {...props} />
  }

  return (
    <>
      <TwWrapper>
        <input
          type="checkbox"
          checked={is_completed}
          className="checkbox"
          onChange={() => updateCheckboxIsCompleted(!is_completed, id)}
        />
        <TwTitleWrap $isEmpty={title.length === 0} onClick={store.startEditing}>
          <TwTitle>{title}</TwTitle>
        </TwTitleWrap>
        {!is_completed && (
          <DragCheckboxButton
            isDragging={Boolean(globalState.draggingCheckbox)}
            dragListeners={dragListeners}
            dragAttributes={dragAttributes}
          />
        )}
      </TwWrapper>
      {state.unsavedTitle && (
        <TwUnsavedTitle>
          You didn't save last changes.{' '}
          <span className="link" onClick={store.startEditing}>
            See changes
          </span>{' '}
          or{' '}
          <span className="link" onClick={store.cancelEditing}>
            Discard
          </span>
          ?
        </TwUnsavedTitle>
      )}
    </>
  )
})

interface DragCheckboxButtonProps {
  isDragging?: boolean
  dragAttributes?: DraggableAttributes
  dragListeners: SyntheticListenerMap | undefined
}

const DragCheckboxButton = ({
  isDragging,
  dragAttributes,
  dragListeners
}: DragCheckboxButtonProps) => {
  return (
    <Button
      {...dragAttributes}
      {...dragListeners}
      soft
      shape="square"
      size="sm"
      className={twJoin(isDragging && 'cursor-grabbing')}
    >
      <IconGripVertical size={14} />
    </Button>
  )
}

export const CheckboxComponent = (props: CheckboxProps) => {
  const [store] = useState(() => new CheckboxStore())

  return (
    <CheckboxContext.Provider value={store}>
      <CheckboxBase {...props} />
    </CheckboxContext.Provider>
  )
}
