import {useGlobalStore} from '@/components/global-provider/global-store'
import {Sphere} from '@react-three/drei'
import {useFrame, useThree} from '@react-three/fiber'
import {RapierRigidBody} from '@react-three/rapier'
import {observer} from 'mobx-react-lite'
import {RefObject, useEffect, useMemo, useRef} from 'react'
import {BackSide, Color, DirectionalLight, MathUtils, Vector3} from 'three'
import {CardVisualType} from '../../types'

interface GradientSkyProps {
  sunPosition: SunPosition
}
const GradientSky = ({sunPosition}: GradientSkyProps) => {
  const sunOffset = useMemo(() => new Vector3(...sunPosition), [sunPosition])

  return (
    <Sphere args={[1000, 128, 128]}>
      <shaderMaterial
        side={BackSide}
        fog={false} // sky shouldn't cloud over on its own.
        depthWrite={false} // THIS IS CRITICAL: the sky should not write to the depth buffer
        uniforms={{
          uSunPosition: {value: sunOffset.clone().normalize()}, // transmit the direction to the sun
          uBottomColor: {value: new Color('#daefff')},
          uTopColor: {value: new Color('#A6D8FE')}
        }}
        vertexShader={`
          varying vec3 vWorldPosition;
          varying vec3 vViewDirection;
          void main() {
            vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            vWorldPosition = worldPosition.xyz;
            vViewDirection = normalize(worldPosition.xyz);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          varying vec3 vViewDirection;
          uniform vec3 uSunPosition;
          uniform vec3 uBottomColor;
          uniform vec3 uTopColor;

          void main() {
            float h = vViewDirection.y;

            // creating a sky gradient
            vec3 skyColor = mix(uBottomColor, uTopColor, max(h, 0.0));

            // draw the sun
            // calculate the distance from the current point in the sky to the position of the sun
            float sunDistance = distance(vViewDirection, uSunPosition);

            // creating a soft disk of the sun
            float sunDisc = smoothstep(0.05, 0.04, sunDistance);

            // creating a glow around the sun
            float sunGlow = smoothstep(0.4, 0.0, sunDistance) * 0.3;

            // add the sun (white color) to the sky color
            vec3 finalColor = skyColor + (sunDisc + sunGlow);

            gl_FragColor = vec4(finalColor, 1.0);
          }
        `}
      />
    </Sphere>
  )
}

type SunPosition = [number, number, number]
interface LightingProps {
  playerRef: RefObject<RapierRigidBody | null>
}
export const Lighting = ({playerRef}: LightingProps) => {
  const sunPosition: SunPosition = [15, 10, 15] // 16:00 for big shadows
  return (
    <>
      <GradientSky sunPosition={sunPosition} />
      <DynamicSun sunPosition={sunPosition} playerRef={playerRef} />
    </>
  )
}

interface Props {
  sunPosition: SunPosition
  playerRef: RefObject<RapierRigidBody | null>
}
const DynamicSun = observer(({sunPosition, playerRef}: Props) => {
  const [globalState] = useGlobalStore()
  const lightSpacePos = useMemo(() => new Vector3(), [])
  const sunDir = useMemo(
    () => new Vector3(...sunPosition).normalize(),
    [sunPosition]
  )
  const sunDistance = 100

  const lightRef = useRef<DirectionalLight>(null)
  const {camera} = useThree()

  const aboveWaterLevelColor = useMemo(() => new Color('#fff4e0'), [])
  const belowWaterLevelColor = useMemo(() => new Color('#004466'), [])

  const ambientIntensity = useMemo(
    () => getAmbientIntensity(globalState.selectedVisualMode),
    [globalState.selectedVisualMode]
  )

  useEffect(() => {
    const light = lightRef.current
    if (!light) {
      return
    }
    if (globalState.shadowMapSize > 0) {
      light.shadow.mapSize.set(
        globalState.shadowMapSize,
        globalState.shadowMapSize
      )
    }
    if (light.shadow.map) {
      light.shadow.map.dispose()
      light.shadow.map = null
    }
  }, [globalState.shadowMapSize])

  useFrame(() => {
    if (!lightRef.current || !playerRef.current) {
      return
    }

    const light = lightRef.current
    const pPos = playerRef.current.translation()

    if (globalState.shadowMapSize > 0) {
      // size of a single shadow pixel in meters (for left=-55, right=55 -> width 110 m)
      const texelSize = 110 / globalState.shadowMapSize

      // round the player's coordinates to increments of `texelSize`, but calculate the offset on a plane perpendicular to the light ray
      light.position.set(
        pPos.x + sunDir.x * sunDistance,
        pPos.y + sunDir.y * sunDistance,
        pPos.z + sunDir.z * sunDistance
      )
      light.target.position.set(pPos.x, pPos.y, pPos.z)
      light.target.updateMatrixWorld()
      light.updateMatrixWorld()

      // take the shadow camera matrix after the target update
      const shadowCam = light.shadow.camera
      shadowCam.position.copy(light.position)
      shadowCam.up.set(0, 1, 0)
      shadowCam.lookAt(light.target.position)
      shadowCam.updateMatrixWorld()

      // transform the player point into the shadow camera space
      lightSpacePos
        .set(pPos.x, pPos.y, pPos.z)
        .applyMatrix4(shadowCam.matrixWorldInverse)

      // round ONLY X and Y (the screen-space axes of the shadow texture), leaving Z untouched!
      lightSpacePos.x = Math.floor(lightSpacePos.x / texelSize) * texelSize
      lightSpacePos.y = Math.floor(lightSpacePos.y / texelSize) * texelSize

      // transforming back to world coordinates
      lightSpacePos.applyMatrix4(shadowCam.matrixWorld)

      // apply an aligned position
      light.position.set(
        lightSpacePos.x + sunDir.x * sunDistance,
        lightSpacePos.y + sunDir.y * sunDistance,
        lightSpacePos.z + sunDir.z * sunDistance
      )
      light.target.position.copy(lightSpacePos)
      light.target.updateMatrixWorld()
    } else {
      light.position.set(
        pPos.x + sunDir.x * sunDistance,
        pPos.y + sunDir.y * sunDistance,
        pPos.z + sunDir.z * sunDistance
      )
      light.target.position.set(pPos.x, pPos.y, pPos.z)
      light.target.updateMatrixWorld()
    }

    const isUnderwater = camera.position.y < 0
    const targetColor = isUnderwater
      ? belowWaterLevelColor
      : aboveWaterLevelColor

    light.color.lerp(targetColor, 0.05)

    const targetIntensity = isUnderwater ? 0 : 3.5

    // smooth change: (current value, target value, speed)
    light.intensity = MathUtils.lerp(
      light.intensity,
      targetIntensity,
      0.05 // the lower the number, the slower the light fades
    )
  })

  return (
    <>
      <directionalLight
        ref={lightRef}
        castShadow={globalState.shadowMapSize > 0}
        shadow-mapSize={[
          globalState.shadowMapSize || 1024,
          globalState.shadowMapSize || 1024
        ]}
        // shadow area (focus around the player)
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={55}
        shadow-camera-bottom={-55}
        shadow-camera-near={0.1}
        shadow-camera-far={250}
        shadow-bias={-0.001} // removes artifacts on the sand
      />
      {/* cold backlighting of shadows from the sky */}
      <ambientLight intensity={ambientIntensity} color="#d0e0ff" />
    </>
  )
})

const getAmbientIntensity = (
  visual: CardVisualType[number] | undefined
): number => {
  const lightIntensitySummer = 4.0
  const lightIntensityAutumn = 3.7
  const lightIntensitySpring = 3.5
  const lightIntensityWinter = 3.0

  switch (visual) {
    case 'winter': {
      return lightIntensityWinter
    }
    case 'spring': {
      return lightIntensitySpring
    }
    case 'summer': {
      return lightIntensitySummer
    }
    case 'autumn': {
      return lightIntensityAutumn
    }
    default: {
      return lightIntensityWinter
    }
  }
}
