// oxlint-disable typescript/no-non-null-assertion
'use client'

import {CardVisualType, PlayerSizeType} from '@/components/cards/types'
import {createUseStore} from '@/utils/mobx-utils/create-use-store'
import {createClient} from '@/utils/supabase-utils/supabase-browser'
import {RealtimeChannel} from '@supabase/supabase-js'
import {makeAutoObservable, runInAction} from 'mobx'
import {getPlayerStartPosition} from '../cards/visual/utils/helpers'

const round2 = (n: number) => Math.round(n * 100) / 100
const round3 = (n: number) => Math.round(n * 1000) / 1000

export interface CoopDebugInfo {
  roomId: string | null
  userId: string
  status: string
  channelState: string | null
  error: string | null
  reconnectAttempts: number
  updatedAt: string
}

// 1. Легкий пакет руху фігури (без board і placedCats — ~80 байтів)
export interface TetrominoMovePayload {
  seedKey: string
  ownerId: string
  active: {
    id: string
    type: string
    rotation: number
    pivotX: number
    pivotY: number
  }
  soundEvent?: 'rotate' | null
  lastPressedKey?: string | null // Наприклад: 'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'KeyM', 'KeyP'
  updatedAt: number
}

export interface SyncedPlacedCat {
  id: string
  type: string
  rotation: number
  pivotX: number
  pivotY: number
  aliveCount: number
  cells: [number, number][]
}

export interface TetrominoSyncPayload {
  seedKey: string
  ownerId: string | null // хто зараз грає (!isPaused)
  ownerName: string | null
  placedCats: SyncedPlacedCat[]
  active: {
    id: string
    type: string
    rotation: number
    pivotX: number
    pivotY: number
  }
  nextPieceType: string
  score: number
  bestScore: number
  speedMultiplier: number
  showGhost: boolean
  isPaused: boolean
  isGameOver: boolean
  soundEvent?: 'drop' | 'rotate' | 'meow' | null
  meowLines?: number
  lastPressedKey?: string | null
  updatedAt: number
}

// rare data that triggers a React re-render (model change or input/output)
export interface CoopPlayer {
  userId: string
  name: string
  playerSize: PlayerSizeType[number]
  isSynced?: boolean
  isAfk?: boolean
}

// high-frequency data (20 Hz) and actions are stored in a standard Map, without MobX reactivity
export interface LivePlayerTransform {
  position: [number, number, number]
  aimPitch: number
  rotationY: number
  steer: number
  speed: number
  verticalSpeed: number
  isFlying: boolean
  isInteracting: boolean
  isShooting: boolean
  isSitting: boolean
  isPreparingJump: boolean
  is3DSceneLocked: boolean
  isAfk: boolean
}

interface CoopState {
  isConnected: boolean
  isOnline: boolean
  myIsAfk: boolean
  players: Record<string, CoopPlayer>
  tetrominoGames: Record<string, TetrominoSyncPayload>
  debugInfo: CoopDebugInfo
}

interface ConnectArgs {
  roomId: string
  initialData: {
    position: [number, number, number]
    playerSize: PlayerSizeType[number]
    selectedVisualMode: CardVisualType[number] | undefined
  }
}

export class CoopStore {
  state: CoopState = {
    isConnected: false,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    myIsAfk: false,
    players: {},
    tetrominoGames: {},
    debugInfo: {
      roomId: null,
      userId: '',
      status: 'IDLE',
      channelState: null,
      error: null,
      reconnectAttempts: 0,
      updatedAt: new Date().toISOString()
    }
  }

  // a standard Map outside of 'makeAutoObservable' — 0 re-renders when coordinates and actions are updated
  liveTransforms = new Map<string, LivePlayerTransform>()

  private supabase = createClient()
  private channel: RealtimeChannel | null = null
  private myUserId: string
  private myName: string
  private syncTimers: Record<string, ReturnType<typeof setTimeout>> = {}

  private syncRetryTimers: ReturnType<typeof setTimeout>[] = []
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempts = 0
  private lastConnectArgs: ConnectArgs | null = null
  private connectWatchdogTimer: ReturnType<typeof setTimeout> | null = null
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null

  private lastSentState:
    | (LivePlayerTransform & {
        playerSize: PlayerSizeType[number]
      })
    | null = null

  constructor(userId: string, userName: string) {
    this.myUserId = userId
    this.myName = userName
    this.state.debugInfo.userId = userId
    makeAutoObservable(this, {
      liveTransforms: false
    })
  }

  private clearSyncRetryTimers = (): void => {
    this.syncRetryTimers.forEach(clearTimeout)
    this.syncRetryTimers = []
  }

  private scheduleSyncRetries = (force = false): void => {
    this.clearSyncRetryTimers()

    const delays = [800, 2500, 5000]
    delays.forEach(delay => {
      const timer = setTimeout(() => {
        if (!this.state.isConnected || !this.channel) {
          return
        }

        const hasUnsyncedPlayers = Object.values(this.state.players).some(
          p => !p.isSynced
        )

        if (
          force ||
          hasUnsyncedPlayers ||
          Object.keys(this.state.players).length === 0
        ) {
          this.channel.send({
            type: 'broadcast',
            event: 'request_room_sync',
            payload: {requesterId: this.myUserId}
          })
        }
      }, delay)

      this.syncRetryTimers.push(timer)
    })
  }

  private broadcastMyCurrentState = (): void => {
    if (!this.lastSentState || !this.state.isConnected) {
      return
    }
    const {
      position,
      aimPitch,
      rotationY,
      playerSize,
      isFlying,
      steer,
      speed,
      verticalSpeed,
      ...actions
    } = this.lastSentState

    this.sendTransform({
      position,
      aimPitch,
      rotationY,
      playerSize,
      isFlying,
      steer,
      speed,
      verticalSpeed,
      ...actions
    })
    this.sendAction(actions)
  }

  private handleOffline = (): void => {
    this.clearAllTimers()
    runInAction(() => {
      this.state.isOnline = false
      this.state.isConnected = false
    })
    this.releaseRemoteTetrominoLocks()
  }

  private handleOnline = (): void => {
    runInAction(() => {
      this.state.isOnline = true
    })

    if (this.lastConnectArgs) {
      this.clearAllTimers()
      this.reconnectAttempts = 0

      if (this.channel) {
        this.supabase.removeChannel(this.channel)
        this.channel = null
      }

      this.connect(
        this.lastConnectArgs.roomId,
        this.lastConnectArgs.initialData
      )
    }
  }

  private triggerReconnect = (): void => {
    if (!this.lastConnectArgs || !this.state.isOnline || this.reconnectTimer) {
      return
    }

    const delay = Math.min(1500 * Math.pow(1.5, this.reconnectAttempts), 10000)
    this.reconnectAttempts++

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      if (this.lastConnectArgs && this.state.isOnline) {
        if (this.channel) {
          this.supabase.removeChannel(this.channel)
          this.channel = null
        }
        this.connect(
          this.lastConnectArgs.roomId,
          this.lastConnectArgs.initialData
        )
      }
    }, delay)
  }

  private releaseRemoteTetrominoLocks = (): void => {
    runInAction(() => {
      for (const key in this.state.tetrominoGames) {
        const game = this.state.tetrominoGames[key]
        if (game.ownerId && game.ownerId !== this.myUserId) {
          this.state.tetrominoGames[key] = {
            ...game,
            ownerId: null,
            ownerName: null,
            isPaused: true
          }
        }
      }
    })
  }

  private broadcastOwnedOrFallbackTetrominoes = (): void => {
    const allOnlineIds = [
      this.myUserId,
      ...Object.keys(this.state.players)
    ].sort()
    const isFallbackHost = allOnlineIds[0] === this.myUserId

    Object.values(this.state.tetrominoGames).forEach(game => {
      const shouldSend =
        game.ownerId === this.myUserId ||
        (game.ownerId === null && isFallbackHost)

      if (shouldSend) {
        this.broadcastRawTetrominoState(game)
      }
    })
  }

  private handleVisibilityChange = (): void => {
    if (
      document.visibilityState === 'visible' &&
      this.lastConnectArgs &&
      this.state.isOnline
    ) {
      if (this.channel?.state !== 'joined') {
        runInAction(() => {
          this.state.isConnected = false
        })
        this.releaseRemoteTetrominoLocks()
        this.reconnectAttempts = 0 // скидаємо затримку, бо користувач щойно повернувся
        this.triggerReconnect()
      } else {
        // Сокет живий, але за час сну могли пропустити події — оновлюємо стан
        this.scheduleSyncRetries(true)
      }
    }
  }

  private handlePageHide = (event: PageTransitionEvent): void => {
    // Миттєво повідомляємо сервер, що гравець вийшов, щоб не чекати таймауту сокета
    if (this.channel) {
      void this.channel.untrack()
    }

    // Якщо сторінка НЕ зберігається в кеш браузера (закриття вкладки), робимо повний disconnect
    if (!event.persisted) {
      this.disconnect()
    } else {
      // Якщо сторінка йде в bfcache (навігація на iOS), ставимо на паузу без втрати lastConnectArgs
      this.clearAllTimers()
      runInAction(() => {
        this.state.isConnected = false
      })
      this.releaseRemoteTetrominoLocks()
    }
  }

  private handlePageShow = (event: PageTransitionEvent): void => {
    // Якщо сторінка відновилася з bfcache — перепідключаємося до кімнати
    if (event.persisted && this.lastConnectArgs && this.state.isOnline) {
      this.reconnectAttempts = 0
      this.connect(
        this.lastConnectArgs.roomId,
        this.lastConnectArgs.initialData
      )
    }
  }

  private clearAllTimers = (): void => {
    if (this.connectWatchdogTimer) {
      clearTimeout(this.connectWatchdogTimer)
      this.connectWatchdogTimer = null
    }
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
      this.heartbeatInterval = null
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.clearSyncRetryTimers()
  }

  connect = (
    roomId: string,
    initialData: {
      position: [number, number, number]
      playerSize: PlayerSizeType[number]
      selectedVisualMode: CardVisualType[number] | undefined
    }
  ): (() => void) => {
    this.lastConnectArgs = {roomId, initialData}

    this.clearAllTimers()

    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline)
      window.removeEventListener('offline', this.handleOffline)
      window.removeEventListener('pagehide', this.handlePageHide)
      window.removeEventListener('pageshow', this.handlePageShow)

      window.addEventListener('online', this.handleOnline)
      window.addEventListener('offline', this.handleOffline)
      window.addEventListener('pagehide', this.handlePageHide)
      window.addEventListener('pageshow', this.handlePageShow)
    }

    if (typeof document !== 'undefined') {
      document.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange
      )
      document.addEventListener('visibilitychange', this.handleVisibilityChange)
    }

    this.lastSentState = {
      position: getPlayerStartPosition(
        initialData.selectedVisualMode,
        initialData.playerSize,
        this.myUserId // passing the current user's ID
      ),
      aimPitch: 0,
      rotationY: 0,
      steer: 0,
      speed: 0,
      verticalSpeed: 0,
      isFlying: false,
      isInteracting: false,
      isShooting: false,
      isSitting: false,
      isPreparingJump: false,
      is3DSceneLocked: true,
      isAfk: this.state.myIsAfk,
      playerSize: initialData.playerSize
    }

    if (this.channel) {
      this.supabase.removeChannel(this.channel)
      this.channel = null
    }

    // Якщо стався «тихий» обрив і triggerReconnect() перезапустив connect(), у this.state.players могли залишитися «привиди» гравців, які вийшли з кімнати саме під час вашого розриву
    this.liveTransforms.clear()

    this.channel = this.supabase.channel(`coop:${roomId}`, {
      config: {presence: {key: this.myUserId}}
    })

    // 1. Страховка, якщо .subscribe() завис і не відповів за 7 секунд
    if (this.connectWatchdogTimer) {
      clearTimeout(this.connectWatchdogTimer)
    }
    this.connectWatchdogTimer = setTimeout(() => {
      if (!this.state.isConnected && this.state.isOnline) {
        this.triggerReconnect()
      }
    }, 7000)

    // 2. Перевірка реального стану сокета раз на 10 секунд («тихий» обрив)
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
    }
    this.heartbeatInterval = setInterval(() => {
      if (!this.state.isOnline || !this.lastConnectArgs) {
        return
      }
      if (this.channel?.state !== 'joined') {
        runInAction(() => {
          this.state.isConnected = false
        })
        this.releaseRemoteTetrominoLocks()
        this.triggerReconnect()
      }
    }, 10000)

    this.channel
      .on('presence', {event: 'sync'}, () => {
        const presenceState =
          this.channel?.presenceState<
            CoopPlayer & Partial<LivePlayerTransform>
          >() || {}

        runInAction(() => {
          const active: Record<string, CoopPlayer> = {}

          for (const id in presenceState) {
            const p = presenceState[id]?.[0]
            if (id !== this.myUserId && p) {
              const existing = this.state.players[id]

              if (existing) {
                active[id] = {...p, ...existing}
              } else {
                active[id] = {
                  userId: p.userId,
                  name: p.name,
                  playerSize: p.playerSize,
                  isSynced: false,
                  isAfk: Boolean(p.isAfk ?? false)
                }

                // initialize the initial coordinates in liveTransforms
                const existingLive = this.liveTransforms.get(id)

                this.liveTransforms.set(id, {
                  position: existingLive?.position ?? p.position ?? [0, 0, 0],
                  aimPitch: existingLive?.aimPitch ?? p.aimPitch ?? 0,
                  rotationY: existingLive?.rotationY ?? p.rotationY ?? 0,
                  steer: existingLive?.steer ?? p.steer ?? 0,
                  speed: existingLive?.speed ?? p.speed ?? 0,
                  verticalSpeed:
                    existingLive?.verticalSpeed ?? p.verticalSpeed ?? 0,
                  isFlying: existingLive?.isFlying ?? Boolean(p.isFlying),
                  isInteracting: existingLive?.isInteracting ?? false,
                  isShooting: existingLive?.isShooting ?? false,
                  isSitting: existingLive?.isSitting ?? false,
                  isPreparingJump: existingLive?.isPreparingJump ?? false,
                  is3DSceneLocked:
                    existingLive?.is3DSceneLocked ??
                    Boolean(p.is3DSceneLocked ?? true),
                  isAfk: existingLive?.isAfk ?? Boolean(p.isAfk ?? false)
                })

                // fallback timer in case the join packet is delayed
                if (!this.syncTimers[id]) {
                  this.syncTimers[id] = setTimeout(() => {
                    runInAction(() => {
                      if (this.state.players[id]) {
                        this.state.players[id].isSynced = true
                      }
                    })
                    delete this.syncTimers[id]
                  }, 400)
                }
              }
            }
          }

          // звільняємо коробку, якщо її власник вийшов із кімнати
          for (const key in this.state.tetrominoGames) {
            const game = this.state.tetrominoGames[key]
            if (
              game.ownerId &&
              game.ownerId !== this.myUserId &&
              !active[game.ownerId]
            ) {
              this.state.tetrominoGames[key] = {
                ...game,
                ownerId: null,
                ownerName: null,
                isPaused: true
              }
            }
          }

          // clean up liveTransforms and timers for players who have left
          for (const id of this.liveTransforms.keys()) {
            if (!active[id]) {
              this.liveTransforms.delete(id)
            }
          }
          for (const timerId in this.syncTimers) {
            if (!active[timerId]) {
              clearTimeout(this.syncTimers[timerId])
              delete this.syncTimers[timerId]
            }
          }

          this.state.players = active
        })
      })
      .on('presence', {event: 'join'}, ({newPresences}) => {
        const someoneElseJoined = newPresences.some(
          p => p.userId !== this.myUserId
        )
        if (someoneElseJoined) {
          this.broadcastMyCurrentState()
          this.broadcastOwnedOrFallbackTetrominoes()
        }
      })
      .on('broadcast', {event: 'request_room_sync'}, ({payload}) => {
        if (payload?.requesterId === this.myUserId) {
          return
        }
        const jitter = Math.floor(Math.random() * 150)
        setTimeout(() => {
          this.broadcastMyCurrentState()
          this.broadcastOwnedOrFallbackTetrominoes()
        }, jitter)
      })
      .on('broadcast', {event: 'player_move'}, ({payload}) => {
        // write high-frequency data directly to a Map without triggering React re-renders
        const prev = this.liveTransforms.get(payload.userId)
        if (prev) {
          prev.position[0] = payload.position[0]
          prev.position[1] = payload.position[1]
          prev.position[2] = payload.position[2]
          prev.aimPitch = payload.aimPitch ?? 0
          prev.rotationY = payload.rotationY
          prev.steer = payload.steer ?? prev.steer
          prev.speed = payload.speed ?? prev.speed
          prev.verticalSpeed = payload.verticalSpeed ?? prev.verticalSpeed
          prev.isFlying = payload.isFlying ?? prev.isFlying
          prev.is3DSceneLocked = payload.is3DSceneLocked ?? prev.is3DSceneLocked
          prev.isAfk = payload.isAfk ?? prev.isAfk
        } else {
          this.liveTransforms.set(payload.userId, {
            position: [...payload.position] as [number, number, number],
            aimPitch: payload.aimPitch ?? 0,
            rotationY: payload.rotationY,
            steer: payload.steer ?? 0,
            speed: payload.speed ?? 0,
            verticalSpeed: payload.verticalSpeed ?? 0,
            isFlying: payload.isFlying ?? false,
            isInteracting: false,
            isShooting: false,
            isSitting: false,
            isPreparingJump: false,
            is3DSceneLocked: payload.is3DSceneLocked ?? false,
            isAfk: payload.isAfk ?? false
          })
        }

        // update the MobX state ONLY if the model or the synchronization status has changed
        const player = this.state.players[payload.userId]
        if (
          player &&
          (player.playerSize !== payload.playerSize ||
            !player.isSynced ||
            (payload.isAfk !== undefined && player.isAfk !== payload.isAfk))
        ) {
          if (this.syncTimers[payload.userId]) {
            clearTimeout(this.syncTimers[payload.userId])
            delete this.syncTimers[payload.userId]
          }
          runInAction(() => {
            player.playerSize = payload.playerSize
            player.isSynced = true
            if (payload.isAfk !== undefined) {
              player.isAfk = payload.isAfk
            }
          })
        }
      })
      .on('broadcast', {event: 'player_action'}, ({payload}) => {
        const current = this.liveTransforms.get(payload.userId) ?? {
          position: [0, 0, 0],
          aimPitch: 0,
          rotationY: 0,
          steer: 0,
          speed: 0,
          verticalSpeed: 0,
          isFlying: false,
          isInteracting: false,
          isShooting: false,
          isSitting: false,
          isPreparingJump: false,
          is3DSceneLocked: false,
          isAfk: false
        }

        if (payload.isInteracting !== undefined) {
          current.isInteracting = payload.isInteracting
        }
        if (payload.isShooting !== undefined) {
          current.isShooting = payload.isShooting
        }
        if (payload.isSitting !== undefined) {
          current.isSitting = payload.isSitting
        }
        if (payload.isPreparingJump !== undefined) {
          current.isPreparingJump = payload.isPreparingJump
        }
        if (payload.isFlying !== undefined) {
          current.isFlying = payload.isFlying
        }
        if (payload.is3DSceneLocked !== undefined) {
          current.is3DSceneLocked = payload.is3DSceneLocked
        }
        if (payload.isAfk !== undefined) {
          current.isAfk = payload.isAfk
        }

        this.liveTransforms.set(payload.userId, current)

        if (payload.isAfk !== undefined || payload.playerSize !== undefined) {
          runInAction(() => {
            const player = this.state.players[payload.userId]
            if (player) {
              if (payload.isAfk !== undefined) {
                player.isAfk = payload.isAfk
              }
              if (payload.playerSize !== undefined) {
                player.playerSize = payload.playerSize
              }
            }
          })
        }
      })
      .on('broadcast', {event: 'tetromino_move'}, ({payload}) => {
        const move = payload as TetrominoMovePayload
        if (!move?.seedKey || move.ownerId === this.myUserId) {
          return
        }
        runInAction(() => {
          const game = this.state.tetrominoGames[move.seedKey]
          // Приймаємо рух тільки від поточного власника коробки і для тієї ж активної фігури
          if (
            game &&
            game.ownerId === move.ownerId &&
            game.active.id === move.active.id
          ) {
            this.state.tetrominoGames[move.seedKey] = {
              ...game,
              active: move.active,
              soundEvent: move.soundEvent ?? null,
              lastPressedKey: move.lastPressedKey ?? null,
              updatedAt: Date.now() // фіксуємо локальний час отримання
            }
          }
        })
      })
      .on('broadcast', {event: 'tetromino_sync'}, ({payload}) => {
        const incoming = payload as TetrominoSyncPayload
        if (!incoming?.seedKey || incoming.ownerId === this.myUserId) {
          return
        }

        let shouldReassertOwnership: TetrominoSyncPayload | null = null

        runInAction(() => {
          const current = this.state.tetrominoGames[incoming.seedKey]
          if (
            current &&
            current.ownerId === this.myUserId &&
            incoming.ownerId !== null
          ) {
            // Якщо ми вже тримаємо коробку, а хтось намагається її перехопити —
            // вирішуємо конфлікт детерміновано за userId, без залежності від годинника
            if (this.myUserId < incoming.ownerId) {
              shouldReassertOwnership = current
              return
            }
          }
          this.state.tetrominoGames[incoming.seedKey] = {
            ...incoming,
            updatedAt: Date.now()
          }
        })

        if (shouldReassertOwnership) {
          this.broadcastRawTetrominoState(shouldReassertOwnership)
        }
      })
      .on('broadcast', {event: 'tetromino_request'}, ({payload}) => {
        const req = payload as {seedKey: string; requesterId: string}
        if (!req?.seedKey || req.requesterId === this.myUserId) {
          return
        }

        const game = this.state.tetrominoGames[req.seedKey]
        if (!game) {
          return
        }

        // Відповідає активний власник або будь-хто, хто має збережену дошку на паузі
        if (game.ownerId === this.myUserId || game.ownerId === null) {
          this.broadcastRawTetrominoState(game)
        }
      })
      .subscribe(async (status, err) => {
        runInAction(() => {
          this.state.debugInfo = {
            roomId,
            userId: this.myUserId,
            status,
            channelState: this.channel?.state ?? null,
            error: err ? `${err.name}: ${err.message}` : null,
            reconnectAttempts: this.reconnectAttempts,
            updatedAt: new Date().toISOString()
          }
        })

        if (status === 'SUBSCRIBED') {
          this.reconnectAttempts = 0
          if (this.connectWatchdogTimer) {
            clearTimeout(this.connectWatchdogTimer)
            this.connectWatchdogTimer = null
          }
          runInAction(() => {
            this.state.isConnected = true
          })
          await this.channel?.track({
            userId: this.myUserId,
            name: this.myName,
            is3DSceneLocked: this.lastSentState?.is3DSceneLocked ?? true,
            isAfk: this.state.myIsAfk,
            position: this.lastSentState?.position ?? initialData.position,
            aimPitch: this.lastSentState?.aimPitch ?? 0,
            rotationY: this.lastSentState?.rotationY ?? 0,
            playerSize: this.lastSentState?.playerSize ?? initialData.playerSize
          })
          this.scheduleSyncRetries()
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          this.clearSyncRetryTimers()
          runInAction(() => {
            this.state.isConnected = false
          })
          this.releaseRemoteTetrominoLocks()
          this.triggerReconnect()
        }
      })
    return () => this.disconnect()
  }

  sendTransform = ({
    position,
    aimPitch,
    rotationY,
    playerSize,
    isFlying,
    steer = 0,
    speed = 0,
    verticalSpeed = 0,
    isInteracting,
    isShooting,
    isSitting,
    isPreparingJump,
    is3DSceneLocked,
    isAfk
  }: {
    position: [number, number, number]
    aimPitch: number
    rotationY: number
    playerSize: PlayerSizeType[number]
    isFlying: boolean
    steer: number
    speed: number
    verticalSpeed: number
    isInteracting?: boolean
    isShooting?: boolean
    isSitting?: boolean
    isPreparingJump?: boolean
    is3DSceneLocked?: boolean
    isAfk?: boolean
  }): void => {
    const resolvedAfk = isAfk ?? this.state.myIsAfk
    this.lastSentState = {
      ...(this.lastSentState ?? {
        isInteracting: false,
        isShooting: false,
        isSitting: false,
        isPreparingJump: false,
        is3DSceneLocked: true,
        isAfk: resolvedAfk
      }),
      position,
      aimPitch,
      rotationY,
      steer,
      speed,
      verticalSpeed,
      isFlying,
      ...(isInteracting !== undefined && {isInteracting}),
      ...(isShooting !== undefined && {isShooting}),
      ...(isSitting !== undefined && {isSitting}),
      ...(isPreparingJump !== undefined && {isPreparingJump}),
      ...(is3DSceneLocked !== undefined && {is3DSceneLocked}),
      isAfk: resolvedAfk,
      playerSize
    }
    if (!this.state.isConnected) {
      return
    }
    // if you have joined a room and are standing still, the very first 'player_move' packet
    // from another player will provide their actual 'is3DSceneLocked: false' and 'speed' values,
    // instantly triggering the walking animation
    this.channel?.send({
      type: 'broadcast',
      event: 'player_move',
      payload: {
        userId: this.myUserId,
        position: [
          round3(position[0]),
          round3(position[1]),
          round3(position[2])
        ],
        aimPitch: round2(aimPitch),
        rotationY: round2(rotationY),
        playerSize,
        isFlying,
        steer: round2(steer),
        speed: round2(speed),
        verticalSpeed: round2(verticalSpeed),
        is3DSceneLocked,
        isAfk: resolvedAfk
      }
    })
  }

  sendAction = (action: {
    isInteracting?: boolean
    isShooting?: boolean
    isSitting?: boolean
    isPreparingJump?: boolean
    isFlying?: boolean
    is3DSceneLocked?: boolean
    isAfk?: boolean
    playerSize?: PlayerSizeType[number]
  }): void => {
    // Оновлюємо реактивний стан для власного RoomHud
    if (action.isAfk !== undefined && this.state.myIsAfk !== action.isAfk) {
      runInAction(() => {
        this.state.myIsAfk = action.isAfk!
      })
    }

    let sizeChanged = false
    if (this.lastSentState) {
      const state = this.lastSentState
      let changed = false

      if (
        action.isInteracting !== undefined &&
        state.isInteracting !== action.isInteracting
      ) {
        state.isInteracting = action.isInteracting
        changed = true
      }
      if (
        action.isShooting !== undefined &&
        state.isShooting !== action.isShooting
      ) {
        state.isShooting = action.isShooting
        changed = true
      }
      if (
        action.isSitting !== undefined &&
        state.isSitting !== action.isSitting
      ) {
        state.isSitting = action.isSitting
        changed = true
      }
      if (
        action.isPreparingJump !== undefined &&
        state.isPreparingJump !== action.isPreparingJump
      ) {
        state.isPreparingJump = action.isPreparingJump
        changed = true
      }
      if (action.isFlying !== undefined && state.isFlying !== action.isFlying) {
        state.isFlying = action.isFlying
        changed = true
      }
      if (
        action.is3DSceneLocked !== undefined &&
        state.is3DSceneLocked !== action.is3DSceneLocked
      ) {
        state.is3DSceneLocked = action.is3DSceneLocked
        changed = true
      }
      if (action.isAfk !== undefined && state.isAfk !== action.isAfk) {
        state.isAfk = action.isAfk
        changed = true
      }
      if (
        action.playerSize !== undefined &&
        state.playerSize !== action.playerSize
      ) {
        state.playerSize = action.playerSize
        changed = true
        sizeChanged = true
      }

      if (!changed) {
        return
      }
    }
    if (!this.state.isConnected) {
      return
    }
    this.channel?.send({
      type: 'broadcast',
      event: 'player_action',
      payload: {userId: this.myUserId, ...action}
    })

    // Оновлюємо presence при зміні моделі, щоб нові учасники кімнати бачили актуальний розмір
    if (sizeChanged && this.lastSentState) {
      void this.channel?.track({
        userId: this.myUserId,
        name: this.myName,
        is3DSceneLocked: this.lastSentState.is3DSceneLocked,
        isAfk: this.state.myIsAfk,
        position: this.lastSentState.position,
        aimPitch: this.lastSentState.aimPitch,
        rotationY: this.lastSentState.rotationY,
        playerSize: this.lastSentState.playerSize
      })
    }
  }

  get currentUserId(): string {
    return this.myUserId
  }

  get currentUserName(): string {
    return this.myName
  }

  canClaimTetromino = (seedKey: string): boolean => {
    const game = this.state.tetrominoGames[seedKey]
    return !game?.ownerId || game.ownerId === this.myUserId
  }

  sendTetrominoMove = (
    data: Omit<TetrominoMovePayload, 'ownerId' | 'updatedAt'>
  ): void => {
    const existing = this.state.tetrominoGames[data.seedKey]
    if (existing?.ownerId && existing.ownerId !== this.myUserId) {
      return
    }

    const payload: TetrominoMovePayload = {
      ...data,
      ownerId: this.myUserId,
      updatedAt: Date.now()
    }

    // Оновлюємо локальний кеш без тригера реактивності MobX для самого хоста
    if (existing) {
      existing.active = payload.active
      existing.updatedAt = payload.updatedAt
    }

    if (!this.state.isConnected) {
      return
    }

    this.channel?.send({
      type: 'broadcast',
      event: 'tetromino_move',
      payload
    })
  }

  sendTetrominoState = (
    data: Omit<TetrominoSyncPayload, 'ownerId' | 'ownerName' | 'updatedAt'> & {
      releaseControl?: boolean
    }
  ): void => {
    const existing = this.state.tetrominoGames[data.seedKey]

    // Забороняємо перезапис, якщо коробку вже тримає інший гравець
    if (existing?.ownerId && existing.ownerId !== this.myUserId) {
      return
    }

    const {releaseControl, ...rest} = data
    const nextOwnerId = releaseControl ? null : this.myUserId
    const payload: TetrominoSyncPayload = {
      ...rest,
      ownerId: nextOwnerId,
      ownerName: releaseControl ? null : this.myName,
      updatedAt: Date.now()
    }

    // Обов'язково через runInAction при створенні запису або зміні власника
    if (!existing || existing.ownerId !== nextOwnerId) {
      runInAction(() => {
        this.state.tetrominoGames[data.seedKey] = payload
      })
    } else {
      this.state.tetrominoGames[data.seedKey] = payload
    }

    if (!this.state.isConnected) {
      return
    }

    this.channel?.send({
      type: 'broadcast',
      event: 'tetromino_sync',
      payload
    })
  }

  broadcastRawTetrominoState = (payload: TetrominoSyncPayload): void => {
    if (!this.state.isConnected) {
      return
    }
    this.channel?.send({
      type: 'broadcast',
      event: 'tetromino_sync',
      payload: {
        ...payload,
        soundEvent: null, // Не програємо старий звук для новачка
        updatedAt: Date.now()
      }
    })
  }

  requestTetrominoState = (seedKey: string): void => {
    if (!this.state.isConnected) {
      return
    }
    this.channel?.send({
      type: 'broadcast',
      event: 'tetromino_request',
      payload: {seedKey, requesterId: this.myUserId}
    })
  }

  get roomSummary() {
    const otherPlayers = Object.values(this.state.players)

    // Об'єднуємо поточного гравця та інших учасників
    const allPlayers = [
      {
        userId: this.myUserId,
        name: this.myName,
        isMe: true,
        isSynced: true,
        isAfk: this.state.myIsAfk
      },
      ...otherPlayers.map(p => ({
        userId: p.userId,
        name: p.name,
        isMe: false,
        isSynced: p.isSynced ?? false,
        isAfk: Boolean(p.isAfk)
      }))
    ]

    // Визначаємо, хто зараз грає в коробку (якщо є активна гра)
    const activeGames = Object.values(this.state.tetrominoGames).filter(
      g => g.ownerId !== null
    )

    return {
      isConnected: this.state.isConnected,
      isOnline: this.state.isOnline,
      totalCount: allPlayers.length,
      players: allPlayers,
      activeGames
    }
  }
  disconnect = (): void => {
    this.lastConnectArgs = null
    this.clearAllTimers()
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline)
      window.removeEventListener('offline', this.handleOffline)
      window.removeEventListener('pagehide', this.handlePageHide)
      window.removeEventListener('pageshow', this.handlePageShow)
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange
      )
    }

    Object.values(this.syncTimers).forEach(clearTimeout)
    this.syncTimers = {}
    this.liveTransforms.clear()
    if (this.channel) {
      this.supabase.removeChannel(this.channel)
      this.channel = null
    }
    runInAction(() => {
      this.state.isConnected = false
      this.state.myIsAfk = false
      this.state.players = {}
      this.state.tetrominoGames = {}
    })
  }
}

const [CoopContext, useCoopStore] = createUseStore<CoopStore>()
export {CoopContext, useCoopStore}
