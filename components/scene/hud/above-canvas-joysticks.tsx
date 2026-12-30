import {useGlobalStore} from '@/components/global-provider/global-store'
import {DualJoysticks, Vector2} from '@scene/hud/joystick'

import {observer} from 'mobx-react-lite'
import {RefObject} from 'react'
import {isMobile} from 'react-device-detect'

interface JoysticksProps {
  moveData: RefObject<Vector2>
  lookData: RefObject<Vector2>
}

export const AboveCanvasJoysticks = observer(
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
