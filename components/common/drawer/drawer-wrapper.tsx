'use client'

import {SimpleScrollbar} from '@/components/common/simple-scrollbar'
import {observer} from 'mobx-react-lite'
import dynamic from 'next/dynamic'
import {ReactNode} from 'react'
import tw from '../tw-styled-components'

const DrawerLeftClient = dynamic(
  () =>
    import('@/components/common/drawer/drawer-left').then(mod =>
      Promise.resolve(mod.DrawerLeft)
    ),
  {
    ssr: false
  }
)

const DrawerRightClient = dynamic(
  () =>
    import('@/components/common/drawer/drawer-right').then(mod =>
      Promise.resolve(mod.DrawerRight)
    ),
  {
    ssr: false
  }
)

interface Props {
  children: ReactNode
}

export const DrawerWrapper = observer(({children}: Props) => {
  return (
    <DrawerLeftClient>
      <DrawerRightClient>
        <SimpleScrollbar>{children}</SimpleScrollbar>
      </DrawerRightClient>
    </DrawerLeftClient>
  )
})

const TwDrawerContentWrapper = tw.div`

  h-full
`

// needed for fast width style change in inner component
export const DrawerContentWrapper = ({children}: React.PropsWithChildren) => {
  return <TwDrawerContentWrapper>{children}</TwDrawerContentWrapper>
}
