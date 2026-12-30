import {useThree} from '@react-three/fiber'
import {useEffect, useRef} from 'react'
import {isMobile} from 'react-device-detect'

interface UseCustomPointerLockProps {
  selector: string
  lookData: React.RefObject<{x: number; y: number}>
  onLock: () => void
  onUnlock: () => void
}

export const useCustomPointerLock = ({
  selector,
  lookData,
  onLock,
  onUnlock
}: UseCustomPointerLockProps): void => {
  const gl = useThree(state => state.gl)
  const get = useThree(state => state.get)

  // store the current callbacks in a ref to avoid re-triggering `useEffect` on every render
  const callbacksRef = useRef({onLock, onUnlock})
  callbacksRef.current = {onLock, onUnlock}

  useEffect(() => {
    if (isMobile) {
      return
    }

    const canvas = gl.domElement
    const {events, setEvents} = get()

    if (events.connected !== canvas) {
      events.connect?.(canvas)
    }

    setEvents({
      compute: (event, state) => {
        if (document.pointerLockElement === canvas) {
          state.pointer.set(0, 0)
        } else {
          state.pointer.set(
            (event.offsetX / state.size.width) * 2 - 1,
            -(event.offsetY / state.size.height) * 2 + 1
          )
        }
        state.raycaster.setFromCamera(state.pointer, state.camera)
      }
    })

    const handleDocumentClick = (e: MouseEvent): void => {
      const target = e.target as HTMLElement | null
      if (target?.closest(selector)) {
        void canvas.requestPointerLock()
      }
    }

    const handlePointerLockChange = (): void => {
      if (document.pointerLockElement === canvas) {
        callbacksRef.current.onLock()
      } else {
        lookData.current.x = 0
        lookData.current.y = 0
        callbacksRef.current.onUnlock()
      }
    }

    const handleMouseMove = (e: MouseEvent): void => {
      if (document.pointerLockElement !== canvas) {
        return
      }
      lookData.current.x += e.movementX
      lookData.current.y += e.movementY
    }

    document.addEventListener('click', handleDocumentClick)
    document.addEventListener('pointerlockchange', handlePointerLockChange)
    document.addEventListener('mousemove', handleMouseMove)

    return () => {
      document.removeEventListener('click', handleDocumentClick)
      document.removeEventListener('pointerlockchange', handlePointerLockChange)
      document.removeEventListener('mousemove', handleMouseMove)
    }
  }, [selector, gl, get, lookData])
}
