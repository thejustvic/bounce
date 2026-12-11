'use client'

import {usePathname} from 'next/navigation'
import {useCallback} from 'react'

type UpdateSearchParamsFunc = (key: string, value?: string) => Promise<void>

export const useUpdateSearchParams = (): UpdateSearchParamsFunc => {
  const pathname = usePathname()

  const updateSearchParams = useCallback(
    (key: string, value?: string): Promise<void> => {
      const params = new URLSearchParams(window.location.search)
      const currentValue = params.get(key) ?? undefined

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

      window.history.pushState(window.history.state, '', url)

      // instantly notify all `getSearchParam` hooks about a URL change
      window.dispatchEvent(new Event('urlchange'))

      return Promise.resolve()
    },
    [pathname]
  )

  return updateSearchParams
}
