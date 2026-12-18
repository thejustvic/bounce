'use client'

import {PlayerSizeType} from '@/components/cards/types'
import {createUseStore} from '@/utils/mobx-utils/create-use-store'
import {createClient} from '@/utils/supabase-utils/supabase-browser'
import {RealtimeChannel} from '@supabase/supabase-js'
import {makeAutoObservable, runInAction} from 'mobx'

export interface CoopPlayer {
  userId: string
  name: string
  position: [number, number, number]
  rotationY: number
  playerSize: PlayerSizeType[number]
  isFlying?: boolean
  isShooting?: boolean
  isSitting?: boolean
  isPreparingJump?: boolean
  steer?: number // front wheel steering angle (-0.65 ... 0.65)
  is3DSceneLocked?: boolean
  isSynced?: boolean
  isBraking?: boolean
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

  private supabase = createClient()
  private channel: RealtimeChannel | null = null
  private myUserId: string
  private myName: string

  private lastSentState: {
    position: [number, number, number]
    rotationY: number
    playerSize: PlayerSizeType[number]
    isFlying: boolean
  } | null = null

  constructor(userId: string, userName: string) {
    this.myUserId = userId
    this.myName = userName
    makeAutoObservable(this)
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
        const presenceState = this.channel?.presenceState<CoopPlayer>() || {}
        runInAction(() => {
          const active: Record<string, CoopPlayer> = {}
          for (const id in presenceState) {
            if (id !== this.myUserId && presenceState[id][0]) {
              const existing = this.state.players[id]
              // if the player is already in the state, we save their current data (along with `isSynced: true`)
              // if this is a new player (existing === undefined), set isSynced to false
              active[id] = existing
                ? {...presenceState[id][0], ...existing}
                : {...presenceState[id][0], isSynced: false}
            }
          }
          this.state.players = active
        })
      })
      .on('presence', {event: 'join'}, ({newPresences}) => {
        // if someone else joins, we send them our current position and the state of the switch
        const someoneElseJoined = newPresences.some(
          p => p.userId !== this.myUserId
        )
        if (someoneElseJoined && this.lastSentState) {
          const {position, rotationY, playerSize, isFlying} = this.lastSentState
          this.sendTransform(position, rotationY, playerSize, isFlying)
        }
      })
      .on('broadcast', {event: 'player_move'}, ({payload}) => {
        runInAction(() => {
          const player = this.state.players[payload.userId]
          if (player) {
            player.position = payload.position
            player.rotationY = payload.rotationY
            player.playerSize = payload.playerSize
            player.isFlying = payload.isFlying
            player.isSynced = true
            if (payload.steer !== undefined) {
              player.steer = payload.steer
            }
          }
        })
      })
      .on('broadcast', {event: 'player_action'}, ({payload}) => {
        runInAction(() => {
          const player = this.state.players[payload.userId]
          if (player) {
            if (payload.isShooting !== undefined) {
              player.isShooting = payload.isShooting
            }
            if (payload.isSitting !== undefined) {
              player.isSitting = payload.isSitting
            }
            if (payload.isPreparingJump !== undefined) {
              player.isPreparingJump = payload.isPreparingJump
            }
            if (payload.is3DSceneLocked !== undefined) {
              player.is3DSceneLocked = payload.is3DSceneLocked
            }
            if (payload.isBraking !== undefined) {
              player.isBraking = payload.isBraking
            }
          }
        })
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
    steer = 0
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
        steer
      }
    })
  }

  sendAction = (action: {
    isShooting?: boolean
    isSitting?: boolean
    isPreparingJump?: boolean
    is3DSceneLocked?: boolean
    isBraking?: boolean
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
