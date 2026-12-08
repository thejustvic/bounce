import {observer} from 'mobx-react-lite'
import {useCardsStore} from '../cards-store'
import {CardInfoShowData} from './card-info-show-data'
import {VisualContent} from './visual-content/visual-content'

export const CardInfoVisual = observer(() => {
  const [state] = useCardsStore()

  return (
    <CardInfoShowData
      loading={state.cards.loading}
      error={state.cards.error?.message}
      data={<VisualContent />}
      prefix={'visual'}
    />
  )
})
