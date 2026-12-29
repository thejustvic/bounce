import {getSearchCard} from '@/components/cards/get-search-card'
import {Loader} from '@/components/common/loader'
import {SimpleScrollbar} from '@/components/common/simple-scrollbar'
import tw from '@/components/common/tw-styled-components'
import {Menu} from '@/components/daisyui/menu'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useSupabase} from '@/utils/supabase-utils/supabase-provider'
import {observer} from 'mobx-react-lite'
import {useCardsStore} from '../cards-store'
import {CardInfoCover} from './card-info-cover'
import {CardInfoCreator} from './card-info-creator'
import {useCardInfoStore} from './card-info-store'
import {CardInfoText} from './card-info-text'
import {CardInfoTime} from './card-info-time'
import {CardInfoVisual} from './card-info-visual'
import {useCardInfoListener} from './fetch/use-card-info-listener'
import {useSetVisual} from './visual-content/visual-content-autumn'

const TwMenu = tw(Menu)`
  flex-nowrap
  relative
  w-full
  h-full
  p-3
`

const TwCardInfoBodyWrapper = tw.div`
  h-[calc(100dvh-104px)]
`

const TwCardInfoWrapper = tw.div`
  flex
  flex-col
  gap-2
`

const TwError = tw.p`
  w-full
  text-xs
  text-center
  text-error
`

const TwErrorWrapper = tw.div`
  p-2
  my-4
  bg-info-content
  rounded-xl
`

export const TwLoading = tw(Loader)`
  p-0
  flex
  items-start
  w-36
  h-36
`

const TwLoadingWrapper = tw.div`
  grid
  place-items-center
  h-full
`

export const CardInfo = observer(() => {
  const {user} = useSupabase()
  const [cardsState, cardsStore] = useCardsStore()
  const [, cardInfoStore] = useCardInfoStore()
  const [, globalStore] = useGlobalStore()
  const {setVisual} = useSetVisual()
  const cardId = String(getSearchCard())

  useCardInfoListener({
    cardId,
    cardsStore,
    cardInfoStore,
    globalStore,
    user,
    setVisual
  })

  return (
    <TwCardInfoBodyWrapper>
      <TwMenu>
        {cardsState.cards.loading ? (
          <TwLoadingWrapper>
            <TwLoading />
          </TwLoadingWrapper>
        ) : (
          <>
            {cardsState.cards.error?.message && (
              <TwErrorWrapper>
                <TwError>{cardsState.cards.error?.message}</TwError>
              </TwErrorWrapper>
            )}
            <SimpleScrollbar>
              <TwCardInfoWrapper>
                <CardInfoCreator />
                <CardInfoTime />
                <CardInfoText />
                <CardInfoCover />
                <CardInfoVisual />
              </TwCardInfoWrapper>
            </SimpleScrollbar>
          </>
        )}
      </TwMenu>
    </TwCardInfoBodyWrapper>
  )
})
