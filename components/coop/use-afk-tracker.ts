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
    let isCurrentlyAfk = false

    const setAfk = (nextAfk: boolean) => {
      if (isCurrentlyAfk === nextAfk) {
        return
      }
      isCurrentlyAfk = nextAfk
      coopStore.sendAction({isAfk: nextAfk})
    }

    const resetTimer = () => {
      if (isCurrentlyAfk) {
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

    const events: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'wheel',
      'touchstart',
      'pointerdown'
    ]

    events.forEach(event =>
      window.addEventListener(event, resetTimer, {passive: true})
    )
    document.addEventListener('visibilitychange', handleVisibilityChange)

    // Запускаємо відлік одразу після підключення
    resetTimer()

    return () => {
      if (timerId) {
        clearTimeout(timerId)
      }
      events.forEach(event => window.removeEventListener(event, resetTimer))
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [coopState.isConnected, coopStore, timeoutMs])
}
