import {useGlobalStore} from '@/components/global-provider/global-store'
import {useFrame, useThree} from '@react-three/fiber'
import type {DirectionalLight, Light, PointLight, SpotLight} from 'three'

type ShadowCastingLight = DirectionalLight | SpotLight | PointLight

// write in the browser console: window.logStats = true
export const InfoLogger = () => {
  const {gl, scene} = useThree()
  const [globalState] = useGlobalStore()

  useFrame(() => {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    if (window.logStats) {
      const actualShadowMaps: string[] = []

      scene.traverse(obj => {
        if ((obj as Light).isLight && obj.castShadow && 'shadow' in obj) {
          const light = obj as ShadowCastingLight
          const map = light.shadow?.map
          const name = light.name || light.type
          actualShadowMaps.push(
            map ? `${name}: ${map.width}x${map.height}` : `${name}: not created`
          )
        }
      })

      const stats = {
        'Polygons (Triangles)': gl.info.render.triangles,
        'Vertices (Points)': gl.info.render.points,
        'Draw Calls': gl.info.render.calls,
        'Textures in GPU Memory': gl.info.memory.textures,
        'Geometries in GPU Memory': gl.info.memory.geometries,
        'Store Shadow Size': globalState.shadowMapSize,
        'Actual WebGL Shadow Maps':
          actualShadowMaps.length > 0
            ? actualShadowMaps.join(', ')
            : 'Disabled (0)',
        'Current DPR': gl.getPixelRatio()
      }

      console.table(stats)
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      window.logStats = false
    }
  })

  return null
}
