import {IconCircleX} from '@tabler/icons-react'
import {HTMLProps, PropsWithChildren} from 'react'
import {twMerge} from 'tailwind-merge'
import tw from '../common/tw-styled-components'
import {Button} from './button'

interface Props extends PropsWithChildren {
  className?: HTMLProps<HTMLElement>['className']
  classNameModalBox?: HTMLProps<HTMLElement>['className']
}

interface PropsModal extends Props {
  id: string
  open: boolean
  backdrop?: boolean
  onClickBackdrop?: () => void
  close?: () => void
}

export const Modal = ({
  id,
  open,
  backdrop,
  onClickBackdrop,
  close,
  className,
  classNameModalBox,
  children
}: PropsModal) => {
  return (
    <>
      <input
        type="checkbox"
        id={id}
        className="modal-toggle"
        checked={open}
        readOnly
      />
      <div
        id={`dialog-${id}`}
        role="dialog"
        className={twMerge(
          'modal fixed inset-0 h-dvh max-h-dvh overflow-hidden',
          className
        )}
      >
        <div
          className={twMerge(
            'modal-box max-h-[calc(100dvh-2rem)]! overflow-y-auto p-2',
            classNameModalBox
          )}
        >
          <label htmlFor={id} onClick={close}>
            <CloseButton />
          </label>
          {children}
        </div>
        {backdrop && (
          <label
            className="modal-backdrop"
            htmlFor={id}
            onClick={onClickBackdrop}
          />
        )}
      </div>
    </>
  )
}

const TwCloseButton = tw(Button)`
  absolute
  top-1
  right-1
  text-info/50
`

const CloseButton = () => {
  return (
    <TwCloseButton ghost size="xs" shape="circle">
      <IconCircleX />
    </TwCloseButton>
  )
}

interface PropsBox extends PropsWithChildren {
  className?: HTMLProps<HTMLElement>['className']
}

Modal.Header = ({children, ...props}: PropsBox) => {
  return <div {...props}>{children}</div>
}

Modal.Body = ({children, className, ...props}: PropsBox) => {
  return (
    <div className={className} {...props}>
      {children}
    </div>
  )
}
