import {CardChecklistProgress} from '@/components/cards/card-checklist/card-checklist-progress'
import {useCardChecklistStore} from '@/components/cards/card-checklist/card-checklist-store'
import {InputGoogleStyle} from '@/components/cards/card-checklist/checklist/checkbox/input-google-style'
import {Checklist} from '@/components/cards/card-checklist/checklist/checklist'
import {CheckAllCheckboxes} from '@/components/cards/cards'
import {getSearchCard} from '@/components/cards/get-search-card'
import tw from '@/components/common/tw-styled-components'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {Tab} from '@/components/global-provider/types'
import {Loader} from '@ui/feedback/loader'
import {Tabs} from '@ui/primitives/tabs'
import {observer} from 'mobx-react-lite'
import {TwTab} from './drawer-tabs'

export const DrawerTabChecklist = observer(() => {
  const [state, store] = useGlobalStore()
  const active = state.tab === 'checklist'
  return (
    <>
      <TwTab
        value="checklist"
        onChange={e => store.setTab(e.target.value as Tab)}
        label="Checklist"
        groupName="right_drawer"
        checked={active}
      />
      <ChecklistTabContent />
    </>
  )
})

const TwChecklistProgress = tw.div`
  flex
  gap-3
  py-4
  px-3
  h-full
  bg-primary/8
`

const TwError = tw.p`
  w-full
  text-xs
  text-center
  text-error
`

const TwErrorWrapper = tw.div`
  p-2
  bg-info-content
  rounded-xl
`

const TwCardBodyWrapper = tw.div`
  h-[calc(100dvh-104px)]
`

const ChecklistTabContent = observer(() => {
  const [state, store] = useCardChecklistStore()
  const id = String(getSearchCard())

  return (
    <Tabs.TabContent>
      {state.checklists.loading ? (
        <TwCardBodyWrapper>
          <div className="grid place-items-center h-full">
            <Loader className="h-36 w-36" />
          </div>
        </TwCardBodyWrapper>
      ) : (
        <>
          {state.checklists.error && (
            <TwErrorWrapper>
              <TwError>{state.checklists.error.message}</TwError>
            </TwErrorWrapper>
          )}
          <div className="shadow-sm">
            {store.getAllCheckboxes(id)?.length ? (
              <TwChecklistProgress>
                <CheckAllCheckboxes />
                <CardChecklistProgress id={id} />
              </TwChecklistProgress>
            ) : null}
          </div>
          <Checklist />
          <InputGoogleStyle />
        </>
      )}
    </Tabs.TabContent>
  )
})
