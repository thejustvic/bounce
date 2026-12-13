import {useCardChecklistStore} from '@/components/cards/card-checklist/card-checklist-store'
import {getSearchCard} from '@/components/cards/get-search-card'
import tw from '@/components/common/tw-styled-components'
import {Button} from '@/components/daisyui/button'
import {Form} from '@/components/daisyui/form'
import {Input} from '@/components/daisyui/input'
import {IconSend} from '@tabler/icons-react'
import {generateKeyBetween} from 'fractional-indexing'
import {observer} from 'mobx-react-lite'
import {useRef} from 'react'
import {useForm} from 'react-hook-form'
import {useCheckboxHandlers} from './checkbox-handlers'

interface FormInputs {
  q_99: string
}

const TwContainer = tw.div`
  fixed
  z-50
  py-[10px]
  px-[16px]
  transition-transform
  duration-100
  ease-out
  left-0
  bottom-0
  right-0
  shadow-sm
  bg-base-200
`

const TwWrapper = tw.div`
  relative
  shadow-sm
`

const TwInput = tw(Input)`
  pr-16
  w-full
  border-base-content/10
  focus:outline-none
  focus:border-primary/50
`

const TwButton = tw(Button)`
  absolute
  right-1
  top-1
`

export const InputGoogleStyle = observer(() => {
  const [, store] = useCardChecklistStore()
  const {insertCheckbox} = useCheckboxHandlers()
  const {
    register,
    handleSubmit,
    setValue,
    formState: {isSubmitting}
  } = useForm<FormInputs>()
  const cardId = getSearchCard()
  const lastGeneratedPosRef = useRef<string | null>(null)

  const onSubmit = async (data: FormInputs) => {
    const text = data.q_99.trim()
    if (!cardId || text.length === 0 || isSubmitting) {
      return
    }
    try {
      // 1. take ALL the card's checkboxes (including the completed ones)
      const allCheckboxes = store.getAllCheckboxes(cardId)
      const storeLastPos =
        allCheckboxes?.[allCheckboxes.length - 1]?.position ?? null

      // 2. compare with the last locally generated key (protection against rapid Enter key presses)
      const basePos =
        lastGeneratedPosRef.current &&
        (!storeLastPos || lastGeneratedPosRef.current > storeLastPos)
          ? lastGeneratedPosRef.current
          : storeLastPos

      const newPosition = generateKeyBetween(basePos, null)
      lastGeneratedPosRef.current = newPosition

      setValue('q_99', '')
      await insertCheckbox({title: text, cardId, newPosition})
    } catch (e) {
      setValue('q_99', (e as Error).message)
    }
  }

  return (
    <Form onSubmit={handleSubmit(onSubmit)} autoComplete="off">
      <TwContainer>
        <TwWrapper>
          <TwInput
            {...register('q_99', {required: true})}
            autoComplete="off"
            placeholder="type some stuff..."
            type="search"
            id="q_99"
          />
          <TwButton soft size="sm" type="submit" disabled={isSubmitting}>
            <IconSend />
          </TwButton>
        </TwWrapper>
      </TwContainer>
    </Form>
  )
})
