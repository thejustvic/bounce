import tw from '@/components/common/tw-styled-components'
import {observer} from 'mobx-react-lite'
import {useCardsStore} from '../cards-store'
import {CardInfoShowData} from './card-info-show-data'
import {useCardInfoStore} from './card-info-store'

const TwUserImageWrapper = tw.div`
  flex
  flex-1
  gap-2
  items-center
  truncate
`

export const CardInfoCreator = observer(() => {
  const [store] = useCardsStore()

  return (
    <CardInfoShowData
      loading={store.cards.loading}
      error={store.cards.error?.message}
      data={<CreatorData />}
      prefix={'creator'}
    />
  )
})

const CreatorData = observer(() => {
  const [state] = useCardInfoStore()

  if (!state.card) {
    return null
  }

  return (
    <TwUserImageWrapper>
      <div className="truncate">{state.card.author_email}</div>
    </TwUserImageWrapper>
  )
})
