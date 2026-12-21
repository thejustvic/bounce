// oxlint-disable typescript/no-non-null-assertion typescript/no-unnecessary-type-assertion
import {useGLTF} from '@react-three/drei'
import {useFrame, useGraph} from '@react-three/fiber'
import {JSX, useEffect, useMemo, useRef, useState} from 'react'
import * as THREE from 'three'
import {SkeletonUtils} from 'three-stdlib'
import {
  CELL_STEP,
  gridToWorld,
  RotationIndex,
  TetrominoType
} from './tetromino-grid'

export const TETROMINO_COLORS: Record<TetrominoType, string> = {
  I: '#7CE8FF', // Крижаний блакитний
  O: '#FFE46B', // Медовий жовтий
  T: '#D59BFF', // Лавандовий
  S: '#7CF29C', // М'ятний
  Z: '#FF8585', // Кораловий
  J: '#82B1FF', // Волошковий
  L: '#FFB36B' // Персиково-рудий
}
const BULGE_Z = 1.38

// Глобальний кеш матеріалів: 1 пара (тіло + заглушка) на кожен колір замість створення в кожному коті
const sharedMaterialsCache = new Map<
  string,
  {
    material: THREE.MeshStandardMaterial
    backMaterial: THREE.MeshStandardMaterial
  }
>()

function getSharedCatMaterials(
  srcMat: THREE.MeshStandardMaterial,
  colorHex: string
) {
  const cached = sharedMaterialsCache.get(colorHex)
  if (cached) {
    return cached
  }

  const targetColor = new THREE.Color(colorHex)
  const finalColor = new THREE.Color('#FFFFFF').lerp(targetColor, 0.8)

  const mat = srcMat.clone()
  mat.color.copy(finalColor)
  mat.emissive.copy(finalColor)
  mat.emissiveIntensity = 0.06
  mat.roughness = 0.82
  mat.metalness = 0.0
  mat.needsUpdate = true

  const backMat = srcMat.clone()
  if (srcMat.map) {
    const furPatchMap = srcMat.map.clone()
    furPatchMap.wrapS = THREE.MirroredRepeatWrapping
    furPatchMap.wrapT = THREE.MirroredRepeatWrapping
    furPatchMap.repeat.set(0.32, 0.22)
    furPatchMap.offset.set(0.22, 0.47)
    furPatchMap.needsUpdate = true
    backMat.map = furPatchMap
  }

  backMat.color.copy(finalColor)
  backMat.emissive.copy(finalColor)
  backMat.emissiveIntensity = 0.06
  backMat.roughness = 0.82
  backMat.metalness = 0.0
  backMat.needsUpdate = true

  const pair = {material: mat, backMaterial: backMat}
  sharedMaterialsCache.set(colorHex, pair)
  return pair
}

export interface CatSegmentState {
  boneIndex: number
  col: number
  row: number
  alive: boolean
}

type CatTetrominoProps = JSX.IntrinsicElements['group'] & {
  type: TetrominoType
  rotationIndex?: RotationIndex
  tintColor?: string
  aliveCount?: number
  partCells?: [number, number][]
  isPlaced?: boolean // true для приземлених котів, яких можна запекти після зупинки пружини
}

const BASE_SHAPES: Record<TetrominoType, [number, number][]> = {
  I: [
    [1.5, +0],
    [0.5, +0],
    [-0.5, +0],
    [-1.5, +0]
  ],
  O: [
    [0.5, 0.5],
    [-0.5, 0.5],
    [-0.5, -0.5],
    [0.5, -0.5]
  ],
  T: [
    [1.02, +0],
    [0.14, +0],
    [-0.14, +0],
    [-1.02, +0]
  ],
  S: [
    [+1, +1],
    [+0, +1],
    [+0, +0],
    [-1, +0]
  ],
  Z: [
    [+1, +0],
    [+0, +0],
    [+0, +1],
    [-1, +1]
  ],
  J: [
    [+1, +1],
    [+1, +0],
    [+0, +0],
    [-1, +0]
  ],
  L: [
    [+1, +0],
    [+0, +0],
    [-1, +0],
    [-1, +1]
  ]
}

function rotatePoint(
  [x, y]: [number, number],
  times: RotationIndex
): [number, number] {
  let rx = x
  let ry = y
  for (let i = 0; i < times; i++) {
    const nextX = ry
    const nextY = -rx
    rx = nextX
    ry = nextY
  }
  return [rx, ry]
}

export function TetrominoCat({
  type,
  rotationIndex = 0,
  tintColor,
  aliveCount = 4,
  partCells,
  isPlaced,
  ...props
}: CatTetrominoProps) {
  const {scene} = useGLTF('/models/cat-tetromino.glb')
  const clone = useMemo(() => SkeletonUtils.clone(scene), [scene])
  const {nodes, materials} = useGraph(clone) as any

  const skinnedMeshRef = useRef<THREE.SkinnedMesh>(null)
  const [bakedGeo, setBakedGeo] = useState<THREE.BufferGeometry | null>(null)

  // Формуємо унікальний ключ форми для повторного використання запеченої геометрії
  const shapeCacheKey = useMemo(() => {
    const partsKey = partCells
      ? partCells.map(([c, r]) => `${c},${r}`).join(';')
      : 'full'
    return `${type}:${rotationIndex}:${aliveCount}:${partsKey}`
  }, [type, rotationIndex, aliveCount, partCells])

  // Якщо форма котика змінилася (наприклад, після згорання рядка), скидаємо запечену геометрію,
  // щоб котик плавно анімувався у нову форму і знову запікся
  useEffect(() => {
    isSettledRef.current = false
    setBakedGeo(null)
  }, [shapeCacheKey])

  const restPositions = useMemo(() => {
    return [nodes.Bone_0, nodes.Bone_1, nodes.Bone_2, nodes.Bone_3].map(b =>
      b.position.clone()
    )
  }, [nodes])

  const {material, backMaterial} = useMemo(() => {
    const srcMat = materials.Material_0 as THREE.MeshStandardMaterial
    const colorHex = tintColor ?? TETROMINO_COLORS[type]
    return getSharedCatMaterials(srcMat, colorHex)
  }, [materials.Material_0, tintColor, type])

  const targetOffsets = useMemo(() => {
    if (type === 'T') {
      return BASE_SHAPES.T
    }
    if (type === 'I' && rotationIndex === 2) {
      return [...BASE_SHAPES[type]].reverse()
    }
    return BASE_SHAPES[type].map(pt => rotatePoint(pt, rotationIndex))
  }, [type, rotationIndex])

  const innerGroupRef = useRef<THREE.Group>(null)
  const isSettledRef = useRef(false)

  // Пробуджуємо фізику кісток тільки при реальній зміні форми або повороту
  useEffect(() => {
    isSettledRef.current = false
  }, [type, rotationIndex, partCells, aliveCount])

  const velRef = useRef({
    x: [+0, +0, +0, +0],
    y: [+0, +0, +0, +0],
    rotZ: [+0, +0, +0, +0],
    scaleX: [+0, +0, +0, +0],
    scaleY: [+0, +0, +0, +0],
    groupZ: 0
  })

  useFrame((_, delta) => {
    // Якщо пружина вже стабілізувалася (~0.4с після зміни стану) — пропускаємо кадр (0 навантаження на CPU)
    if (isSettledRef.current) {
      return
    }

    const v = velRef.current
    let maxError = 0
    let maxSpeed = 0

    // 1. Пружинний поворот усієї групи для вертикальних станів T-блока
    if (innerGroupRef.current) {
      let targetGroupZ = 0
      if (type === 'T') {
        if (rotationIndex === 1) {
          targetGroupZ = -Math.PI / 2
        }
        if (rotationIndex === 3) {
          targetGroupZ = Math.PI / 2
        }
      }
      const [nextGZ, nextVelGZ] = springStep(
        innerGroupRef.current.rotation.z,
        targetGroupZ,
        v.groupZ,
        320,
        24,
        delta
      )
      innerGroupRef.current.rotation.z = nextGZ
      v.groupZ = nextVelGZ

      maxError = Math.max(maxError, Math.abs(targetGroupZ - nextGZ))
      maxSpeed = Math.max(maxSpeed, Math.abs(nextVelGZ))
    }

    // 2. Пружинне перетікання 4 кісток
    const bones: THREE.Bone[] = [
      nodes.Bone_0,
      nodes.Bone_1,
      nodes.Bone_2,
      nodes.Bone_3
    ]

    bones.forEach((bone, i) => {
      if (!bone) {
        return
      }

      const rest = restPositions[i]

      // РЕЖИМ ВКОРОЧЕНОГО КОТА (1, 2 або 3 клітинки після згорання рядків):
      if (partCells && partCells.length > 0) {
        const count = partCells.length

        if (count === 1) {
          const [wx, wy] = gridToWorld(partCells[0][0], partCells[0][1])
          const isHead = i === 0
          const targetS = isHead ? 1.0 : 0.001

          ;[bone.position.x, v.x[i]] = springStep(
            bone.position.x,
            wx,
            v.x[i],
            360,
            25,
            delta
          )
          ;[bone.position.y, v.y[i]] = springStep(
            bone.position.y,
            rest.y + wy,
            v.y[i],
            360,
            25,
            delta
          )
          ;[bone.rotation.z, v.rotZ[i]] = springStep(
            bone.rotation.z,
            0,
            v.rotZ[i],
            360,
            25,
            delta
          )
          ;[bone.scale.x, v.scaleX[i]] = springStep(
            bone.scale.x,
            targetS,
            v.scaleX[i],
            380,
            25,
            delta
          )
          ;[bone.scale.y, v.scaleY[i]] = springStep(
            bone.scale.y,
            targetS,
            v.scaleY[i],
            380,
            25,
            delta
          )
          bone.scale.z = targetS

          maxError = Math.max(
            maxError,
            Math.abs(wx - bone.position.x),
            Math.abs(rest.y + wy - bone.position.y),
            Math.abs(targetS - bone.scale.x)
          )
          maxSpeed = Math.max(maxSpeed, Math.abs(v.x[i]), Math.abs(v.y[i]))
          return
        }

        const mappedIdx =
          i === 0 ? 0 : i === 3 ? count - 1 : Math.min(1, count - 1)
        const [col, row] = partCells[mappedIdx]
        const [wx, wy] = gridToWorld(col, row)

        const isCollapsedMiddle =
          (count === 2 && (i === 1 || i === 2)) || (count === 3 && i === 2)
        const targetS = isCollapsedMiddle ? 0.001 : 1.0

        const refA =
          mappedIdx < count - 1
            ? partCells[mappedIdx]
            : partCells[mappedIdx - 1]
        const refB =
          mappedIdx < count - 1
            ? partCells[mappedIdx + 1]
            : partCells[mappedIdx]
        const rawAngle = Math.atan2(refA[1] - refB[1], refA[0] - refB[0])
        const angle = Math.round(rawAngle / (Math.PI / 2)) * (Math.PI / 2)

        ;[bone.position.x, v.x[i]] = springStep(
          bone.position.x,
          wx,
          v.x[i],
          360,
          25,
          delta
        )
        ;[bone.position.y, v.y[i]] = springStep(
          bone.position.y,
          rest.y + wy,
          v.y[i],
          360,
          25,
          delta
        )
        ;[bone.rotation.z, v.rotZ[i]] = springStep(
          bone.rotation.z,
          angle,
          v.rotZ[i],
          360,
          25,
          delta
        )
        ;[bone.scale.x, v.scaleX[i]] = springStep(
          bone.scale.x,
          targetS,
          v.scaleX[i],
          380,
          25,
          delta
        )
        ;[bone.scale.y, v.scaleY[i]] = springStep(
          bone.scale.y,
          targetS,
          v.scaleY[i],
          380,
          25,
          delta
        )
        bone.scale.z = isCollapsedMiddle ? 0.001 : BULGE_Z

        maxError = Math.max(
          maxError,
          Math.abs(wx - bone.position.x),
          Math.abs(rest.y + wy - bone.position.y),
          Math.abs(angle - bone.rotation.z),
          Math.abs(targetS - bone.scale.x)
        )
        maxSpeed = Math.max(
          maxSpeed,
          Math.abs(v.x[i]),
          Math.abs(v.y[i]),
          Math.abs(v.rotZ[i])
        )
        return
      }

      // РЕЖИМ ЦІЛОГО КОТА (4 клітинки):
      const rawPt = targetOffsets[i]
      const isAlive = i < (aliveCount ?? 4)
      const effectiveIdx = isAlive ? i : Math.max(0, (aliveCount ?? 4) - 1)

      let [tx, ty] = targetOffsets[effectiveIdx]
      const isCurvedPiece =
        isAlive &&
        (i === 1 || i === 2) &&
        (type === 'S' || type === 'Z' || type === 'J' || type === 'L')

      if (isCurvedPiece) {
        const prev = targetOffsets[i - 1]
        const next = targetOffsets[i + 1]
        tx = rawPt[+0] * 0.92 + (prev[+0] + next[+0]) * 0.04
        ty = rawPt[+1] * 0.92 + (prev[+1] + next[+1]) * 0.04
      }

      const isStraightI = type === 'I'
      let targetX = tx * CELL_STEP
      let targetY = ty * CELL_STEP
      let angle = 0

      if (type === 'T') {
        const isMiddle = i === 1 || i === 2
        const isInverted = rotationIndex === 2
        targetY =
          rest.y + (isMiddle ? 0.58 * CELL_STEP * (isInverted ? -1 : 1) : 0)
        angle = 0
      } else if (type === 'O') {
        targetX = tx * 0.86 * CELL_STEP
        targetY = ty * 0.86 * CELL_STEP

        const baseOAngles = [0, Math.PI / 4, (3 * Math.PI) / 4, Math.PI]
        angle = baseOAngles[i] - rotationIndex * (Math.PI / 2)
      } else {
        if (type === 'S' || type === 'Z') {
          const p0 = targetOffsets[+0]
          const p1 = targetOffsets[+1]
          const endAngle = Math.atan2(p0[+1] - p1[+1], p0[+0] - p1[+0])

          const p2 = targetOffsets[+2]
          const midAngle = Math.atan2(p1[+1] - p2[+1], p1[+0] - p2[+0])
          let bendDiff =
            ((midAngle - endAngle + Math.PI) % (Math.PI * 2)) - Math.PI
          if (bendDiff < -Math.PI) {
            bendDiff += Math.PI * 2
          }

          angle = i === 0 || i === 3 ? endAngle : endAngle + bendDiff * 0.5
        } else {
          const prevPt = i > 0 ? targetOffsets[i - 1] : null
          const currPt = targetOffsets[i]
          const nextPt = i < 3 ? targetOffsets[i + 1] : null

          const vHead = prevPt
            ? [prevPt[+0] - currPt[+0], prevPt[+1] - currPt[+1]]
            : [currPt[+0] - nextPt![+0], currPt[+1] - nextPt![+1]]
          const vTail = nextPt
            ? [currPt[+0] - nextPt[+0], currPt[+1] - nextPt![+1]]
            : vHead

          angle = Math.atan2(vHead[+1] + vTail[+1], vHead[+0] + vTail[+0])
        }
      }

      const isHead = i === 0
      const isCenterT = type === 'T' && (i === 1 || i === 2)
      const isO = type === 'O'

      const targetScaleX = isAlive
        ? isCenterT
          ? 1.02
          : isO
            ? 0.92
            : isHead
              ? 0.88
              : isCurvedPiece
                ? 0.96
                : 0.94
        : 0.001

      const targetScaleY = isAlive
        ? isCenterT
          ? 1.78
          : isO
            ? 0.92
            : isCurvedPiece
              ? 1.04
              : 0.96
        : 0.001

      let diff = ((angle - bone.rotation.z + Math.PI) % (Math.PI * 2)) - Math.PI
      if (diff < -Math.PI) {
        diff += Math.PI * 2
      }
      const shortestTargetAngle = bone.rotation.z + diff

      const stiffness = 360 - i * 35
      const damping = (isStraightI ? 28 : 23) - i * 1.2

      ;[bone.position.x, v.x[i]] = springStep(
        bone.position.x,
        targetX,
        v.x[i],
        stiffness,
        damping,
        delta
      )
      ;[bone.position.y, v.y[i]] = springStep(
        bone.position.y,
        targetY,
        v.y[i],
        stiffness,
        damping,
        delta
      )
      ;[bone.rotation.z, v.rotZ[i]] = springStep(
        bone.rotation.z,
        shortestTargetAngle,
        v.rotZ[i],
        stiffness,
        damping,
        delta
      )
      ;[bone.scale.x, v.scaleX[i]] = springStep(
        bone.scale.x,
        targetScaleX,
        v.scaleX[i],
        stiffness,
        damping,
        delta
      )
      ;[bone.scale.y, v.scaleY[i]] = springStep(
        bone.scale.y,
        targetScaleY,
        v.scaleY[i],
        stiffness,
        damping,
        delta
      )
      bone.scale.z = isAlive ? BULGE_Z : 0.001

      maxError = Math.max(
        maxError,
        Math.abs(targetX - bone.position.x),
        Math.abs(targetY - bone.position.y),
        Math.abs(shortestTargetAngle - bone.rotation.z),
        Math.abs(targetScaleX - bone.scale.x),
        Math.abs(targetScaleY - bone.scale.y)
      )
      maxSpeed = Math.max(
        maxSpeed,
        Math.abs(v.x[i]),
        Math.abs(v.y[i]),
        Math.abs(v.rotZ[i]),
        Math.abs(v.scaleX[i]),
        Math.abs(v.scaleY[i])
      )
    })

    if (maxError < 0.001 && maxSpeed < 0.005) {
      isSettledRef.current = true

      // Як тільки приземлений котик перестав пружинити — запікаємо його у статичний BufferGeometry
      if (isPlaced && skinnedMeshRef.current && !bakedGeo) {
        const staticGeo = bakeSkinnedMeshToStaticGeometry(
          skinnedMeshRef.current,
          shapeCacheKey
        )
        setBakedGeo(staticGeo)
      }
    }
  })

  return (
    <group {...props} dispose={null}>
      <group ref={innerGroupRef}>
        {bakedGeo ? (
          // Легкий статичний Mesh без скелета та кісток (0 навантаження на CPU!)
          <mesh geometry={bakedGeo} material={material} />
        ) : (
          // Живий SkinnedMesh працює тільки під час падіння та ~0.4с після приземлення
          <>
            <primitive object={nodes.Bone_0} />
            <primitive object={nodes.Bone_1} />
            <primitive object={nodes.Bone_2} />
            <primitive object={nodes.Bone_3} />
            <skinnedMesh
              ref={skinnedMeshRef}
              frustumCulled={false}
              geometry={nodes.geometry_0.geometry}
              material={material}
              skeleton={nodes.geometry_0.skeleton}
            />
          </>
        )}

        {partCells?.length === 1 && (
          <mesh
            position={[
              gridToWorld(partCells[0][0], partCells[0][1])[0] - 0.15,
              gridToWorld(partCells[0][0], partCells[0][1])[1],
              0
            ]}
            scale={[0.58, 0.72, 0.74]}
            material={backMaterial}
          >
            <sphereGeometry args={[0.48, 24, 24]} />
          </mesh>
        )}
      </group>
    </group>
  )
}

function springStep(
  current: number,
  target: number,
  velocity: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const clampedDt = Math.min(dt, 0.05)
  const force = (target - current) * stiffness
  const newVelocity =
    (velocity + force * clampedDt) * Math.exp(-damping * clampedDt)
  const newValue = current + newVelocity * clampedDt
  return [newValue, newVelocity]
}

const bakedGeometryCache = new Map<string, THREE.BufferGeometry>()

function bakeSkinnedMeshToStaticGeometry(
  skinnedMesh: THREE.SkinnedMesh,
  cacheKey: string
): THREE.BufferGeometry {
  const existing = bakedGeometryCache.get(cacheKey)
  if (existing) {
    return existing
  }

  // Примусово оновлюємо світові матриці всіх кісток перед запіканням
  skinnedMesh.updateMatrixWorld(true)
  skinnedMesh.skeleton.update()

  const srcGeo = skinnedMesh.geometry
  const bakedGeo = srcGeo.clone()

  // Видаляємо атрибути ваг і індексів кісток, бо геометрія тепер статична
  bakedGeo.deleteAttribute('skinIndex')
  bakedGeo.deleteAttribute('skinWeight')

  const posAttr = bakedGeo.getAttribute('position') as THREE.BufferAttribute
  const normAttr = bakedGeo.getAttribute('normal') as
    | THREE.BufferAttribute
    | undefined

  const vertex = new THREE.Vector3()
  const normal = new THREE.Vector3()
  // const normalMatrix = new THREE.Matrix3()

  // Трансформуємо кожну вершину відповідно до поточних позицій кісток
  for (let i = 0; i < posAttr.count; i++) {
    vertex.fromBufferAttribute(posAttr, i)
    skinnedMesh.applyBoneTransform(i, vertex)
    posAttr.setXYZ(i, vertex.x, vertex.y, vertex.z)

    if (normAttr) {
      normal.fromBufferAttribute(normAttr, i)
      // Застосовуємо поворот кісток до нормалей, щоб зберегти м'яке освітлення
      skinnedMesh.applyBoneTransform(i, normal)
      // Віднімаємо зміщення (translation), залишаючи тільки поворот/масштаб нормалі
      const origin = new THREE.Vector3(0, 0, 0)
      skinnedMesh.applyBoneTransform(i, origin)
      normal.sub(origin).normalize()
      normAttr.setXYZ(i, normal.x, normal.y, normal.z)
    }
  }

  posAttr.needsUpdate = true
  if (normAttr) {
    normAttr.needsUpdate = true
  }
  bakedGeo.computeBoundingSphere()

  bakedGeometryCache.set(cacheKey, bakedGeo)
  return bakedGeo
}
