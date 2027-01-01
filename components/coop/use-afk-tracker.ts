'use client'

import {useCoopStore} from '@/components/coop/coop-store'
import {useEffect} from 'react'

const DEFAULT_AFK_TIMEOUT_MS = 60_000 // 1 хвилина

export function useAfkTracker(timeoutMs: number = DEFAULT_AFK_TIMEOUT_MS) {
  const [coopState, coopStore] = useCoopStore()

  useEffect(() => {
    if (!coopState.isConnected) {
      return
    }

    let timerId: ReturnType<typeof setTimeout> | null = null

    const setAfk = (nextAfk: boolean) => {
      if (coopStore.state.myIsAfk === nextAfk) {
        return
      }
      coopStore.sendAction({isAfk: nextAfk})
    }

    const resetTimer = () => {
      if (coopStore.state.myIsAfk) {
        setAfk(false)
      }
      if (timerId) {
        clearTimeout(timerId)
      }
      timerId = setTimeout(() => {
        setAfk(true)
      }, timeoutMs)
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (timerId) {
          clearTimeout(timerId)
        }
        setAfk(true)
      } else {
        resetTimer()
      }
    }

    const windowEvents: (keyof WindowEventMap)[] = [
      'mousemove',
      'pointermove',
      'mousedown',
      'pointerdown',
      'keydown',
      'wheel',
      'touchstart',
      'touchmove'
    ]

    windowEvents.forEach(event =>
      window.addEventListener(event, resetTimer, {passive: true})
    )
    document.addEventListener('visibilitychange', handleVisibilityChange)
    document.addEventListener('pointerlockchange', resetTimer)

    // Запускаємо відлік одразу після підключення
    resetTimer()

    return () => {
      if (timerId) {
        clearTimeout(timerId)
      }
      windowEvents.forEach(event =>
        window.removeEventListener(event, resetTimer)
      )
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      document.removeEventListener('pointerlockchange', resetTimer)
    }
  }, [coopState.isConnected, coopStore, timeoutMs])
}
