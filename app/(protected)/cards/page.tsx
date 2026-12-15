import 'server-only'

import {AllTabs} from '@/components/common/drawer/drawer-tabs'
import {DrawerWrapper} from '@/components/common/drawer/drawer-wrapper'
import {Load} from '@/components/common/load'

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
