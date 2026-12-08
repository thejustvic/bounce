import {format} from 'date-fns'
import {observer} from 'mobx-react-lite'
import {useCardsStore} from '../cards-store'
import {CardInfoShowData} from './card-info-show-data'
import {useCardInfoStore} from './card-info-store'

export const CardInfoTime = observer(() => {
  const [state] = useCardsStore()

  return (
    <CardInfoShowData
      loading={state.cards.loading}
      error={state.cards.error?.message}
      data={<TimeData />}
      prefix={'time'}
    />
  )
})

const TimeData = observer(() => {
  const [state] = useCardInfoStore()

  if (!state.card) {
    return null
  }

  const time = state.card.created_at

  const timeDistance = format(new Date(time), 'hh:mm:ss, PPPP')

  return <div className="flex flex-1">{timeDistance}</div>
})
