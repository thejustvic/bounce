'use client'

import {PlayerSizeType} from '@/components/cards/types'
import {createUseStore} from '@/utils/mobx-utils/create-use-store'
import {createClient} from '@/utils/supabase-utils/supabase-browser'
import {RealtimeChannel} from '@supabase/supabase-js'
import {makeAutoObservable, runInAction} from 'mobx'

// rare data that triggers a React re-render (model change or input/output)
export interface CoopPlayer {
  userId: string
  name: string
  playerSize: PlayerSizeType[number]
  isSynced?: boolean
}

// high-frequency data (20 Hz) and actions are stored in a standard Map, without MobX reactivity
export interface LivePlayerTransform {
  position: [number, number, number]
  rotationY: number
  steer: number
  speed: number
  verticalSpeed: number
  isFlying: boolean
  isShooting: boolean
  isSitting: boolean
  isPreparingJump: boolean
  is3DSceneLocked: boolean
}

interface CoopState {
  isConnected: boolean
  players: Record<string, CoopPlayer>
}

export class CoopStore {
  state: CoopState = {
    isConnected: false,
    players: {}
  }

  // a standard Map outside of 'makeAutoObservable' — 0 re-renders when coordinates and actions are updated
  liveTransforms = new Map<string, LivePlayerTransform>()

  private supabase = createClient()
  private channel: RealtimeChannel | null = null
  private myUserId: string
  private myName: string
  private syncTimers: Record<string, ReturnType<typeof setTimeout>> = {}

  private lastSentState: {
    position: [number, number, number]
    rotationY: number
    playerSize: PlayerSizeType[number]
    isFlying: boolean
  } | null = null

  constructor(userId: string, userName: string) {
    this.myUserId = userId
    this.myName = userName
    makeAutoObservable(this, {
      liveTransforms: false
    })
  }

  connect = (
    roomId: string,
    initialData: {
      position: [number, number, number]
      playerSize: PlayerSizeType[number]
    }
  ): (() => void) => {
    this.lastSentState = {
      position: initialData.position,
      rotationY: 0,
      playerSize: initialData.playerSize,
      isFlying: false
    }

    this.channel = this.supabase.channel(`coop:${roomId}`, {
      config: {presence: {key: this.myUserId}}
    })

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
                  isSynced: false
                }

                // initialize the initial coordinates in liveTransforms
                this.liveTransforms.set(id, {
                  position: p.position ?? [0, 0, 0],
                  rotationY: p.rotationY ?? 0,
                  steer: p.steer ?? 0,
                  speed: p.speed ?? 0,
                  verticalSpeed: p.verticalSpeed ?? 0,
                  isFlying: Boolean(p.isFlying),
                  isShooting: false,
                  isSitting: false,
                  isPreparingJump: false,
                  is3DSceneLocked: Boolean(p.is3DSceneLocked ?? true)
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

          // clean up liveTransforms and timers for players who have left
          for (const id of Array.from(this.liveTransforms.keys())) {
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
        if (someoneElseJoined && this.lastSentState) {
          const {position, rotationY, playerSize, isFlying} = this.lastSentState
          this.sendTransform(position, rotationY, playerSize, isFlying)
        }
      })
      .on('broadcast', {event: 'player_move'}, ({payload}) => {
        // write high-frequency data directly to a Map without triggering React re-renders
        const prev = this.liveTransforms.get(payload.userId)
        this.liveTransforms.set(payload.userId, {
          position: payload.position,
          rotationY: payload.rotationY,
          steer: payload.steer ?? prev?.steer ?? 0,
          speed: payload.speed ?? prev?.speed ?? 0,
          verticalSpeed: payload.verticalSpeed ?? prev?.verticalSpeed ?? 0,
          isFlying: payload.isFlying ?? prev?.isFlying ?? false,
          isShooting: prev?.isShooting ?? false,
          isSitting: prev?.isSitting ?? false,
          isPreparingJump: prev?.isPreparingJump ?? false,
          is3DSceneLocked: prev?.is3DSceneLocked ?? false
        })

        // update the MobX state ONLY if the model or the synchronization status has changed
        const player = this.state.players[payload.userId]
        if (
          player &&
          (player.playerSize !== payload.playerSize || !player.isSynced)
        ) {
          if (this.syncTimers[payload.userId]) {
            clearTimeout(this.syncTimers[payload.userId])
            delete this.syncTimers[payload.userId]
          }
          runInAction(() => {
            player.playerSize = payload.playerSize
            player.isSynced = true
          })
        }
      })
      .on('broadcast', {event: 'player_action'}, ({payload}) => {
        // updating actions directly in the Map (0 React re-renders)
        const current = this.liveTransforms.get(payload.userId)
        if (current) {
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
        }
      })
      .subscribe(async status => {
        if (status === 'SUBSCRIBED') {
          runInAction(() => {
            this.state.isConnected = true
          })
          await this.channel?.track({
            userId: this.myUserId,
            name: this.myName,
            is3DSceneLocked: true,
            position: initialData.position,
            rotationY: 0,
            playerSize: initialData.playerSize
          })
        }
      })

    return () => this.disconnect()
  }

  sendTransform = (
    position: [number, number, number],
    rotationY: number,
    playerSize: PlayerSizeType[number],
    isFlying: boolean,
    steer = 0,
    speed = 0,
    verticalSpeed = 0
  ): void => {
    this.lastSentState = {position, rotationY, playerSize, isFlying}
    if (!this.state.isConnected) {
      return
    }
    this.channel?.send({
      type: 'broadcast',
      event: 'player_move',
      payload: {
        userId: this.myUserId,
        position,
        rotationY,
        playerSize,
        isFlying,
        steer,
        speed,
        verticalSpeed
      }
    })
  }

  sendAction = (action: {
    isShooting?: boolean
    isSitting?: boolean
    isPreparingJump?: boolean
    isFlying?: boolean
    is3DSceneLocked?: boolean
  }): void => {
    if (!this.state.isConnected) {
      return
    }
    this.channel?.send({
      type: 'broadcast',
      event: 'player_action',
      payload: {userId: this.myUserId, ...action}
    })
  }

  disconnect = (): void => {
    Object.values(this.syncTimers).forEach(clearTimeout)
    this.syncTimers = {}
    this.liveTransforms.clear()
    this.channel?.unsubscribe()
    this.channel = null
    runInAction(() => {
      this.state.isConnected = false
      this.state.players = {}
    })
  }
}

const [CoopContext, useCoopStore] = createUseStore<CoopStore>()
export {CoopContext, useCoopStore}
