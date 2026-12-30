import tw from '@/components/common/tw-styled-components'

import {useEffect, useRef} from 'react'

const TwDot = tw.div`
  absolute
  top-1/2
  left-1/2
  w-3
  h-3
  rounded-full
  transform
  -translate-x-1/2
  -translate-y-1/2
  border
  border-white
  pointer-events-none
  opacity-0
  transition-all
  duration-150
`

const CROSSHAIR_HIDE_DELAY = 1200 // час у мс до зникнення прицілу після зупинки миші

export const CrosshairDot = () => {
  const dotRef = useRef<HTMLDivElement>(null)
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isClickingRef = useRef(false)

  useEffect(() => {
    const scheduleHide = () => {
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current)
      }
      hideTimeoutRef.current = setTimeout(() => {
        if (!isClickingRef.current && dotRef.current) {
          dotRef.current.style.opacity = '0'
        }
      }, CROSSHAIR_HIDE_DELAY)
    }

    const handleMouseMove = (e: MouseEvent) => {
      if (Math.abs(e.movementX) < 1 && Math.abs(e.movementY) < 1) {
        return
      }
      if (dotRef.current) {
        dotRef.current.style.opacity = '1'
      }
      if (!isClickingRef.current) {
        scheduleHide()
      }
    }

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || !dotRef.current) {
        return
      }
      isClickingRef.current = true
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current)
      }
      dotRef.current.style.opacity = '1'
      dotRef.current.style.transform = 'translate(-50%, -50%) scale(1.6)'
    }

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button !== 0 || !dotRef.current) {
        return
      }
      isClickingRef.current = false
      dotRef.current.style.transform = 'translate(-50%, -50%) scale(1)'
      scheduleHide()
    }

    window.addEventListener('mousemove', handleMouseMove, {passive: true})
    window.addEventListener('mousedown', handleMouseDown)
    window.addEventListener('mouseup', handleMouseUp)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mousedown', handleMouseDown)
      window.removeEventListener('mouseup', handleMouseUp)
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current)
      }
    }
  }, [])

  return <TwDot ref={dotRef} />
}
