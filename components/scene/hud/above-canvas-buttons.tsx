import {useCoopStore} from '@/components/coop/coop-store'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useUpdateSearchParams} from '@/hooks/use-update-search-params'
import {getSearchParam} from '@/utils/nextjs-utils/getSearchParam'
import {Button} from '@ui/primitives/button'
import tw from '@ui/tw-styled-components'

import {IconBrowserMaximize} from '@tabler/icons-react'
import {observer} from 'mobx-react-lite'
import {useCallback, useEffect, useState} from 'react'
import {isMobile} from 'react-device-detect'

import {pluralize} from '../utils/helpers'

const TwEnterButton = tw(Button)`
  absolute
  max-w-sm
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
      <TwEnergyBanner>
        <EnergyBanner />
      </TwEnergyBanner>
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
      <TwEnergyBanner>
        <EnergyBanner />
      </TwEnergyBanner>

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

const TwEnergyBanner = tw.div`
  right-0
  bottom-0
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
  const [globalState] = useGlobalStore()
  const [coopState, coopStore] = useCoopStore()
  const {isConnected, totalCount, players, activeGames} = coopStore.roomSummary

  const getEnergyColor = (percent = 100) => {
    if (percent <= 10) {
      return 'text-error'
    }
    if (percent <= 30) {
      return 'text-warning'
    }
    return 'text-success'
  }

  const getQuotaTooltip = (
    player: {
      name: string
      isMe?: boolean
      isSynced?: boolean
      isAfk?: boolean
      quotaPercent?: number
    },
    isSpectating: boolean
  ) => {
    const status = !player.isSynced
      ? 'offline'
      : isSpectating
        ? 'spectating'
        : player.isAfk
          ? 'afk'
          : 'online'
    const percent = player.quotaPercent ?? 0

    if (player.isMe) {
      return `Status: ${status} • Sync energy: ${percent}% (click yellow button to recharge at 0%)`
    }
    return `Status: ${status} • Sync energy: ${percent}%`
  }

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
      {/* button/panel at the top */}
      <div
        tabIndex={0}
        role="button"
        className="btn btn-sm bg-base-100/80 backdrop-blur gap-2 flex items-center"
      >
        <span
          className={`${coopState.isConnected ? 'status status-success' : 'status status-error'}`}
        />
        <span>grove street: {totalCount}</span>
      </div>

      {/* drop-down list of participants */}
      <div
        tabIndex={0}
        className="dropdown-content card card-compact p-2 bg-base-100/95 backdrop-blur z-50 mt-2 w-64 shadow-xl border border-base-300"
      >
        <div className="card-body gap-1 p-1">
          <ul className="flex flex-col gap-1.5">
            {players.map(player => {
              // checking whether the player is currently holding a game
              const isPlayingBox = activeGames.some(
                g => g.ownerId === player.userId
              )

              const isPlayerOnPause = player.isMe
                ? globalState.is3DSceneLocked
                : player.isOnPause

              const isSpectating = player.isMe
                ? coopState.isSessionLimitReached
                : (player.quotaPercent ?? 100) === 0

              return (
                <li
                  key={player.userId}
                  className="flex items-center justify-between text-sm py-1 px-2 rounded-lg bg-base-200/50"
                >
                  <div className="flex items-center gap-2 truncate">
                    <div
                      className="relative inline-grid place-items-center"
                      title={getQuotaTooltip(player, isSpectating)}
                    >
                      {/* background contrast track (100%) */}
                      <div
                        className="radial-progress text-base-content/20 col-start-1 row-start-1"
                        style={
                          {
                            '--value': 100,
                            '--size': '1.15rem',
                            '--thickness': '2px'
                          } as React.CSSProperties
                        }
                      />

                      {/* active quota progress */}
                      <div
                        className={`radial-progress col-start-1 row-start-1 transition-colors duration-300 ${getEnergyColor(player.quotaPercent)}`}
                        style={
                          {
                            '--value': player.quotaPercent ?? 0,
                            '--size': '1.15rem',
                            '--thickness': '2px'
                          } as React.CSSProperties
                        }
                        role="progressbar"
                      />

                      {/* status indicator (online / afk / offline) is perfectly centered */}
                      <span
                        className={`col-start-1 row-start-1 w-2 h-2 rounded-full ${
                          !player.isSynced
                            ? 'bg-warning animate-pulse'
                            : isSpectating
                              ? 'bg-orange-400 animate-pulse'
                              : player.isAfk
                                ? 'bg-primary animate-pulse'
                                : 'bg-success'
                        }`}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">
                        {player.name}
                        {player.isMe && ' (you)'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 ml-auto shrink-0">
                    {isPlayerOnPause && (
                      <span className="badge badge-error badge-outline badge-xs text-[10px]">
                        on pause
                      </span>
                    )}
                    {isPlayingBox && (
                      <span className="badge badge-info badge-outline badge-xs text-[10px]">
                        playing
                      </span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
})

const EnergyBanner = observer(() => {
  const [coopState, coopStore] = useCoopStore()
  const [isLowEnergyDismissed, setIsLowEnergyDismissed] = useState(false)

  // reset the close flag if the energy is restored (for example, after AFK or clicking on the ring)
  useEffect(() => {
    if (coopStore.myQuotaPercent > 20 && isLowEnergyDismissed) {
      setIsLowEnergyDismissed(false)
    }
  }, [coopStore.myQuotaPercent, isLowEnergyDismissed])

  if (coopState.isSessionLimitReached) {
    return (
      <button
        type="button"
        onClick={coopStore.resetSessionBroadcastLimit}
        className="btn btn-warning btn-xs gap-1.5 shadow-lg"
      >
        Out of sync energy (0%) — Click to recharge
      </button>
    )
  }

  if (coopStore.myQuotaPercent <= 20 && !isLowEnergyDismissed) {
    return (
      <div className="badge badge-warning badge-outline bg-base-100/80 backdrop-blur-sm text-xs py-2.5 px-3 shadow gap-2">
        <span>
          {`Sync energy low (${coopStore.myQuotaPercent}%) — movement sync will pause at 0%`}
        </span>
        <button
          type="button"
          onClick={e => {
            e.stopPropagation()
            setIsLowEnergyDismissed(true)
          }}
          className="btn btn-ghost btn-xs btn-circle h-4 w-4 min-h-0 text-[10px]"
          aria-label="Dismiss warning"
        >
          ✕
        </button>
      </div>
    )
  }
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
      isSynced: p.isSynced,
      isAfk: p.isAfk,
      isOnPause: p.isOnPause,
      quotaPercent: p.quotaPercent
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
    <div className="p-1 mt-2 text-pretty absolute z-10 font-bold py-0 bottom-1.5 font-mono text-xs">
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="rounded border border-white/20 bg-black/70 px-2.5 py-1 text-white/80 backdrop-blur-sm hover:bg-black/90"
      >
        {isOpen ? (
          '✕ Close Debug'
        ) : (
          <div>
            Traffic: {coopState.debugInfo.sessionBroadcasts} /{' '}
            {coopState.debugInfo.sessionBroadcastLimit} (
            {coopState.debugInfo.currentHz} Hz)
          </div>
        )}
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
