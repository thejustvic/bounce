import {useFrame, useLoader} from '@react-three/fiber'
import {CuboidCollider, RigidBody} from '@react-three/rapier'
import {
  snowTracksManager,
  TRACK_AREA_SIZE,
  TRACK_TEX_SIZE
} from '@scene/environments/winter/snow-tracks-store'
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

const SNOW_LAYER_HEIGHT = 0.35 // висота пухкого шару снігу (має бути > uMaxDepth)
const VISIBLE_WINDOW_SIZE = 36

const vertexShader = /* glsl */ `
  uniform sampler2D uTrackMap;
  uniform vec2 uTrackCenter;
  uniform vec2 uVisibleCenter;
  uniform float uTrackAreaSize;
  uniform float uVisibleSize;
  uniform float uTexelSize;
  uniform float uMaxDepth;
  uniform float uLayerHeight;

  varying vec2 vDetailUv;
  varying vec2 vWorldXZ;
  varying float vBorderMask;

    float sampleSmoothHeight(vec2 worldXZ, float borderMask) {
    vec2 uv = (worldXZ - (uTrackCenter - uTrackAreaSize * 0.5)) / uTrackAreaSize;
    vec2 edgeDist = smoothstep(0.0, 0.04, uv) * (1.0 - smoothstep(0.96, 1.0, uv));
    float inBounds = edgeDist.x * edgeDist.y;

    float d = 0.0;
    float rim = 0.0;
    if (inBounds > 0.001 && borderMask > 0.001) {
      // Легке згладжування без втрати глибини в центрі (вага центру 4.0 замість 2.0)
      vec2 off = vec2(uTexelSize * 1.1);
      float c  = texture2D(uTrackMap, uv).r;
      float l  = texture2D(uTrackMap, uv - vec2(off.x, 0.0)).r;
      float r  = texture2D(uTrackMap, uv + vec2(off.x, 0.0)).r;
      float dn = texture2D(uTrackMap, uv - vec2(0.0, off.y)).r;
      float up = texture2D(uTrackMap, uv + vec2(0.0, off.y)).r;

      d = (c * 4.0 + l + r + dn + up) / 8.0;
      d *= inBounds * borderMask;

      // Піднятий валик снігу навколо краю вм'ятини
      rim = smoothstep(0.05, 0.35, d) * (1.0 - smoothstep(0.35, 0.85, d)) * 0.35;
    }

    return uLayerHeight + (-d + rim) * uMaxDepth;
  }

  void main() {
    vDetailUv = uv;
    vec4 csmWorldPos = modelMatrix * vec4(position, 1.0);
    vWorldXZ = csmWorldPos.xz;

    vec2 winUv = (csmWorldPos.xz - (uVisibleCenter - uVisibleSize * 0.5)) / uVisibleSize;
    vec2 borderFade = smoothstep(0.0, 0.18, winUv) * (1.0 - smoothstep(0.82, 1.0, winUv));
    vBorderMask = borderFade.x * borderFade.y;

    float h = sampleSmoothHeight(csmWorldPos.xz, vBorderMask);
    csm_Position.z += h;

    // Крок вибірки широкий (для гладкості), але дільник Z менший (1.1 замість 2.5) — повертає глибокі тіні на стінках!
    float baseEps = uTrackAreaSize * uTexelSize;
    float eps = baseEps * 2.2;
    float hL = sampleSmoothHeight(csmWorldPos.xz - vec2(eps, 0.0), vBorderMask);
    float hR = sampleSmoothHeight(csmWorldPos.xz + vec2(eps, 0.0), vBorderMask);
    float hD = sampleSmoothHeight(csmWorldPos.xz - vec2(0.0, eps), vBorderMask);
    float hU = sampleSmoothHeight(csmWorldPos.xz + vec2(0.0, eps), vBorderMask);

    csm_Normal = normalize(vec3(hL - hR, hD - hU, 2.0 * baseEps * 1.1));
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D uTrackMap;
  uniform vec2 uTrackCenter;
  uniform float uTrackAreaSize;
  uniform float uTexelSize;

  varying vec2 vDetailUv;
  varying vec2 vWorldXZ;
  varying float vBorderMask;

  void main() {
    vec2 trackUv = (vWorldXZ - (uTrackCenter - uTrackAreaSize * 0.5)) / uTrackAreaSize;
    vec2 edgeDist = smoothstep(0.0, 0.04, trackUv) * (1.0 - smoothstep(0.96, 1.0, trackUv));
    float inBounds = edgeDist.x * edgeDist.y * vBorderMask;

    if (inBounds > 0.001) {
      // Попіксельна глибина (ідеально рівна завдяки LinearFilter!)
      float d = texture2D(uTrackMap, trackUv).r * inBounds;

      if (d > 0.005) {
        // М'який об'ємний бортик та затемнення всередині колії на рівні пікселів
        float rim = smoothstep(0.05, 0.35, d) * (1.0 - smoothstep(0.35, 0.75, d));
        vec3 pressedSnowTint = vec3(0.65, 0.78, 0.93);

        // Затемнюємо дно колії і злегка висвітлюємо край бортика
        csm_DiffuseColor.rgb = mix(
          csm_DiffuseColor.rgb,
          csm_DiffuseColor.rgb * pressedSnowTint,
          smoothstep(0.1, 0.85, d) * 0.75
        );
        csm_DiffuseColor.rgb += vec3(0.04) * rim;
        csm_Roughness = mix(csm_Roughness, 0.45, d * 0.7);
      }
    }
  }
`

export const Snowland = () => {
  const materialRef = useRef<any>(null)
  const baseMeshRef = useRef<Mesh>(null)
  const detailMeshRef = useRef<Mesh>(null)

  // ref для зафіксованого центру:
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

    // 1. Налаштовуємо основні текстури для великого кільця (діаметр 1000 м)
    const base = [snowDiff, snowRough, snowDisp, sandNormal, snowAO]
    base.forEach(t => {
      t.wrapS = t.wrapT = RepeatWrapping
      t.repeat.set(50, 50) // 1000 м / 50 = 1 тайл на 20 метрів
      t.needsUpdate = true
    })

    // 2. Робимо легкі клони для квадрата (той самий GPU-буфер, але інший repeat)
    // TRACK_AREA_SIZE / 20 м, щоб масштаб сніжинок збігався 1-в-1 з фоновим кільцем
    const detailRepeat = TRACK_AREA_SIZE / 20
    const cloneWithRepeat = (tex: Texture, repeatCount: number) => {
      const cloned = tex.clone()
      cloned.wrapS = cloned.wrapT = RepeatWrapping
      cloned.repeat.set(repeatCount, repeatCount)
      cloned.needsUpdate = true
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
        map: cloneWithRepeat(snowDiff, detailRepeat),
        roughnessMap: cloneWithRepeat(snowRough, detailRepeat),
        normalMap: cloneWithRepeat(sandNormal, detailRepeat),
        aoMap: cloneWithRepeat(snowAO, detailRepeat)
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

    // 2. Сітка перестрибує лише при віддаленні > 5 м
    const recenterThreshold = step * 24 // ~4.68 м, кратно кроку вершин!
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

    // Передаємо у менеджер слідів САМЕ snapX, snapZ
    snowTracksManager.updateTexture(snapX, snapZ, nowSec)

    if (materialRef.current) {
      // Беремо координати, для яких текстура РЕАЛЬНО була намальована востаннє!
      materialRef.current.uniforms.uTrackCenter.value.set(
        snowTracksManager.center.x,
        snowTracksManager.center.z
      )
      materialRef.current.uniforms.uVisibleCenter.value.set(
        smoothWindowRef.current.x,
        smoothWindowRef.current.z
      )
    }

    // Рухаємо фонове кільце слідом за центром, щоб отвір завжди був під зоною слідів
    if (baseMeshRef.current) {
      baseMeshRef.current.position.set(snapX, SNOW_LAYER_HEIGHT - 0.002, snapZ)

      const baseTileSize = 1000 / 50 // 20 метрів на 1 тайл
      const baseOffsetX = snapX / baseTileSize
      const baseOffsetY = -snapZ / baseTileSize

      Object.values(baseTextures).forEach(tex => {
        tex.offset.set(baseOffsetX, baseOffsetY)
      })
    }

    // Рухаємо високополігональний квадрат слідом за камерою з прив'язкою до кроку сітки
    if (detailMeshRef.current) {
      detailMeshRef.current.position.set(snapX, 0.002, snapZ)

      const detailTileSize = 20 // 20 метрів на 1 тайл (збігається з baseTileSize)
      const offsetX = snapX / detailTileSize
      const offsetY = -snapZ / detailTileSize

      Object.values(detailTextures).forEach(tex => {
        tex.offset.set(offsetX, offsetY)
      })
    }
  })

  return (
    <RigidBody type="fixed" colliders={false}>
      {/* Верхня границя колайдера на Y = 0.20 (на 0.15 м нижче поверхні снігу 0.35) */}
      <CuboidCollider args={[500, 0.2, 500]} position={[0, 0, 0]} />

      {/* 1. Зовнішня фонова рівнина снігу на тій самій висоті (0.35), з отвором R=16 м під сліди */}
      <mesh
        ref={baseMeshRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, SNOW_LAYER_HEIGHT - 0.002, 0]}
        receiveShadow
      >
        <ringGeometry args={[16, 500, 128, 16]} />
        <meshStandardMaterial
          {...baseTextures}
          metalness={0}
          roughness={2}
          normalScale={new Vector2(1, 1)}
          aoMapIntensity={1.5}
          color="#e8f8fc"
        />
      </mesh>

      {/* 2. Високополігональна зона навколо гравця для справжнього 3D-продавлювання */}
      <mesh
        ref={detailMeshRef}
        frustumCulled={false}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.002, 0]}
        receiveShadow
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
          roughness={2}
          normalScale={new Vector2(1, 1)}
          aoMapIntensity={1.5}
          color="#e8f8fc"
        />
      </mesh>
    </RigidBody>
  )
}
