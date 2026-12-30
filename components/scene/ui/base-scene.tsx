import {SlinkyRollingAnimation} from '@/components/common/loader/slinky-rolling-animation'
import tw from '@/components/common/tw-styled-components'
import {CoopEntities} from '@/components/coop/coop-entities'
import {useCoopStore} from '@/components/coop/coop-store'
import {Button} from '@/components/daisyui/button'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useAfkTracker} from '@/hooks/use-afk-tracker'
import {BooleanHookState, useBoolean} from '@/hooks/use-boolean'
import {useUpdateSearchParams} from '@/hooks/use-update-search-params'
import {getSearchParam} from '@/utils/nextjs-utils/getSearchParam'
import {useProgress} from '@react-three/drei'
import {useFrame} from '@react-three/fiber'
import {Physics, RapierRigidBody} from '@react-three/rapier'
import {IconBrowserMaximize} from '@tabler/icons-react'
import {observer} from 'mobx-react-lite'
import {
  PropsWithChildren,
  RefObject,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState
} from 'react'
import {isMobile} from 'react-device-detect'
import {Lighting} from '../components/lights'
import {pluralize} from '../utils/helpers'
import {Canvas} from './canvas'
import {DualJoysticks, Vector2} from './joystick'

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

const CrosshairDot = () => {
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

const canvasInsideModalContainerClasses = `
  h-full
  w-full
  min-h-px
  min-w-px
`
export const canvasContainerClasses = `
  h-[calc(100dvh-104px)]
  w-screen
`
interface ITwWrapper {
  $isVisualTab: boolean
}
const TwWrapper = tw.div<ITwWrapper>`
  ${({$isVisualTab}) => ($isVisualTab ? canvasInsideModalContainerClasses : canvasContainerClasses)}
  relative
  overflow-hidden
  touch-none
  select-none
`

interface BasicSceneProps extends PropsWithChildren {
  moveData: RefObject<Vector2>
  lookData: RefObject<Vector2>
  rigidBodyRef: RefObject<RapierRigidBody | null>
}
export const BasicScene = observer(
  ({children, moveData, lookData, rigidBodyRef}: BasicSceneProps) => {
    const [globalState] = useGlobalStore()
    const visualTab = getSearchParam('visual-tab')
    const isReady = useBoolean(false)

    useAfkTracker(60_000)

    return (
      <TwWrapper $isVisualTab={Boolean(visualTab)}>
        <div className="absolute inset-0">
          <Canvas>
            <Suspense fallback={null}>
              <Lighting playerRef={rigidBodyRef} />
              <Physics
                gravity={[0, -9.81, 0]}
                paused={!isMobile && globalState.is3DSceneLocked}
              >
                {children}
                <CoopEntities />
              </Physics>
              <RenderNotifier onFirstFrame={isReady} />
            </Suspense>
          </Canvas>
          <DomCanvasLoader />
        </div>
        <div className={isReady.value ? '' : 'opacity-0 pointer-events-none'}>
          <ButtonsAboveCanvas />
          <JoysticksAboveCanvas moveData={moveData} lookData={lookData} />
        </div>
        {!isMobile && isReady.value && !globalState.is3DSceneLocked && (
          <CrosshairDot />
        )}
      </TwWrapper>
    )
  }
)

const RenderNotifier = ({onFirstFrame}: {onFirstFrame: BooleanHookState}) => {
  useFrame(state => {
    // gl.render counts frames. Check if we have rendered at least 1-2 frames
    if (state.gl.info.render.calls > 0 && !onFirstFrame.value) {
      onFirstFrame.turnOn()
    }
  })
  return null
}

const TwCanvasLoader = tw.div`
  flex
  justify-center
  items-center
  gap-2
  w-full
  h-full
  text-violet-400
`

const DomCanvasLoader = () => {
  const {active, progress} = useProgress()
  if (!active) {
    return null
  }
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
      <TwCanvasLoader>
        <SlinkyRollingAnimation
          progress={progress}
          minSpeed={0.5}
          maxSpeed={2.5}
          className="h-32 w-36"
        />
        <span>{progress.toFixed(0)}%</span>
      </TwCanvasLoader>
    </div>
  )
}

interface JoysticksProps {
  moveData: RefObject<Vector2>
  lookData: RefObject<Vector2>
}

const JoysticksAboveCanvas = observer(
  ({moveData, lookData}: JoysticksProps) => {
    const [globalState, globalStore] = useGlobalStore()
    const changePlayerView = () => {
      globalStore.setPlayerView(
        globalState.playerView === 'first' ? 'third' : 'first'
      )
    }
    const toggleDiegeticPlayerMenu = () => {
      globalStore.setDiegeticPlayerMenu(
        (globalState.diegeticPlayerMenu = !globalState.diegeticPlayerMenu)
      )
    }
    if (!isMobile) {
      return null
    }
    return (
      <DualJoysticks
        onMove={v => (moveData.current = v)}
        onLook={v => (lookData.current = v)}
        onMoveTap={toggleDiegeticPlayerMenu}
        onLookTap={simulateSingleSpacebar}
        onMoveDoubleTap={simulateDoubleSpacebar}
        onLookDoubleTap={changePlayerView}
      />
    )
  }
)

const triggerSpacebarPress = () => {
  const eventOptions: KeyboardEventInit = {
    key: ' ',
    code: 'Space',
    keyCode: 32,
    which: 32,
    bubbles: true,
    cancelable: true
  }

  document.dispatchEvent(new KeyboardEvent('keydown', eventOptions))
  setTimeout(() => {
    document.dispatchEvent(new KeyboardEvent('keyup', eventOptions))
  }, 50)
}

export const simulateSingleSpacebar = () => {
  triggerSpacebarPress()
}

export const simulateDoubleSpacebar = () => {
  triggerSpacebarPress()
  setTimeout(() => {
    triggerSpacebarPress()
  }, 100)
}

const TwEnterButton = tw(Button)`
  absolute
  h-14
  ml-2
  mt-2
  mr-2
  z-10
`

const TwModalButton = tw(Button)`
  absolute
  h-14
  ml-2
  mt-18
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

const ButtonsAboveCanvas = observer(() => {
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
      {/* <CoopDebugPanel /> */}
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
      {/* <CoopDebugPanel /> */}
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
      className="
  p-1
  mt-2
  text-pretty
  absolute
  z-10
  font-bold
  py-0 top-10 right-3 font-mono text-xs"
    >
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="rounded border border-white/20 bg-black/70 px-2.5 py-1 text-white/80 backdrop-blur-sm hover:bg-black/90"
      >
        {isOpen ? '✕ Close Debug' : `⚙ Net: ${coopState.debugInfo.status}`}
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
