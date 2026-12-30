import {IconTrash} from '@tabler/icons-react'
import {Button} from '@ui/primitives/button'
import tw from '@ui/tw-styled-components'

interface ITwButton {
  $isVisible: boolean
}
const TwButton = tw(Button)<ITwButton>`
  ${({$isVisible}) => ($isVisible ? 'opacity-100' : 'opacity-0')}
  self-start
`

interface CardDeleteButtonProps {
  remove: () => void
  isVisible?: boolean
}
export const CardDeleteButton = ({
  remove,
  isVisible = true
}: CardDeleteButtonProps) => {
  return (
    <TwButton
      soft
      shape="circle"
      size="xs"
      onClick={remove}
      $isVisible={isVisible}
    >
      <IconTrash size={16} />
    </TwButton>
  )
}
