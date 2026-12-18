'use client'

import {getPlayerStartPosition} from '@/components/cards/visual/utils/helpers'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {observer} from 'mobx-react-lite'
import {useEffect, useState} from 'react'
import {CoopContext, CoopStore} from './coop-store'

interface CoopProviderProps {
  children: React.ReactNode
  userId: string | null
  userName: string
  teamId: string | null
}

export const CoopProvider = observer(
  ({children, userId, userName, teamId}: CoopProviderProps) => {
    const [globalState] = useGlobalStore()
    const [store] = useState(
      () => new CoopStore(userId ?? crypto.randomUUID(), userName)
    )

    const activeCardId = globalState.lastCardId
    const roomId = teamId && activeCardId ? `${teamId}:${activeCardId}` : null

    useEffect(() => {
      if (!roomId || globalState.tab !== 'visual') {
        return
      }

      // take the initial position and the model from the current state of the scene
      const initialPosition = getPlayerStartPosition(
        globalState.selectedVisualMode,
        globalState.playerSize
      )

      const cleanup = store.connect(roomId, {
        position: initialPosition,
        playerSize: globalState.playerSize,
        selectedVisualMode: globalState.selectedVisualMode
      })

      return cleanup
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [roomId, globalState.tab, store])

    return <CoopContext.Provider value={store}>{children}</CoopContext.Provider>
  }
)
