import 'server-only'

import {Load} from '@ui/feedback/loader/load'
import {AllTabs} from '@ui/layout/drawer/drawer-tabs'
import {DrawerWrapper} from '@ui/layout/drawer/drawer-wrapper'

import {Suspense} from 'react'

export default async function CardsPage() {
  return (
    <Suspense fallback={<Load center />}>
      <DrawerWrapper>
        <AllTabs />
      </DrawerWrapper>
    </Suspense>
  )
}
