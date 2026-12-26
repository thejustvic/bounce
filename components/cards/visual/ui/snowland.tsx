import {useFrame, useLoader} from '@react-three/fiber'
import {CuboidCollider, RigidBody} from '@react-three/rapier'
import {useEffect, useMemo, useRef} from 'react'
import {
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  Texture,
  TextureLoader,
  Vector2
} from 'three'
import CustomShaderMaterial from 'three-custom-shader-material'
import {
  snowTracksManager,
  TRACK_AREA_SIZE,
  TRACK_TEX_SIZE
} from '../winter/snow-tracks-store'

const SNOW_LAYER_HEIGHT = 0.35 // висота пухкого шару снігу (має бути > uMaxDepth)
const VISIBLE_WINDOW_SIZE = 36

const vertexShader = /* glsl */ `
  uniform sampler2D uTrackMap;
  uniform vec2 uTrackCenter;     // жорстко прив'язаний центр сітки (без тремтіння!)
  uniform vec2 uVisibleCenter;   // плавно рухомий через lerp центр видимого вікна
  uniform float uTrackAreaSize;  // 50.0 м (повний розмір сітки)
  uniform float uVisibleSize;    // 36.0 м (розмір плавного вікна всередині сітки)
  uniform float uTexelSize;
  uniform float uMaxDepth;
  uniform float uLayerHeight;

  varying vec2 vDetailUv;
  varying float vTrackDepth;

  float getBaseHeight(float borderMask) {
    return mix(-0.015, uLayerHeight, borderMask);
  }

  float sampleSnowHeight(vec2 worldXZ, float borderMask) {
    vec2 uv = (worldXZ - (uTrackCenter - uTrackAreaSize * 0.5)) / uTrackAreaSize;
    vec2 edgeDist = smoothstep(0.0, 0.04, uv) * (1.0 - smoothstep(0.96, 1.0, uv));
    float inBounds = edgeDist.x * edgeDist.y;

    float d = 0.0;
    float rim = 0.0;
    if (inBounds > 0.001) {
      d = texture2D(uTrackMap, uv).r * inBounds;
      // Піднятий валик снігу навколо краю вм'ятини
      rim = smoothstep(0.05, 0.35, d) * (1.0 - smoothstep(0.35, 0.85, d)) * 0.35;
    }

    return getBaseHeight(borderMask) + (-d + rim) * uMaxDepth;
  }

  void main() {
    vDetailUv = uv;
    vec4 csmWorldPos = modelMatrix * vec4(position, 1.0);

    // Обчислюємо UV плавного вікна відносно світових координат і плавного центру uVisibleCenter
    vec2 winUv = (csmWorldPos.xz - (uVisibleCenter - uVisibleSize * 0.5)) / uVisibleSize;
    vec2 borderFade = smoothstep(0.0, 0.18, winUv) * (1.0 - smoothstep(0.82, 1.0, winUv));
    float borderMask = borderFade.x * borderFade.y;

    float h = sampleSnowHeight(csmWorldPos.xz, borderMask);

    // Реальне зміщення вершини по висоті (локальна вісь Z після повороту площини на -PI/2)
    csm_Position.z += h;

    // Перераховуємо 3D-нормаль поверхні за сусідніми висотами
    float eps = uTrackAreaSize * uTexelSize;
    float hL = sampleSnowHeight(csmWorldPos.xz - vec2(eps, 0.0), borderMask);
    float hR = sampleSnowHeight(csmWorldPos.xz + vec2(eps, 0.0), borderMask);
    float hD = sampleSnowHeight(csmWorldPos.xz - vec2(0.0, eps), borderMask);
    float hU = sampleSnowHeight(csmWorldPos.xz + vec2(0.0, eps), borderMask);

    csm_Normal = normalize(vec3(hL - hR, hU - hD, 2.0 * eps));

    // Глибина вм'ятини відносно базового рівня снігу (для затінення дна у fragmentShader)
    float rawIndent = getBaseHeight(borderMask) - h;
    vTrackDepth = clamp(rawIndent / max(uMaxDepth, 0.0001), 0.0, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  varying vec2 vDetailUv;
  varying float vTrackDepth;

  void main() {
    if (vTrackDepth > 0.001) {
      vec3 pressedSnowTint = vec3(0.68, 0.80, 0.94);
      csm_DiffuseColor.rgb = mix(
        csm_DiffuseColor.rgb,
        csm_DiffuseColor.rgb * pressedSnowTint,
        vTrackDepth * 0.7
      );
      csm_Roughness = mix(csm_Roughness, 0.4, vTrackDepth * 0.7);
    }
  }
`

export const Snowland = () => {
  const materialRef = useRef<any>(null)
  const detailMeshRef = useRef<Mesh>(null)

  //ref для зафіксованого центру:
  const snappedCenterRef = useRef({x: 0, z: 0})
  const smoothWindowRef = useRef({x: 0, z: 0})
  const isInitializedRef = useRef(false)

  const [snowAO, snowDiff, snowDisp, sandNormal, snowRough] = useLoader(
    TextureLoader,
    [
      '/textures/snow/snow_ao.jpg',
      '/textures/snow/snow_diff.jpg',
      '/textures/snow/snow_disp.jpg',
      '/textures/snow/snow_nor.jpg',
      '/textures/snow/snow_rough.jpg'
    ]
  )

  const {baseTextures, detailTextures} = useMemo(() => {
    snowDiff.colorSpace = 'srgb'

    // 1. Налаштовуємо основні текстури для великого кола (діаметр 1000 м)
    const base = [snowDiff, snowRough, snowDisp, sandNormal, snowAO]
    base.forEach(t => {
      t.wrapS = t.wrapT = RepeatWrapping
      t.repeat.set(50, 50) // 1000 м / 50 = 1 тайл на 20 метрів
      t.needsUpdate = true
    })

    // 2. Робимо легкі клони для квадрата 40x40 м (той самий GPU-буфер, але інший repeat)
    // 40 м / 20 м = 2 повторення, щоб масштаб сніжинок збігався 1-в-1
    const cloneWithRepeat = (tex: Texture, repeatCount: number) => {
      const cloned = tex.clone()
      cloned.wrapS = cloned.wrapT = RepeatWrapping
      cloned.repeat.set(repeatCount, repeatCount)
      cloned.needsUpdate = true // <-- критично важливий рядок
      return cloned
    }

    return {
      baseTextures: {
        map: snowDiff,
        roughnessMap: snowRough,
        normalMap: sandNormal,
        aoMap: snowAO
      },
      detailTextures: {
        map: cloneWithRepeat(snowDiff, 2),
        roughnessMap: cloneWithRepeat(snowRough, 2),
        normalMap: cloneWithRepeat(sandNormal, 2),
        aoMap: cloneWithRepeat(snowAO, 2)
      }
    }
  }, [snowDiff, snowRough, snowDisp, sandNormal, snowAO])

  const uniforms = useMemo(
    () => ({
      uTrackMap: {value: snowTracksManager.texture},
      uTrackCenter: {value: new Vector2(0, 0)},
      uVisibleCenter: {value: new Vector2(0, 0)},
      uTrackAreaSize: {value: TRACK_AREA_SIZE},
      uVisibleSize: {value: VISIBLE_WINDOW_SIZE},
      uTexelSize: {value: 1 / TRACK_TEX_SIZE},
      uMaxDepth: {value: 0.25},
      uLayerHeight: {value: SNOW_LAYER_HEIGHT}
    }),
    []
  )

  useEffect(() => {
    return () => {
      Object.values(detailTextures).forEach(tex => tex.dispose())
    }
  }, [detailTextures])

  useFrame(({camera}, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1)
    const nowSec = performance.now() * 0.001

    // Прив'язуємо координати до жорсткого кроку сітки, щоб вершини не ковзали по пікселях текстури
    const step = TRACK_AREA_SIZE / 256

    // 1. Ініціалізація на першому кадрі
    if (!isInitializedRef.current) {
      snappedCenterRef.current.x = Math.round(camera.position.x / step) * step
      snappedCenterRef.current.z = Math.round(camera.position.z / step) * step
      smoothWindowRef.current.x = camera.position.x
      smoothWindowRef.current.z = camera.position.z
      isInitializedRef.current = true
    }

    // 2. Сітка перестрибує лише при віддаленні > 5 м (край вікна залишається всередині сітки, ривка не видно!)
    const recenterThreshold = 5.0
    if (
      Math.abs(camera.position.x - snappedCenterRef.current.x) >
        recenterThreshold ||
      Math.abs(camera.position.z - snappedCenterRef.current.z) >
        recenterThreshold
    ) {
      snappedCenterRef.current.x = Math.round(camera.position.x / step) * step
      snappedCenterRef.current.z = Math.round(camera.position.z / step) * step
    }

    // 3. Видиме вікно їде за камерою ідеально плавно через damp (lerp)
    smoothWindowRef.current.x = MathUtils.damp(
      smoothWindowRef.current.x,
      camera.position.x,
      5,
      delta
    )
    smoothWindowRef.current.z = MathUtils.damp(
      smoothWindowRef.current.z,
      camera.position.z,
      5,
      delta
    )

    const snapX = snappedCenterRef.current.x
    const snapZ = snappedCenterRef.current.z

    // Передаємо у менеджер слідів САМЕ snapX, snapZ (а не плаваючі координати камери!)
    snowTracksManager.updateTexture(snapX, snapZ, nowSec)

    if (materialRef.current) {
      materialRef.current.uniforms.uTrackCenter.value.set(snapX, snapZ)
      materialRef.current.uniforms.uVisibleCenter.value.set(
        smoothWindowRef.current.x,
        smoothWindowRef.current.z
      )
    }

    // Рухаємо високополігональний квадрат слідом за камерою з прив'язкою до кроку сітки (щоб вершини не "пливли")
    if (detailMeshRef.current) {
      detailMeshRef.current.position.set(snapX, 0.003, snapZ)

      const tileWorldSize = TRACK_AREA_SIZE / 2
      const offsetX = snapX / tileWorldSize
      const offsetY = -snapZ / tileWorldSize

      Object.values(detailTextures).forEach(tex => {
        tex.offset.set(offsetX, offsetY)
      })
    }
  })

  return (
    <RigidBody type="fixed" colliders={false}>
      {/* 0.2 піднімає кролика якраз до правильної висоти сніжних слідів */}
      <CuboidCollider args={[500, 0.2, 500]} position={[0, 0, 0]} />

      {/* 1. Зовнішня фонова рівнина снігу (радіус 500) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[500, 128, 16]} />
        <meshStandardMaterial
          {...baseTextures}
          metalness={0}
          roughness={1}
          normalScale={new Vector2(1, 1)}
          aoMapIntensity={1.5}
          color="#e8f8fc"
        />
      </mesh>
      {/* 2. Високополігональна зона 40x40 м навколо гравця для справжнього 3D-продавлювання */}
      <mesh
        ref={detailMeshRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.002, 0]}
        receiveShadow
        castShadow
      >
        <planeGeometry args={[TRACK_AREA_SIZE, TRACK_AREA_SIZE, 256, 256]} />
        <CustomShaderMaterial
          {...detailTextures}
          ref={materialRef}
          baseMaterial={MeshStandardMaterial}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          uniforms={uniforms}
          metalness={0}
          roughness={1}
          normalScale={new Vector2(1, 1)}
          aoMapIntensity={1.5}
          color="#e8f8fc"
        />
      </mesh>
    </RigidBody>
  )
}
