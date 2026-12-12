import {PerformanceMonitor, Stats} from '@react-three/drei'
import {Canvas as CanvasComponent, useFrame, useThree} from '@react-three/fiber'
import {PropsWithChildren, useState} from 'react'

export const Canvas = ({children}: PropsWithChildren) => {
  // do not exceed the user's screen's actual DPR
  const maxDpr =
    typeof window !== 'undefined' ? Math.min(window.devicePixelRatio, 1.5) : 1.5
  const [dpr, setDpr] = useState(() => Math.min(1.25, maxDpr))

  return (
    <>
      <div>dpr: {dpr}</div>
      <CanvasComponent
        flat
        shadows="soft"
        camera={{
          fov: 50,
          far: 2000
        }}
        className="rounded-md relative"
        // dpr={1} // 1 for maximum FPS
        dpr={dpr}
      >
        <PerformanceMonitor
          flipflops={3}
          onIncline={() => setDpr(maxDpr)}
          onDecline={() => setDpr(1)}
          onFallback={() => setDpr(1)}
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

// write in the browser console: window.logStats = true
const InfoLogger = () => {
  const {gl} = useThree()

  useFrame(() => {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    if (window.logStats) {
      const stats = {
        'Polygons (Triangles)': gl.info.render.triangles,
        'Vertices (Points)': gl.info.render.points,
        'Draw Calls': gl.info.render.calls
      }
      console.table(stats)
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      window.logStats = false
    }
  })
  return null
}
