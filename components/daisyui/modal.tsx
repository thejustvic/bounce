import {IconCircleX} from '@tabler/icons-react'
import {HTMLProps, PropsWithChildren, useEffect, useState} from 'react'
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
  const [viewportHeight, setViewportHeight] = useState<number | null>(null)

  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      return
    }

    const vv = window.visualViewport
    if (!vv) {
      return
    }

    const updateHeight = () => {
      setViewportHeight(vv.height)
    }

    updateHeight()
    vv.addEventListener('resize', updateHeight)
    return () => {
      vv.removeEventListener('resize', updateHeight)
      setViewportHeight(null)
    }
  }, [open])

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
        style={
          viewportHeight
            ? {height: `${viewportHeight}px`, maxHeight: `${viewportHeight}px`}
            : undefined
        }
        // top-0 left-0 right-0 bottom-auto — is critical to ensure that, when the height changes, the container remains anchored to the top visible part of the screen, above the keyboard
        className={twMerge(
          'modal fixed top-0 left-0 right-0 bottom-auto h-dvh max-h-dvh overflow-hidden',
          className
        )}
      >
        <div
          style={
            viewportHeight ? {maxHeight: `${viewportHeight - 32}px`} : undefined
          }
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
