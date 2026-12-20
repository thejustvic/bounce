import {useGLTF} from '@react-three/drei'
import {useFrame, useGraph} from '@react-three/fiber'
import {JSX, useMemo, useRef} from 'react'
import * as THREE from 'three'
import {SkeletonUtils} from 'three-stdlib'
import {CELL_STEP, gridToWorld} from './tetromino-grid'

export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'
export type RotationIndex = 0 | 1 | 2 | 3 // 0°, 90°, 180°, 270°
export const TETROMINO_COLORS: Record<TetrominoType, string> = {
  I: '#7CE8FF', // Крижаний блакитний
  O: '#FFE46B', // Медовий жовтий
  T: '#D59BFF', // Лавандовий
  S: '#7CF29C', // М'ятний
  Z: '#FF8585', // Кораловий
  J: '#82B1FF', // Волошковий
  L: '#FFB36B' // Персиково-рудий
}
const BULGE_Z = 1.38 // Опуклість кота по глибині (Z) без викривлення силуету в сітці!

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
  aliveCount?: number // Скільки сегментів кота залишилось живими (1..4, за замовчуванням 4)
  partCells?: [number, number][]
}

// Базові локальні координати (0 = голова на +1.5 ... 3 = хвіст на -1.5)
// 1. Виправлені форми: у T-блоці спинка вигинається вгору без перестрибування хвоста
const BASE_SHAPES: Record<TetrominoType, [number, number][]> = {
  I: [
    [1.5, 0],
    [0.5, 0],
    [-0.5, 0],
    [-1.5, 0]
  ],
  O: [
    [0.5, 0.5],
    [-0.5, 0.5],
    [-0.5, -0.5],
    [0.5, -0.5]
  ],
  // Стягуємо середні сегменти ближче до центру (±0.22 замість ±0.35),
  // щоб разом вони займали ширину рівно 1 клітинки, а не розповзалися пірамідою
  T: [
    [1.05, 0],
    [0.22, 0],
    [-0.22, 0],
    [-1.05, 0]
  ],
  S: [
    [1, 1],
    [0, 1],
    [0, 0],
    [-1, 0]
  ],
  Z: [
    [1, 0],
    [0, 0],
    [0, 1],
    [-1, 1]
  ],
  J: [
    [1, 1],
    [1, 0],
    [0, 0],
    [-1, 0]
  ],
  L: [
    [1, 0],
    [0, 0],
    [-1, 0],
    [-1, 1]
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
  ...props
}: CatTetrominoProps) {
  const {scene} = useGLTF('/models/cat-tetromino.glb')
  const clone = useMemo(() => SkeletonUtils.clone(scene), [scene])
  const {nodes, materials} = useGraph(clone) as any

  // Запам'ятовуємо початкові координати кісток із Blender
  const restPositions = useMemo(() => {
    return [nodes.Bone_0, nodes.Bone_1, nodes.Bone_2, nodes.Bone_3].map(b =>
      b.position.clone()
    )
  }, [nodes])

  const {material, backMaterial} = useMemo(() => {
    const srcMat = materials.Material_0 as THREE.MeshStandardMaterial
    const mat = srcMat.clone()

    const targetColor = new THREE.Color(tintColor ?? TETROMINO_COLORS[type])
    const finalColor = new THREE.Color('#FFFFFF').lerp(targetColor, 0.8)

    mat.color.copy(finalColor)
    mat.emissive.copy(finalColor)
    mat.emissiveIntensity = 0.06
    mat.roughness = 0.82
    mat.metalness = 0.0
    mat.needsUpdate = true

    // Клонуємо оригінальний матеріал разом із його текстурою шерсті,
    // але масштабуємо UV у ділянку чистої шерсті спинки (без очей та носика!)
    const backMat = srcMat.clone()
    if (srcMat.map) {
      const furPatchMap = srcMat.map.clone()
      furPatchMap.wrapS = THREE.MirroredRepeatWrapping
      furPatchMap.wrapT = THREE.MirroredRepeatWrapping
      furPatchMap.repeat.set(0.32, 0.22) // Беремо невеликий фрагмент чистої шерсті
      furPatchMap.offset.set(0.22, 0.47) // Координата чистої рудої шерсті на потилиці
      furPatchMap.needsUpdate = true
      backMat.map = furPatchMap
    }

    backMat.color.copy(finalColor)
    backMat.emissive.copy(finalColor)
    backMat.emissiveIntensity = 0.06
    backMat.roughness = 0.82
    backMat.metalness = 0.0
    backMat.needsUpdate = true

    return {material: mat, backMaterial: backMat}
  }, [materials.Material_0, tintColor, type])
  // 1. Для T-блока в BASE_SHAPES залишаємо горизонтальну лінію
  // (вертикальний поворот 90° і 270° виконає зовнішня група!)
  const targetOffsets = useMemo(() => {
    if (type === 'T') {
      return BASE_SHAPES.T // Завжди рахуємо базову горизонтальну T
    }

    if (type === 'I' && rotationIndex === 2) {
      return [...BASE_SHAPES[type]].reverse()
    }

    return BASE_SHAPES[type].map(pt => rotatePoint(pt, rotationIndex))
  }, [type, rotationIndex])

  const innerGroupRef = useRef<THREE.Group>(null)

  // Зберігаємо поточну швидкість (velocity) для кожної кістки по X, Y, RotZ, ScaleX, ScaleY та групи
  const velRef = useRef({
    x: [0, 0, 0, 0],
    y: [0, 0, 0, 0],
    rotZ: [0, 0, 0, 0],
    scaleX: [0, 0, 0, 0],
    scaleY: [0, 0, 0, 0],
    groupZ: 0
  })

  useFrame((_, delta) => {
    const v = velRef.current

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
        320, // Жорсткість пружини
        24, // Затухання (чим менше — тим більше "желейного" відскоку)
        delta
      )
      innerGroupRef.current.rotation.z = nextGZ
      v.groupZ = nextVelGZ
    }

    // 2. Пружинне перетікання 4 кісток із хвильовою затримкою від голови до хвоста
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

        // 1. Одиночний кубик 1x1 -> залишається тільки мордочка (Bone_0)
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
          return
        }

        // 2. Вкорочений кіт на 2 або 3 клітинки -> Bone_0 = голова, Bone_3 = хвіст!
        const mappedIdx =
          i === 0 ? 0 : i === 3 ? count - 1 : Math.min(1, count - 1)
        const [col, row] = partCells[mappedIdx]
        const [wx, wy] = gridToWorld(col, row)

        // При 2 клітинках ховаємо обидві середні кістки (i = 1, 2);
        // При 3 клітинках ховаємо одну середню (i = 2), щоб Bone_1 займала рівно 1 центральну клітинку!
        const isCollapsedMiddle =
          (count === 2 && (i === 1 || i === 2)) || (count === 3 && i === 2)
        const targetS = isCollapsedMiddle ? 0.001 : 1.0

        // Рахуємо кут кожної кістки вздовж сусідніх клітинок шматочка (а не по діагоналі 45°!)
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
        return
      }

      const [tx, ty] = targetOffsets[i]
      const baseRestX = 1.5 - i

      // Якщо частина кота згоріла (i >= aliveCount), кістка підтягується до останнього живого сегмента і стискається в 0
      const isAlive = i < (aliveCount ?? 4)
      const effectiveIdx = isAlive ? i : Math.max(0, (aliveCount ?? 4) - 1)
      const [etx, ety] = targetOffsets[effectiveIdx]

      let targetX = rest.x + ((isAlive ? tx : etx) - baseRestX) * CELL_STEP
      let targetY = rest.y + (isAlive ? ty : ety) * CELL_STEP
      let targetScaleX = isAlive ? 1.0 : 0.001
      let targetScaleY = isAlive ? 1.0 : 0.001

      let angle = 0
      if (type !== 'T') {
        const prevPt = targetOffsets[Math.max(0, i - 1)]
        const nextPt = targetOffsets[Math.min(3, i + 1)]
        angle = Math.atan2(prevPt[1] - nextPt[1], prevPt[0] - nextPt[0])
      }

      if (type === 'T' && isAlive) {
        const isMiddle = i === 1 || i === 2
        const isInverted = rotationIndex === 2
        targetScaleX = isMiddle ? 0.65 : 0.95
        targetScaleY = isMiddle ? 1.75 : 0.9
        targetY =
          rest.y + (isMiddle ? 0.38 * CELL_STEP * (isInverted ? -1 : 1) : 0)
        angle = 0
      }

      // Короткий шлях для пружини, щоб кістки не прокручувались на повний оберт
      let diff = ((angle - bone.rotation.z + Math.PI) % (Math.PI * 2)) - Math.PI
      if (diff < -Math.PI) {
        diff += Math.PI * 2
      }
      const shortestTargetAngle = bone.rotation.z + diff

      const stiffness = 360 - i * 35
      const damping = 23 - i * 1.2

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
    })
  })

  return (
    <group {...props} dispose={null}>
      <group ref={innerGroupRef}>
        <primitive object={nodes.Bone_0} />
        <primitive object={nodes.Bone_1} />
        <primitive object={nodes.Bone_2} />
        <primitive object={nodes.Bone_3} />
        {/* <primitive object={nodes.neutral_bone} /> */}
        <skinnedMesh
          geometry={nodes.geometry_0.geometry}
          material={material}
          skeleton={nodes.geometry_0.skeleton}
        />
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

// Утиліта 1D-пружини з інерцією (stiffness = жорсткість, damping = затухання)
function springStep(
  current: number,
  target: number,
  velocity: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const clampedDt = Math.min(dt, 0.05) // Захист від стрибків при просіданні FPS
  const force = (target - current) * stiffness
  const newVelocity =
    (velocity + force * clampedDt) * Math.exp(-damping * clampedDt)
  const newValue = current + newVelocity * clampedDt
  return [newValue, newVelocity]
}
