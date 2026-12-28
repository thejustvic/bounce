import {twMerge} from 'tailwind-merge'
import {SlinkyRollingAnimation} from './slinky-rolling-animation'

interface Props {
  className?: string
}

export const Loader = ({className}: Props) => {
  return (
    <SlinkyRollingAnimation
      className={twMerge('h-16 w-16 p-2', className)}
      speed={1.4}
      stepDuration={2800}
      pauseRatio={0}
    />
  )
}
