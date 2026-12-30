import {useGlobalStore} from '@/components/global-provider/global-store'
import {PerformanceMonitor, Stats} from '@react-three/drei'
import {Canvas as CanvasComponent} from '@react-three/fiber'
import {InfoLogger} from '@scene/hud/info-logger'
import {observer} from 'mobx-react-lite'
import {PropsWithChildren, useEffect, useRef, useState} from 'react'
import {isMobile} from 'react-device-detect'

const getPerformanceBounds = (): [number, number] => [50, 58]

const INITIAL_SHADOW_SIZE = isMobile ? 1024 : 2048
const MAX_SHADOW_SIZE = isMobile ? 1024 : 2048 // або 4096, якщо дуже потрібна ультра-чіткість на ПК

export const Canvas = ({children}: PropsWithChildren) => {
  const [globalState, globalStore] = useGlobalStore()
  const maxShadowCapRef = useRef(MAX_SHADOW_SIZE)

  const maxDpr =
    typeof window !== 'undefined'
      ? Math.min(window.devicePixelRatio, isMobile ? 1.25 : 1.5)
      : 1.25
  const [dpr, setDpr] = useState(() => Math.min(1.25, maxDpr))

  const handleDecline = () => {
    const currentShadow = globalState.shadowMapSize

    if (currentShadow > 2048) {
      maxShadowCapRef.current = 2048
      globalStore.setShadowMapSize(2048)
    } else if (currentShadow > 1024) {
      maxShadowCapRef.current = 1024
      globalStore.setShadowMapSize(1024)
    } else if (currentShadow > 512 && isMobile) {
      // проміжний крок 512 для мобільних перед повним вимкненням тіней
      maxShadowCapRef.current = 512
      globalStore.setShadowMapSize(512)
    } else if (dpr > 1) {
      setDpr(1)
    } else {
      globalStore.setShadowMapSize(0)
    }
  }

  const handleIncline = () => {
    const currentShadow = globalState.shadowMapSize
    const maxAllowedShadow = maxShadowCapRef.current

    if (dpr < maxDpr) {
      setDpr(maxDpr)
    } else if (currentShadow === 0) {
      globalStore.setShadowMapSize(isMobile ? 512 : 1024)
    } else if (currentShadow < maxAllowedShadow) {
      const nextSize = Math.min(currentShadow * 2, maxAllowedShadow)
      globalStore.setShadowMapSize(nextSize)
    }
  }

  const handlersRef = useRef({handleDecline, handleIncline})
  handlersRef.current = {handleDecline, handleIncline}

  return (
    <>
      <SceneQualityResetter
        maxShadowCapRef={maxShadowCapRef}
        onReset={() => setDpr(Math.min(1.25, maxDpr))}
      />
      <CanvasComponent
        flat
        shadows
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
          iterations={3}
          flipflops={2}
          threshold={0.75}
          onDecline={() => handlersRef.current.handleDecline()}
          onIncline={() => handlersRef.current.handleIncline()}
        />

        {children}
        {process.env.NODE_ENV === 'development' && (
          <>
            <Stats />
            <InfoLogger />
          </>
        )}
      </CanvasComponent>
    </>
  )
}

const SceneQualityResetter = observer(
  ({
    maxShadowCapRef,
    onReset
  }: {
    maxShadowCapRef: React.RefObject<number>
    onReset: () => void
  }) => {
    const [globalState, globalStore] = useGlobalStore()
    const onResetRef = useRef(onReset)
    onResetRef.current = onReset

    useEffect(() => {
      maxShadowCapRef.current = MAX_SHADOW_SIZE
      globalStore.setShadowMapSize(INITIAL_SHADOW_SIZE)
      onResetRef.current()
    }, [globalState.selectedVisualMode, maxShadowCapRef, globalStore])

    return null
  }
)
