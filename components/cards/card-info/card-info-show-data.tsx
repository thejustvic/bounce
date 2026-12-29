import tw from '@/components/common/tw-styled-components'
import {HTMLProps, ReactNode} from 'react'

const TwPrefix = tw.span`
  w-20
  pr-2
`

const TwShowData = tw.div`
  flex
`

interface IShowData {
  className?: HTMLProps<HTMLElement>['className']
  data: ReactNode
  prefix: string
}
export const CardInfoShowData = ({className, data, prefix}: IShowData) => {
  return (
    <TwShowData className={className}>
      <TwPrefix>{prefix}</TwPrefix>
      {data}
    </TwShowData>
  )
}
