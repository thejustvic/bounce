import {useGlobalStore} from '@/components/global-provider/global-store'
import {PerformanceMonitor, Stats} from '@react-three/drei'
import {Canvas as CanvasComponent} from '@react-three/fiber'
import {observer} from 'mobx-react-lite'
import {PropsWithChildren, useEffect, useRef, useState} from 'react'
import {InfoLogger} from './info-logger'

const getPerformanceBounds = (): [number, number] => [52, 58]

export const Canvas = ({children}: PropsWithChildren) => {
  const [globalState, globalStore] = useGlobalStore()
  // keep track of whether the device has previously experienced an FPS drop at 4096.
  const cappedAt2048Ref = useRef(false)

  const maxDpr =
    typeof window !== 'undefined' ? Math.min(window.devicePixelRatio, 1.5) : 1.5
  const [dpr, setDpr] = useState(() => Math.min(1.25, maxDpr))

  const handleDecline = () => {
    const currentShadow = globalState.shadowMapSize
    // first, we cut the deep shadows, then the DPR.
    if (currentShadow > 2048) {
      cappedAt2048Ref.current = true
      globalStore.setShadowMapSize(2048)
    } else if (currentShadow > 1024) {
      globalStore.setShadowMapSize(1024)
    } else if (dpr > 1) {
      setDpr(1)
    } else {
      globalStore.setShadowMapSize(0)
    }
  }

  const handleIncline = () => {
    const currentShadow = globalState.shadowMapSize
    const maxAllowedShadow = cappedAt2048Ref.current ? 2048 : 4096

    // increase one parameter at a time, step by step
    if (dpr < maxDpr) {
      setDpr(maxDpr)
    } else if (currentShadow === 0) {
      globalStore.setShadowMapSize(1024)
    } else if (currentShadow < 2048) {
      globalStore.setShadowMapSize(2048)
    } else if (currentShadow < maxAllowedShadow) {
      globalStore.setShadowMapSize(maxAllowedShadow)
    }
  }
  const handlersRef = useRef({handleDecline, handleIncline})
  handlersRef.current = {handleDecline, handleIncline}

  return (
    <CanvasComponent
      flat
      shadows="soft"
      camera={{
        fov: 50,
        far: 2000
      }}
      className="rounded-md relative"
      dpr={dpr}
    >
      <PerformanceMonitor
        bounds={getPerformanceBounds}
        ms={500}
        iterations={6}
        flipflops={3}
        threshold={0.75}
        onDecline={() => handlersRef.current.handleDecline()}
        onIncline={() => handlersRef.current.handleIncline()}
      />
      <SceneQualityResetter
        cappedAt2048Ref={cappedAt2048Ref}
        onReset={() => setDpr(Math.min(1.25, maxDpr))}
      />
      {children}
      {process.env.NODE_ENV === 'development' && (
        <>
          <Stats />
          <InfoLogger />
        </>
      )}
    </CanvasComponent>
  )
}

const SceneQualityResetter = observer(
  ({
    cappedAt2048Ref,
    onReset
  }: {
    cappedAt2048Ref: React.RefObject<boolean>
    onReset: () => void
  }) => {
    const [globalState, globalStore] = useGlobalStore()
    const onResetRef = useRef(onReset)
    onResetRef.current = onReset

    useEffect(() => {
      cappedAt2048Ref.current = false
      globalStore.setShadowMapSize(4096)
      onResetRef.current()
    }, [globalState.selectedVisualMode, cappedAt2048Ref, globalStore])

    return null
  }
)
