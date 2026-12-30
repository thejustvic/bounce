import {Loader} from '@/components/common/loader'
import tw from '@/components/common/tw-styled-components'
import {CoopEntities} from '@/components/coop/coop-entities'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {useAfkTracker} from '@/hooks/use-afk-tracker'
import {BooleanHookState, useBoolean} from '@/hooks/use-boolean'
import {getSearchParam} from '@/utils/nextjs-utils/getSearchParam'

import {useProgress} from '@react-three/drei'
import {useFrame} from '@react-three/fiber'
import {Physics, RapierRigidBody} from '@react-three/rapier'
import {observer} from 'mobx-react-lite'
import {PropsWithChildren, RefObject, Suspense} from 'react'
import {isMobile} from 'react-device-detect'

import {Canvas} from '@scene/core/canvas'
import {Lighting} from '@scene/core/lights'
import {AboveCanvasButtons} from '@scene/hud/above-canvas-buttons'
import {AboveCanvasJoysticks} from '@scene/hud/above-canvas-joysticks'
import {CrosshairDot} from '@scene/hud/crosshair-dot'
import {Vector2} from '@scene/hud/joystick'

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
          <AboveCanvasButtons />
          <AboveCanvasJoysticks moveData={moveData} lookData={lookData} />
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
        <Loader className="h-32 w-36" />
        <span>{progress.toFixed(0)}%</span>
      </TwCanvasLoader>
    </div>
  )
}
