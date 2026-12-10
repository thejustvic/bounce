import 'server-only'

import {AllTabs} from '@/components/common/drawer/drawer-tabs'
import {DrawerWrapper} from '@/components/common/drawer/drawer-wrapper'
import {Load} from '@/components/common/load'
import {Navbar} from '@/components/common/navbar/navbar'
import {Suspense} from 'react'

export default async function CardsPage() {
  return (
    <Suspense fallback={<Load center />}>
      <Navbar />
      <DrawerWrapper>
        <AllTabs />
      </DrawerWrapper>
    </Suspense>
  )
}
