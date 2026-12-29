import tw from '@/components/common/tw-styled-components'
import {observer} from 'mobx-react-lite'
import {CardInfoShowData} from './card-info-show-data'
import {useCardInfoStore} from './card-info-store'

const TwUserImageWrapper = tw.div`
  flex
  flex-1
  gap-2
  items-center
  truncate
`

export const CardInfoCreator = () => {
  return <CardInfoShowData data={<CreatorData />} prefix={'creator'} />
}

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
