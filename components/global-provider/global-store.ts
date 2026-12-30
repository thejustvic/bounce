'use client'

import {Checkbox} from '@/components/cards/card-checklist/checklist/types'
import {minDrawerWidth} from '@/utils/const'
import {createUseStore} from '@/utils/mobx-utils/create-use-store'
import {makeAutoPersist} from '@/utils/mobx-utils/make-auto-persist'
import {ObjUtil} from '@/utils/obj-util'
import {makeAutoObservable, runInAction} from 'mobx'
import {isMobile} from 'react-device-detect'
import {
  Card,
  CardVisualType,
  GameModeType,
  PlayerSizeType,
  PlayerViewType
} from '../cards/types'
import {AuthTabGroup, Tab, Theme} from './types'

interface State {
  isHydrated: boolean
  theme: Theme
  authTabGroup: AuthTabGroup
  draggingCard: Card | undefined
  draggingCheckbox: Checkbox | undefined
  leftDrawerOpen: boolean
  rightDrawerOpen: boolean
  drawerOpenByHover: boolean
  showRightMenuOnHover: boolean
  alwaysShowVisualTabFullscreen: boolean
  lastCardId: string | undefined
  mainPanelWidth: number | undefined
  rightDrawerWidth: number
  leftDrawerWidth: number
  tab: Tab
  logging: {
    email: boolean
    github: boolean
    google: boolean
    anonymously: boolean
    logout: boolean
  }
  gameMode: GameModeType[number]
  selectedVisualMode: CardVisualType[number] | undefined
  playerSize: PlayerSizeType[number]
  playerView: PlayerViewType[number]
  playerAutoCenterCamera: boolean
  isVisualModalFromRightDrawerOpen?: boolean
  eggsTotalCount: number
  eggsLeftToCollect: number
  is3DSceneLocked: boolean
  isAllCompletedInScene: boolean
  shadowMapSize: number
  diegeticPlayerMenu: boolean
}

export class GlobalStore {
  state: State = {
    isHydrated: false, // will become true after reading localStorage
    theme: 'dark',
    authTabGroup: 'authProviders',
    draggingCard: undefined,
    draggingCheckbox: undefined,
    leftDrawerOpen: isMobile ? false : true,
    rightDrawerOpen: isMobile ? false : true,
    drawerOpenByHover: false,
    alwaysShowVisualTabFullscreen: false,
    showRightMenuOnHover: isMobile ? false : true,
    lastCardId: undefined,
    mainPanelWidth: undefined,
    rightDrawerWidth: minDrawerWidth,
    leftDrawerWidth: minDrawerWidth,
    tab: 'visual',
    logging: {
      email: false,
      github: false,
      google: false,
      anonymously: false,
      logout: false
    },
    gameMode: 'none',
    selectedVisualMode: undefined,
    playerSize: 'human',
    playerView: isMobile ? 'first' : 'third',
    playerAutoCenterCamera: true,
    isVisualModalFromRightDrawerOpen: false,
    eggsTotalCount: 0,
    eggsLeftToCollect: 0,
    is3DSceneLocked: isMobile ? false : true,
    isAllCompletedInScene: false,
    shadowMapSize: 4096,
    diegeticPlayerMenu: false
  }

  constructor(serverTheme: Theme | undefined) {
    if (serverTheme) {
      this.state.theme = serverTheme
    }
    this.state.isVisualModalFromRightDrawerOpen = false
    this.state.is3DSceneLocked = !isMobile

    // making the entire state deeply reactive
    makeAutoObservable(this)
  }

  // this method is ONLY called on the client after mounting
  initPersist(): () => void {
    const dispose = makeAutoPersist(this, 'global-store', [
      'theme',
      'lastCardId',
      'leftDrawerOpen',
      'rightDrawerOpen',
      'showRightMenuOnHover',
      'alwaysShowVisualTabFullscreen',
      'rightDrawerWidth',
      'leftDrawerWidth',
      'tab',
      'playerSize',
      'playerView',
      'eggsTotalCount',
      'eggsLeftToCollect',
      'isAllCompletedInScene',
      'shadowMapSize'
    ])
    runInAction(() => {
      this.state.isHydrated = true
    })
    return () => {
      dispose()
      runInAction(() => {
        this.state.isHydrated = false
      })
    }
  }

  setAuthTabGroup = (value: AuthTabGroup): void => {
    this.state.authTabGroup = value
  }

  setVisualModalFromRightDrawerOpen = (value: boolean): void => {
    this.state.isVisualModalFromRightDrawerOpen = value
  }

  setGameMode = (gameMode: GameModeType[number]): void => {
    this.state.gameMode = gameMode
  }

  setPlayerSize = (playerSize: PlayerSizeType[number]): void => {
    this.state.playerSize = playerSize
  }

  setPlayerView = (playerView: PlayerViewType[number]): void => {
    this.state.playerView = playerView
  }

  setMainPanelWidth = (mainPanelWidth: State['mainPanelWidth']): void => {
    this.state.mainPanelWidth = mainPanelWidth
  }

  setLeftDrawerWidth = (leftDrawerWidth: State['leftDrawerWidth']): void => {
    this.state.leftDrawerWidth = leftDrawerWidth
  }

  setRightDrawerWidth = (rightDrawerWidth: State['rightDrawerWidth']): void => {
    this.state.rightDrawerWidth = rightDrawerWidth
  }

  setTheme = (theme: Theme): void => {
    this.state.theme = theme
  }

  updateTheme = (newTheme: Theme): void => {
    this.setTheme(newTheme)
  }

  updateDraggingCard = (value: Card | undefined): void => {
    this.state.draggingCard = value
  }

  updateDraggingCheckbox = (value: Checkbox | undefined): void => {
    this.state.draggingCheckbox = value
  }

  setLastCardId = (cardId: State['lastCardId']): void => {
    this.state.lastCardId = cardId
  }

  setLeftDrawerToggle = (): void => {
    this.state.leftDrawerOpen = !this.state.leftDrawerOpen
  }

  setLeftDrawerOpen = (): void => {
    this.state.leftDrawerOpen = true
  }

  setLeftDrawerClosed = (): void => {
    this.state.leftDrawerOpen = false
  }

  setRightDrawerOpen = (byHoverValue = false): void => {
    this.state.rightDrawerOpen = true
    this.state.drawerOpenByHover = byHoverValue
  }

  setRightDrawerToggle = (): void => {
    this.state.rightDrawerOpen = !this.state.rightDrawerOpen
    this.state.drawerOpenByHover = false
  }

  setRightDrawerClosed = (byHoverValue = false): void => {
    this.state.rightDrawerOpen = false
    this.state.drawerOpenByHover = byHoverValue
  }

  setShowRightMenuOnHoverToggle = (): void => {
    this.state.showRightMenuOnHover = !this.state.showRightMenuOnHover
  }

  setTab = (tab: Tab): void => {
    this.state.tab = tab
  }

  setEggsTotalCount = (value: number): void => {
    this.state.eggsTotalCount = value
  }

  setEggsLeftToCollect = (value: number): void => {
    this.state.eggsLeftToCollect = value
  }

  setLoggingOff = (): void => {
    this.state.logging = {
      email: false,
      github: false,
      google: false,
      anonymously: false,
      logout: false
    }
  }

  setLogging = (value: keyof State['logging']): void => {
    this.state.logging = {...this.state.logging, [value]: true}
  }

  checkIfSomeLoad = (): boolean => {
    return ObjUtil.values(this.state.logging).some(e => e)
  }

  setIs3DSceneLocked = (value: boolean): void => {
    this.state.is3DSceneLocked = value
  }

  setSelectedVisualMode = (mode: CardVisualType[number]): void => {
    this.state.selectedVisualMode = mode
  }

  setIsAllCompletedInScene = (value: boolean): void => {
    this.state.isAllCompletedInScene = value
  }

  toggleAlwaysShowVisualTabFullscreen = (): void => {
    this.state.alwaysShowVisualTabFullscreen =
      !this.state.alwaysShowVisualTabFullscreen
  }

  setShadowMapSize = (size: number): void => {
    this.state.shadowMapSize = size
  }

  setPlayerAutoCenterCamera = (value: boolean): void => {
    this.state.playerAutoCenterCamera = value
  }

  setDiegeticPlayerMenu = (value: boolean): void => {
    this.state.diegeticPlayerMenu = value
  }
}

const [GlobalContext, useGlobalStore] = createUseStore<GlobalStore>()
export {GlobalContext, useGlobalStore}
