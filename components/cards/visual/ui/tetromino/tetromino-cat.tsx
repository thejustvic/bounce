// oxlint-disable typescript/no-non-null-assertion typescript/no-unnecessary-type-assertion
import {useGLTF} from '@react-three/drei'
import {useFrame, useGraph} from '@react-three/fiber'
import {JSX, useMemo, useRef} from 'react'
import * as THREE from 'three'
import {SkeletonUtils} from 'three-stdlib'
import {
  CELL_STEP,
  getOccupiedCells,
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

// 1. Точні координати клітинок, синхронізовані з RAW_CELLS у tetromino-grid.ts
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

  const debugCells = useMemo(() => {
    // 1. Якщо це обрізаний кіт (1..3 клітинки) — його координати вже в світових клітинках
    if (partCells && partCells.length > 0) {
      return partCells.map(([col, row]) => gridToWorld(col, row))
    }

    // 2. Для цілого кота (4 клітинки) беремо локальні зміщення відносно (0, 0)
    const raw = getOccupiedCells(type, rotationIndex, 0, 0)

    // Для I та O локальний центр моделі [0, 0] лежить посередині між 4 клітинками,
    // тому віднімаємо середнє арифметичне (як у pivotToWorld)
    if (type === 'I' || type === 'O') {
      const avgX = raw.reduce((s, [x]) => s + x, 0) / 4
      const avgY = raw.reduce((s, [, y]) => s + y, 0) / 4
      return raw.map(([x, y]): [number, number, number] => [
        (x - avgX) * CELL_STEP,
        (y - avgY) * CELL_STEP,
        0
      ])
    }

    return raw.map(([x, y]): [number, number, number] => [
      x * CELL_STEP,
      y * CELL_STEP,
      0
    ])
  }, [type, rotationIndex, partCells])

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

  const targetOffsets = useMemo(() => {
    if (type === 'T') {
      return BASE_SHAPES.T
    }
    if (type === 'I' && rotationIndex === 2) {
      return [...BASE_SHAPES[type]].reverse()
    }
    if (type === 'O') {
      return BASE_SHAPES.O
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

        // 2. Вкорочений кіт на 2 або 3 клітинки -> Bone_0 = голова, Bone_3 = хвіст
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

      // РЕЖИМ ЦІЛОГО КОТА (4 клітинки):
      // РЕЖИМ ЦІЛОГО КОТА (4 клітинки):
      const rawPt = targetOffsets[i]
      // const baseRestX = 1.5 - i

      const isAlive = i < (aliveCount ?? 4)
      const effectiveIdx = isAlive ? i : Math.max(0, (aliveCount ?? 4) - 1)

      // Згладжуємо позиції внутрішніх кісток (i = 1, 2) для S, Z, J, L,
      // щоб хребет ішов плавною дугою без накладання сегментів і складок!
      // 1. Мінімальне згладжування (0.88 / 0.06) — тримає кут максимально близьким до 90°,
      // але не дає мешу перекрутитися в складку
      let [tx, ty] = targetOffsets[effectiveIdx]
      const isCurvedPiece =
        isAlive &&
        (i === 1 || i === 2) &&
        (type === 'S' || type === 'Z' || type === 'J' || type === 'L')

      if (isCurvedPiece) {
        const prev = targetOffsets[i - 1]
        const next = targetOffsets[i + 1]
        // Легке втягування до центра згину (0.92 / 0.04) тримає спинку строго всередині дротяних кубів
        tx = rawPt[0] * 0.92 + (prev[0] + next[0]) * 0.04
        ty = rawPt[1] * 0.92 + (prev[1] + next[1]) * 0.04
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
        // Підтягуємо кістки на 14% до центру (0.86), щоб зовнішні контури спинки й носа не виступали за дроти
        targetX = tx * 0.86 * CELL_STEP
        targetY = ty * 0.86 * CELL_STEP

        const ringAngles = [
          -Math.PI / 4,
          Math.PI / 4,
          (3 * Math.PI) / 4,
          (-3 * Math.PI) / 4
        ]
        angle = ringAngles[i]
      } else {
        if (type === 'S' || type === 'Z') {
          // Для S та Z: голова й хвіст паралельні, а середина нахилена строго на ±35° без розвороту на 180°!
          const p0 = targetOffsets[0]
          const p1 = targetOffsets[1]
          const endAngle = Math.atan2(p0[1] - p1[1], p0[0] - p1[0])

          // Різниця між напрямком кінців і центральної перемички (завжди +90° або -90°)
          const p2 = targetOffsets[2]
          const midAngle = Math.atan2(p1[1] - p2[1], p1[0] - p2[0])
          let bendDiff =
            ((midAngle - endAngle + Math.PI) % (Math.PI * 2)) - Math.PI
          if (bendDiff < -Math.PI) {
            bendDiff += Math.PI * 2
          }

          // Крайні кістки (0, 3) дивляться вздовж кінців, середні (1, 2) повертаються лише на половину кута (45°)
          angle = i === 0 || i === 3 ? endAngle : endAngle + bendDiff * 0.5
        } else {
          // Для J, L, I: послідовний вигин уздовж хребта
          const prevPt = i > 0 ? targetOffsets[i - 1] : null
          const currPt = targetOffsets[i]
          const nextPt = i < 3 ? targetOffsets[i + 1] : null

          const vHead = prevPt
            ? [prevPt[0] - currPt[0], prevPt[1] - currPt[1]]
            : [currPt[0] - nextPt![0], currPt[1] - nextPt![1]]
          const vTail = nextPt
            ? [currPt[0] - nextPt[0], currPt[1] - nextPt[1]]
            : vHead

          angle = Math.atan2(vHead[1] + vTail[1], vHead[0] + vTail[0])
        }
      }

      // 2. Щільне заповнення кутів клітинок для S, Z, J, L та O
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
      // Короткий шлях для пружини, щоб кістки не прокручувались на повний оберт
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
      {/* Налагоджувальна каркасна сітка клітинок CELL_STEP × CELL_STEP */}
      {debugCells.map(([cx, cy, cz], idx) => (
        <mesh key={idx} position={[cx, cy, cz]} raycast={() => null}>
          <boxGeometry args={[CELL_STEP, CELL_STEP, BULGE_Z]} />
          <meshBasicMaterial
            color={material.color}
            transparent
            opacity={0} // change opacity to see the wireframe
            wireframe
            depthWrite={false}
          />
        </mesh>
      ))}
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
