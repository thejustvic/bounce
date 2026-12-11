'use client'

import {useSyncExternalStore} from 'react'

// creating a single subscription for URL changes in the browser
const subscribe = (callback: () => void) => {
  window.addEventListener('popstate', callback)
  window.addEventListener('urlchange', callback)
  return () => {
    window.removeEventListener('popstate', callback)
    window.removeEventListener('urlchange', callback)
  }
}

const getSnapshot = () => window.location.search
const getServerSnapshot = () => ''

export const getSearchParam = (value: string): string | null => {
  const search = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  return new URLSearchParams(search).get(value)
}
