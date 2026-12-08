'use client'

import {usePathname, useSearchParams} from 'next/navigation'
import {useCallback, useEffect, useRef} from 'react'

type UpdateSearchParamsFunc = (key: string, value?: string) => Promise<void>

export const useUpdateSearchParams = (): UpdateSearchParamsFunc => {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // Зберігаємо функцію resolve, щоб викликати її після ререндеру Next.js
  const resolveRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    // Цей ефект спрацює ТІЛЬКИ тоді, коли Next.js реально оновить searchParams
    if (resolveRef.current) {
      resolveRef.current()
      resolveRef.current = null
    }
  }, [searchParams])

  const updateSearchParams = useCallback(
    (key: string, value?: string): Promise<void> => {
      // Беремо найсвіжіші параметри прямо з window, щоб уникнути stale closure
      const params = new URLSearchParams(window.location.search)
      const currentValue = params.get(key) ?? undefined

      // Якщо значення не змінилось, useEffect не спрацює, тому резолвимо одразу
      if (currentValue === value || (!currentValue && !value)) {
        return Promise.resolve()
      }

      if (value) {
        params.set(key, value)
      } else {
        params.delete(key)
      }

      const queryString = params.toString()
      const url = queryString ? `${pathname}?${queryString}` : pathname

      return new Promise(resolve => {
        resolveRef.current = resolve
        window.history.pushState(null, '', url)
      })
    },
    [pathname]
  )

  return updateSearchParams
}
