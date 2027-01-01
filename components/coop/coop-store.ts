// oxlint-disable typescript/no-non-null-assertion
'use client'

import {CardVisualType, PlayerSizeType} from '@/components/cards/types'
import {createUseStore} from '@/utils/mobx-utils/create-use-store'
import {createClient} from '@/utils/supabase-utils/supabase-browser'
import {getPlayerStartPosition} from '@scene/utils/helpers'
import {RealtimeChannel} from '@supabase/supabase-js'
import {makeAutoObservable, runInAction} from 'mobx'

const MAX_SESSION_BROADCASTS = 20000 // ~20–40 min of active movement per session

const round2 = (n: number) => Math.round(n * 100) / 100
const round3 = (n: number) => Math.round(n * 1000) / 1000

export interface CoopDebugInfo {
  roomId: string | null
  userId: string
  status: string
  channelState: string | null
  error: string | null
  reconnectAttempts: number
  sessionBroadcasts: number // number of packets sent during the session
  sessionBroadcastLimit: number // limit (MAX_SESSION_BROADCASTS)
  currentHz: number // current frequency (0, 8.3, 12.5, or 20)
  updatedAt: string
}

// lightweight figure movement packet (excluding `board` and `placedCats` — ~80 bytes)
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
  lastPressedKey?: string | null // For example: 'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'KeyM', 'KeyP'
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
  ownerId: string | null // who is playing right now (!isPaused)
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
  quotaPercent?: number // 0..100
  isOnPause?: boolean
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
  isSpectating: boolean
}

interface CoopState {
  isConnected: boolean
  isOnline: boolean
  myIsAfk: boolean
  isSessionLimitReached: boolean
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
    isSessionLimitReached: false,
    players: {},
    tetrominoGames: {},
    debugInfo: {
      roomId: null,
      userId: '',
      status: 'IDLE',
      channelState: null,
      error: null,
      reconnectAttempts: 0,
      sessionBroadcasts: 0,
      sessionBroadcastLimit: MAX_SESSION_BROADCASTS,
      currentHz: 0,
      updatedAt: new Date().toISOString()
    }
  }

  private lastDebugSyncTime = 0

  private sessionBroadcastCount = 0

  private lastBroadcastedQuotaStep = 100 // starting at 100%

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

  private getQuotaPercent = (): number => {
    const remainingRatio =
      1 - this.sessionBroadcastCount / MAX_SESSION_BROADCASTS
    return Math.max(0, Math.min(100, Math.round(remainingRatio * 100)))
  }

  /**
   * Since `this.state.debugInfo.sessionBroadcasts` is already updated
   * reactively via `syncDebugTrafficStats`, the `myQuotaPercent` getter should
   * rely specifically on `this.state.debugInfo` so that
   * components wrapped in `observer(...)` can
   * see the percentage changes on the screen.
   */
  get myQuotaPercent(): number {
    const {sessionBroadcasts, sessionBroadcastLimit} = this.state.debugInfo
    if (sessionBroadcastLimit <= 0) {
      return 0
    }
    const remainingRatio = 1 - sessionBroadcasts / sessionBroadcastLimit
    return Math.max(0, Math.min(100, Math.round(remainingRatio * 100)))
  }

  private maybeSyncQuotaStep = (): void => {
    const percent = this.getQuotaPercent()
    const currentStep = Math.ceil(percent / 10) * 10 // update every 10%

    if (currentStep !== this.lastBroadcastedQuotaStep) {
      this.lastBroadcastedQuotaStep = currentStep
      if (this.state.isConnected && this.hasRemotePlayers) {
        this.channel?.send({
          type: 'broadcast',
          event: 'player_action',
          payload: {
            userId: this.myUserId,
            quotaPercent: currentStep
          }
        })
      }
    }
  }

  private syncDebugTrafficStats = (force = false): void => {
    const now = performance.now()
    if (!force && now - this.lastDebugSyncTime < 1000) {
      return
    }
    this.lastDebugSyncTime = now

    const interval = this.recommendedSendInterval
    const currentHz =
      interval === Infinity || this.state.isSessionLimitReached
        ? 0
        : Number((1 / interval).toFixed(1))

    runInAction(() => {
      this.state.debugInfo.sessionBroadcasts = this.sessionBroadcastCount
      this.state.debugInfo.currentHz = currentHz
      this.state.debugInfo.updatedAt = new Date().toISOString()
    })
  }

  private safeBroadcast = (event: string, payload: object): void => {
    if (!this.state.isConnected || !this.channel || !this.hasRemotePlayers) {
      return
    }

    if (this.sessionBroadcastCount >= MAX_SESSION_BROADCASTS) {
      if (!this.state.isSessionLimitReached) {
        runInAction(() => {
          this.state.isSessionLimitReached = true
        })
        this.syncDebugTrafficStats(true) // so that currentHz drops instantly to 0
        // send one final stop packet so that the running animation doesn't get stuck for friends
        this.channel.send({
          type: 'broadcast',
          event: 'player_move',
          payload: {
            userId: this.myUserId,
            position: this.lastSentState?.position ?? [0, 0, 0],
            aimPitch: this.lastSentState?.aimPitch ?? 0,
            rotationY: this.lastSentState?.rotationY ?? 0,
            playerSize: this.lastSentState?.playerSize ?? 'human',
            isFlying: false,
            steer: 0,
            speed: 0,
            verticalSpeed: 0,
            is3DSceneLocked: this.lastSentState?.is3DSceneLocked ?? false,
            isAfk: this.state.myIsAfk,
            isSpectating: true
          }
        })
      }
      return
    }

    this.sessionBroadcastCount++
    this.maybeSyncQuotaStep()
    this.syncDebugTrafficStats()
    this.channel.send({
      type: 'broadcast',
      event,
      payload
    })
  }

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
      liveTransforms: false,
      recommendedSendInterval: false,
      recommendedSmoothRate: false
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
          !this.hasRemotePlayers // `!this.hasRemotePlayers` needed in case the `presence` -> `sync` event following a connection is delayed, or the packet is lost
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

    // if currently in Spectator Mode (limit reached), send the spectator state
    if (this.state.isSessionLimitReached) {
      this.channel?.send({
        type: 'broadcast',
        event: 'player_move',
        payload: {
          userId: this.myUserId,
          position: this.lastSentState.position,
          aimPitch: this.lastSentState.aimPitch,
          rotationY: this.lastSentState.rotationY,
          playerSize: this.lastSentState.playerSize,
          isFlying: false,
          steer: 0,
          speed: 0,
          verticalSpeed: 0,
          is3DSceneLocked: this.lastSentState?.is3DSceneLocked ?? false,
          isAfk: this.state.myIsAfk,
          isSpectating: true
        }
      })
      this.channel?.send({
        type: 'broadcast',
        event: 'player_action',
        payload: {
          userId: this.myUserId,
          quotaPercent: 0,
          isSpectating: true
        }
      })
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
    this.sendAction({
      ...actions,
      quotaPercent: this.getQuotaPercent()
    })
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
        this.reconnectAttempts = 0 // Resetting the delay because the user has just returned.
        this.triggerReconnect()
      } else {
        // The socket is active, but events might have been missed during sleep — updating the state.
        this.scheduleSyncRetries(true)
      }
    }
  }

  private handlePageHide = (event: PageTransitionEvent): void => {
    // immediately notify the server that the player has left, so as not to wait for a socket timeout.
    if (this.channel) {
      void this.channel.untrack()
    }

    // if the page is NOT stored in the browser cache (e.g., upon closing the tab), we perform a full disconnect.
    if (!event.persisted) {
      this.disconnect()
    } else {
      // if the page enters the bfcache (navigation on iOS), we pause without losing `lastConnectArgs`.
      this.clearAllTimers()
      runInAction(() => {
        this.state.isConnected = false
      })
      this.releaseRemoteTetrominoLocks()
    }
  }

  private handlePageShow = (event: PageTransitionEvent): void => {
    // if the page was restored from the bfcache, reconnect to the room.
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
      isSpectating: false,
      playerSize: initialData.playerSize
    }

    if (this.channel) {
      this.supabase.removeChannel(this.channel)
      this.channel = null
    }

    /**
     * if a "silent" disconnection occurred and `triggerReconnect()` restarted `connect()`,
     * `this.state.players` might still contain "ghosts" of players
     * who left the room precisely while you were disconnected.
     */
    this.liveTransforms.clear()

    this.channel = this.supabase.channel(`coop:${roomId}`, {
      config: {presence: {key: this.myUserId}}
    })

    // a safeguard in case .subscribe() hangs and fails to respond within 7 seconds
    if (this.connectWatchdogTimer) {
      clearTimeout(this.connectWatchdogTimer)
    }
    this.connectWatchdogTimer = setTimeout(() => {
      if (!this.state.isConnected && this.state.isOnline) {
        this.triggerReconnect()
      }
    }, 7000)

    // checking the actual state of the socket once every 10 seconds ("silent" disconnection)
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
                  isAfk: Boolean(p.isAfk ?? false),
                  isOnPause: Boolean(p.is3DSceneLocked ?? true),
                  quotaPercent: p.quotaPercent ?? 100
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
                  isAfk: existingLive?.isAfk ?? Boolean(p.isAfk ?? false),
                  isSpectating:
                    existingLive?.isSpectating ??
                    Boolean(p.isSpectating ?? false)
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

          // clear the box if its owner has left the room.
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

        // instantly update currentHz in debugInfo after the number of players changes
        this.syncDebugTrafficStats(true)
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
          prev.isSpectating = payload.isSpectating ?? false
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
            isAfk: payload.isAfk ?? false,
            isSpectating: payload.isSpectating ?? false
          })
        }

        // update the MobX state ONLY if the model or the synchronization status has changed
        const player = this.state.players[payload.userId]
        if (
          player &&
          (player.playerSize !== payload.playerSize ||
            !player.isSynced ||
            (payload.isAfk !== undefined && player.isAfk !== payload.isAfk) ||
            (payload.is3DSceneLocked !== undefined &&
              player.isOnPause !== payload.is3DSceneLocked))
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
            if (payload.is3DSceneLocked !== undefined) {
              player.isOnPause = payload.is3DSceneLocked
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
          isAfk: false,
          isSpectating: false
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
        if (payload.isSpectating !== undefined) {
          current.isSpectating = payload.isSpectating
        }

        this.liveTransforms.set(payload.userId, current)

        if (
          payload.isAfk !== undefined ||
          payload.playerSize !== undefined ||
          payload.quotaPercent !== undefined ||
          payload.is3DSceneLocked !== undefined
        ) {
          runInAction(() => {
            const player = this.state.players[payload.userId]
            if (player) {
              if (payload.isAfk !== undefined) {
                player.isAfk = payload.isAfk
              }
              if (payload.playerSize !== undefined) {
                player.playerSize = payload.playerSize
              }
              if (payload.quotaPercent !== undefined) {
                player.quotaPercent = payload.quotaPercent
              }
              if (payload.is3DSceneLocked !== undefined) {
                player.isOnPause = payload.is3DSceneLocked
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
          // We accept movement only from the current owner of the box and for the same active piece.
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
              updatedAt: Date.now() // record the local time of receipt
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
            // if we are already holding the box, and someone else tries to take it —
            // we resolve the conflict deterministically based on userId, without relying on the clock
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

        // The active owner or anyone who has a saved board on pause responds.
        if (game.ownerId === this.myUserId || game.ownerId === null) {
          this.broadcastRawTetrominoState(game)
        }
      })
      .subscribe(async (status, err) => {
        runInAction(() => {
          this.state.debugInfo = {
            ...this.state.debugInfo,
            roomId,
            userId: this.myUserId,
            status,
            channelState: this.channel?.state ?? null,
            error: err ? `${err.name}: ${err.message}` : null,
            reconnectAttempts: this.reconnectAttempts,
            sessionBroadcasts: this.sessionBroadcastCount,
            sessionBroadcastLimit: MAX_SESSION_BROADCASTS,
            currentHz:
              status === 'SUBSCRIBED' ? this.state.debugInfo.currentHz : 0,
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
            playerSize:
              this.lastSentState?.playerSize ?? initialData.playerSize,
            quotaPercent: this.getQuotaPercent()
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

  resetSessionBroadcastLimit = (): void => {
    this.sessionBroadcastCount = 0
    this.lastBroadcastedQuotaStep = 100
    this.syncDebugTrafficStats(true)
    if (this.state.isSessionLimitReached) {
      runInAction(() => {
        this.state.isSessionLimitReached = false
      })
      // sync the current position right away so other players can see where I am
      this.broadcastMyCurrentState()
    }

    // informing other participants in the room that my session quota has reset
    if (this.state.isConnected && this.hasRemotePlayers) {
      this.channel?.send({
        type: 'broadcast',
        event: 'player_action',
        payload: {
          userId: this.myUserId,
          quotaPercent: 100,
          isSpectating: false // instantly hides the 3D "spectating" tile
        }
      })
    }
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
    // if `isAfk: false` is explicitly passed to `sendTransform` (for example, during movement in `BaseCharacter`),
    // update our own reactive status `myIsAfk` and reset the session limit
    if (isAfk !== undefined && this.state.myIsAfk !== isAfk) {
      runInAction(() => {
        this.state.myIsAfk = isAfk
      })
    }

    const resolvedAfk = isAfk ?? this.state.myIsAfk
    this.lastSentState = {
      ...(this.lastSentState ?? {
        isInteracting: false,
        isShooting: false,
        isSitting: false,
        isPreparingJump: false,
        is3DSceneLocked: true,
        isAfk: resolvedAfk,
        isSpectating: false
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
    this.safeBroadcast('player_move', {
      userId: this.myUserId,
      position: [round3(position[0]), round3(position[1]), round3(position[2])],
      aimPitch: round2(aimPitch),
      rotationY: round2(rotationY),
      playerSize,
      isFlying,
      steer: round2(steer),
      speed: round2(speed),
      verticalSpeed: round2(verticalSpeed),
      is3DSceneLocked,
      isAfk: resolvedAfk,
      isSpectating: false // <-- явний сигнал, що ми в активному тілі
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
    quotaPercent?: number
  }): void => {
    // updating the reactive state for our custom RoomHud, even in solo mode
    if (action.isAfk !== undefined && this.state.myIsAfk !== action.isAfk) {
      runInAction(() => {
        this.state.myIsAfk = action.isAfk!
      })
    }

    let sizeChanged = false
    if (this.lastSentState) {
      const state = this.lastSentState
      let changed = action.quotaPercent !== undefined // guarantees transmission upon explicit quota transfer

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

    // update presence when the model changes, even in solo mode,
    // so that the next player loads the correct model immediately upon joining
    if (sizeChanged && this.lastSentState) {
      void this.channel?.track({
        userId: this.myUserId,
        name: this.myName,
        is3DSceneLocked: this.lastSentState.is3DSceneLocked,
        isAfk: this.state.myIsAfk,
        position: this.lastSentState.position,
        aimPitch: this.lastSentState.aimPitch,
        rotationY: this.lastSentState.rotationY,
        playerSize: this.lastSentState.playerSize,
        quotaPercent: this.getQuotaPercent()
      })
    }

    // do not send broadcast messages if there is no one else in the room
    if (!this.hasRemotePlayers) {
      return
    }

    const isCriticalStatusChange =
      action.isAfk !== undefined || action.is3DSceneLocked !== undefined

    if (this.state.isSessionLimitReached && isCriticalStatusChange) {
      // only send the change in pause/AFK status so that other players can see the current state
      this.channel?.send({
        type: 'broadcast',
        event: 'player_action',
        payload: {
          userId: this.myUserId,
          ...(action.isAfk !== undefined && {isAfk: action.isAfk}),
          ...(action.is3DSceneLocked !== undefined && {
            is3DSceneLocked: action.is3DSceneLocked
          })
        }
      })
      return
    }

    this.safeBroadcast('player_action', {userId: this.myUserId, ...action})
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

    // Updating the local cache without triggering MobX reactivity for the host itself
    if (existing) {
      existing.active = payload.active
      existing.updatedAt = payload.updatedAt
    }

    if (!this.state.isConnected || !this.hasRemotePlayers) {
      return
    }

    this.safeBroadcast('tetromino_move', payload)
  }

  sendTetrominoState = (
    data: Omit<TetrominoSyncPayload, 'ownerId' | 'ownerName' | 'updatedAt'> & {
      releaseControl?: boolean
    }
  ): void => {
    const existing = this.state.tetrominoGames[data.seedKey]

    // Overwriting is prohibited if another player is already holding the box.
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

    // Must be done via `runInAction` when creating a record or changing the owner.
    if (!existing || existing.ownerId !== nextOwnerId) {
      runInAction(() => {
        this.state.tetrominoGames[data.seedKey] = payload
      })
    } else {
      this.state.tetrominoGames[data.seedKey] = payload
    }

    if (!this.state.isConnected || !this.hasRemotePlayers) {
      return
    }

    this.safeBroadcast('tetromino_sync', payload)
  }

  broadcastRawTetrominoState = (payload: TetrominoSyncPayload): void => {
    if (!this.state.isConnected) {
      return
    }
    this.safeBroadcast('tetromino_sync', {
      ...payload,
      soundEvent: null, // won't settle for an outdated sound for a beginner.
      updatedAt: Date.now()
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

    // Bringing together the current player and other participants
    const allPlayers = [
      {
        userId: this.myUserId,
        name: this.myName,
        isMe: true,
        isSynced: true,
        isAfk: this.state.myIsAfk,
        isOnPause: Boolean(this.lastSentState?.is3DSceneLocked ?? true),
        quotaPercent: this.myQuotaPercent
      },
      ...otherPlayers.map(p => ({
        userId: p.userId,
        name: p.name,
        isMe: false,
        isSynced: p.isSynced ?? false,
        isAfk: Boolean(p.isAfk),
        isOnPause: Boolean(p.isOnPause),
        quotaPercent: p.quotaPercent ?? 100
      }))
    ]

    // Determine who is currently playing in the court (if a game is in progress)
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

  get remotePlayersCount(): number {
    return this.liveTransforms.size
  }

  // reactive computed: changes only when transitioning between 0 and 1+ players
  get hasRemotePlayers(): boolean {
    return Object.keys(this.state.players).length > 0
  }

  /**
   *   Non-reactive O(1) getter for use inside a 60 FPS `useFrame` loop
   *
   *   Adaptive frequency based on the number of players in Presence:
   *   • 2 players in the room → 0.05(20 Hz)  (maximum smoothness)
   *   • 3–5 players → 0.08(12–15 Hz) (interpolation 1 - Math.exp(-15 * delta) will still smooth out the movement, imperceptibly to the eye)
   *   • 6+ players → 0.12(8–10 Hz)
   */
  get recommendedSendInterval(): number {
    const count = this.liveTransforms.size
    if (count === 0) {
      return Infinity
    }
    if (count === 1) {
      return 0.05 // 20 Hz for two-player gaming (maximum smoothness)
    }
    if (count <= 4) {
      return 0.08 // 12.5 Hz for 3–5 players (interpolation 1 - Math.exp(-15 * delta) will still smooth out the movement, imperceptibly to the eye)
    }
    return 0.12 // ~8 Hz for 6+ players
  }
  get recommendedSmoothRate(): number {
    const count = this.liveTransforms.size
    if (count <= 1) {
      return 15
    }
    if (count <= 4) {
      return 10
    }
    return 7.5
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
    this.sessionBroadcastCount = 0
    this.lastBroadcastedQuotaStep = 100
    runInAction(() => {
      this.state.debugInfo.sessionBroadcasts = 0
      this.state.debugInfo.currentHz = 0
      this.state.isSessionLimitReached = false
      this.state.isConnected = false
      this.state.myIsAfk = false
      this.state.players = {}
      this.state.tetrominoGames = {}
    })
  }
}

const [CoopContext, useCoopStore] = createUseStore<CoopStore>()
export {CoopContext, useCoopStore}
