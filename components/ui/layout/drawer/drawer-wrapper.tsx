'use client'

import tw from '@/components/common/tw-styled-components'
import {observer} from 'mobx-react-lite'
import dynamic from 'next/dynamic'
import {ReactNode} from 'react'

const DrawerLeftClient = dynamic(
  () =>
    import('@ui/layout/drawer/drawer-left').then(mod =>
      Promise.resolve(mod.DrawerLeft)
    ),
  {
    ssr: false
  }
)

const DrawerRightClient = dynamic(
  () =>
    import('@ui/layout/drawer/drawer-right').then(mod =>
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
      <DrawerRightClient>{children}</DrawerRightClient>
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
