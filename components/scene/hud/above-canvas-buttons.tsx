import {useCoopStore} from '@/components/coop/coop-store'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useUpdateSearchParams} from '@/hooks/use-update-search-params'
import {getSearchParam} from '@/utils/nextjs-utils/getSearchParam'
import {Button} from '@ui/primitives/button'
import tw from '@ui/tw-styled-components'

import {IconBrowserMaximize} from '@tabler/icons-react'
import {observer} from 'mobx-react-lite'
import {useCallback, useState} from 'react'
import {isMobile} from 'react-device-detect'

import {pluralize} from '../utils/helpers'

const TwEnterButton = tw(Button)`
  absolute
  h-14
  ml-2
  mt-2
  mr-2
  z-10
`

const TwExit = tw.div`
  m-2
  text-pretty
  absolute
  z-10
  text-neutral-400
`

const TwChangeViewParameter = tw.div`
  absolute
  ml-2
  z-10
  text-neutral-400
`

const colorsCompleted = `
  text-accent/80
  bg-accent-content/80
`

const colorsNotCompleted = `
  text-info/80
  bg-info-content/80
`

interface ITwEggs {
  $isCompleted: boolean
}
const TwEggs = tw.div<ITwEggs>`
  ${({$isCompleted}) => ($isCompleted ? colorsCompleted : colorsNotCompleted)}
  right-0
  m-2
  text-pretty
  absolute
  z-10
  font-bold
  text-xl
  p-2
  py-0
  rounded
  drop-shadow-xl/25
`

const TwModalButton = tw(Button)`
  absolute
  h-14
  ml-2
  mt-18
  z-10
`

export const useOpenVisualModal = () => {
  const [, store] = useGlobalStore()
  const visualTab = getSearchParam('visual-tab')
  const updateSearchParams = useUpdateSearchParams()

  const openVisualModal = useCallback(() => {
    store.setVisualModalFromRightDrawerOpen(true)
    void updateSearchParams('visual-tab', 'true')
  }, [store, updateSearchParams])

  return {
    isVisible: visualTab,
    openVisualModal
  }
}

const OpenVisualModalButton = () => {
  const {isVisible, openVisualModal} = useOpenVisualModal()

  if (isVisible) {
    return null
  }

  return (
    <TwModalButton soft color="info" onClick={openVisualModal}>
      <IconBrowserMaximize />
    </TwModalButton>
  )
}

export const AboveCanvasButtons = observer(() => {
  const [state] = useGlobalStore()

  const view = `${state.playerView}-person view`
  const isVehicle = state.playerSize === 'car' || state.playerSize === 'sleigh'
  const autoCenterCameraText = state.playerAutoCenterCamera
    ? 'Press B to disable automatic camera centering.'
    : 'Press B to enable automatic camera centering.'

  if (isMobile) {
    return (
      <>
        <TwRoomHud>
          <GameModeInfo />
          <RoomHud />
        </TwRoomHud>
        {/* <CoopDebugPanel /> */}
      </>
    )
  }
  return state.is3DSceneLocked ? (
    <>
      <TwEnterButton soft color="info" id="enter-btn">
        Enter {view} with movement controlled by the WASD keys and Spacebar.
      </TwEnterButton>
      <OpenVisualModalButton />
      <TwRoomHud>
        <RoomHud />
      </TwRoomHud>
      {process.env.NODE_ENV === 'development' && (
        <>
          <CoopDebugPanel />
        </>
      )}
    </>
  ) : (
    <>
      <TwExit>Press ESC to exit {view}.</TwExit>
      {!isVehicle ? (
        <>
          <TwChangeViewParameter className="mt-10">
            {autoCenterCameraText}
          </TwChangeViewParameter>
          <TwChangeViewParameter className="mt-17">
            Press V to change view.
          </TwChangeViewParameter>
        </>
      ) : (
        <>
          <TwChangeViewParameter className="mt-10">
            Press V to change view.
          </TwChangeViewParameter>
        </>
      )}
      <GameModeInfo />
      <TwRoomHud>
        <RoomHud />
      </TwRoomHud>
      {process.env.NODE_ENV === 'development' && (
        <>
          <CoopDebugPanel />
        </>
      )}
    </>
  )
})

const TwRoomHud = tw.div`
  right-0
  m-2
  text-pretty
  absolute
  z-10
  font-bold
  text-xl
  p-2
  py-0
`

const GameModeInfo = observer(() => {
  const [globalState] = useGlobalStore()
  const {eggsLeftToCollect, gameMode, selectedVisualMode} = globalState

  const isCompleted = eggsLeftToCollect === 0
  return (
    <>
      {gameMode === 'egg-collecting' && selectedVisualMode === 'spring' && (
        <TwEggs $isCompleted={isCompleted}>
          {isCompleted
            ? 'all Easter eggs collected!'
            : `${pluralize(eggsLeftToCollect, 'Easter egg')} left to collect`}
        </TwEggs>
      )}
    </>
  )
})

export const RoomHud = observer(() => {
  const [coopState, coopStore] = useCoopStore()
  const {isConnected, totalCount, players, activeGames} = coopStore.roomSummary

  if (!coopState.isOnline) {
    return (
      <div className="badge badge-error gap-2">
        <span className="w-2 h-2 rounded-full bg-error-content" />
        no network
      </div>
    )
  }

  if (!isConnected) {
    return (
      <div className="badge badge-warning gap-2">
        <span className="loading loading-spinner loading-xs" />
        сonnection...
      </div>
    )
  }

  return (
    <div className="dropdown dropdown-end pointer-events-auto">
      {/* Кнопка-плашка зверху */}
      <div
        tabIndex={0}
        role="button"
        className="btn btn-sm bg-base-100/80 backdrop-blur gap-2 flex items-center"
      >
        <span
          className={`${coopState.isConnected ? 'status status-success' : 'status status-error'}`}
        />
        <span>grove street: {totalCount}</span>
        {coopState.isSessionLimitReached && (
          <button
            type="button"
            onClick={coopStore.resetSessionBroadcastLimit}
            className="btn btn-warning btn-xs gap-1 shadow-md"
          >
            Sync paused (session limit) — Click to resume
          </button>
        )}
      </div>

      {/* Випадаючий список учасників */}
      <div
        tabIndex={0}
        className="dropdown-content card card-compact p-2 bg-base-100/95 backdrop-blur z-50 mt-2 w-64 shadow-xl border border-base-300"
      >
        <div className="card-body gap-1 p-1">
          <ul className="flex flex-col gap-1.5">
            {players.map(player => {
              // Перевіряємо, чи тримає гравець зараз якусь гру
              const isPlayingBox = activeGames.some(
                g => g.ownerId === player.userId
              )

              return (
                <li
                  key={player.userId}
                  className="flex items-center justify-between text-sm py-1 px-2 rounded-lg bg-base-200/50"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        !player.isSynced
                          ? 'bg-warning animate-pulse'
                          : player.isAfk
                            ? 'bg-primary animate-pulse'
                            : 'bg-success'
                      }`}
                    />
                    <span className="truncate font-medium">
                      {player.name}
                      {player.isMe && ' (you)'}
                    </span>
                  </div>

                  {/* Бейдж ролі / статусу */}
                  {isPlayingBox && (
                    <span className="badge badge-xs badge-primary">
                      playing
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
})

export const CoopDebugPanel = observer(function CoopDebugPanel() {
  const [coopState, coopStore] = useCoopStore()
  const [isOpen, setIsOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const diagnosticPayload = {
    isConnected: coopState.isConnected,
    isOnline: coopState.isOnline,
    ...coopState.debugInfo,
    totalPlayersInRoom: coopStore.roomSummary.totalCount,
    remotePlayersCount: Object.keys(coopState.players).length,
    players: coopStore.roomSummary.players.map(p => ({
      id: p.userId,
      name: p.name,
      isMe: p.isMe,
      isSynced: p.isSynced
    })),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'ssr'
  }

  const jsonString = JSON.stringify(diagnosticPayload, null, 2)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(jsonString)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div
      className={`
                  p-1
                  mt-2
                  text-pretty
                  absolute
                  z-10
                  font-bold
                  py-0 top-10 right-3 font-mono text-xs`}
    >
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="rounded border border-white/20 bg-black/70 px-2.5 py-1 text-white/80 backdrop-blur-sm hover:bg-black/90"
      >
        {isOpen ? '✕ Close Debug' : `⚙ Net: ${coopState.debugInfo.status}`}
        <div>
          Traffic: {coopState.debugInfo.sessionBroadcasts} /{' '}
          {coopState.debugInfo.sessionBroadcastLimit} (
          {coopState.debugInfo.currentHz} Hz)
        </div>
      </button>

      {isOpen && (
        <div className="mt-2 max-w-[90vw] rounded-lg border border-white/20 bg-black/85 p-3 text-emerald-300 shadow-xl backdrop-blur-md sm:max-w-md">
          <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="font-semibold text-white">
              Realtime Diagnostics
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-white hover:bg-white/20"
            >
              {copied ? 'Copied!' : 'Copy JSON'}
            </button>
          </div>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all text-[11px] leading-relaxed">
            {jsonString}
          </pre>
        </div>
      )}
    </div>
  )
})
