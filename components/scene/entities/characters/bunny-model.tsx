/*
Command for boilerplate: npx gltfjsx@6.5.3 public/bunny.gltf --transform --types --resolution 1024
Files: bunny.gltf [1.45MB] > bunny.glb [397.81KB] (73%)
*/
import {useAnimations, useGLTF} from '@react-three/drei'
import {useFrame, useGraph} from '@react-three/fiber'
import {snowTracksManager} from '@scene/environments/winter/snow-tracks-store'
import {
  ActionNameBunny,
  getNextActionBunny
} from '@scene/utils/actions-of-models'
import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {
  AnimationClip,
  Bone,
  Euler,
  Group,
  LoopOnce,
  MathUtils,
  MeshStandardMaterial,
  Quaternion,
  SkinnedMesh,
  Vector3
} from 'three'
import {GLTF, SkeletonUtils} from 'three-stdlib'
import {usePlayerControls} from '../../utils/helpers'
import {ModelCharacteristics} from '../use-character-logic'

// Допоміжні вектори поза компонентом (щоб не навантажувати GC)
const _aimEuler = new Euler()
const _footPosL = new Vector3()
const _footPosR = new Vector3()
const _worldQuat = new Quaternion()
const _worldEuler = new Euler()
const _footOffset = new Vector3()

const LOWER_AND_ROOT_BONES_BUNNY = new Set([
  'Root',
  'Body',
  'Hips',
  'UpperLegL',
  'LowerLegL',
  'FootL',
  'PoleTargetL',
  'UpperLegR',
  'LowerLegR',
  'FootR',
  'PoleTargetR'
])

const WEAPON_ACTION_WEIGHT = 6

interface GLTFAction extends AnimationClip {
  name: ActionNameBunny
}

type GLTFResult = GLTF & {
  nodes: {
    Bunny: SkinnedMesh
    Carrot: SkinnedMesh
    Root: Bone
  }
  materials: {
    Atlas: MeshStandardMaterial
  }
  animations: GLTFAction[]
}

interface BunnyModelProps {
  characteristics: ModelCharacteristics
  isRemote?: boolean
}
export const BunnyModel = ({
  characteristics,
  isRemote = false
}: BunnyModelProps) => {
  const group = useRef<Group>(null)

  // рефи для відстеження торкання землі
  const wasFootLDown = useRef(false)
  const wasFootRDown = useRef(false)

  const {scene, animations} = useGLTF('/models/bunny.glb')
  const clone = useMemo(() => SkeletonUtils.clone(scene), [scene])
  const {nodes, materials} = useGraph(clone) as unknown as GLTFResult

  // 1. Фільтруємо треки кліпу 'Weapon' ДО ініціалізації useAnimations
  const processedAnimations = useMemo(() => {
    return animations.map(clip => {
      if (clip.name !== 'Weapon') {
        return clip
      }
      const upperClip = clip.clone()
      upperClip.tracks = upperClip.tracks.filter(track => {
        const boneName = track.name.split('.')[0]
        return !LOWER_AND_ROOT_BONES_BUNNY.has(boneName)
      })
      return upperClip
    })
  }, [animations])

  const {actions} = useAnimations(processedAnimations, group)

  const localControls = usePlayerControls({
    is3DSceneLocked: isRemote ? true : characteristics.is3DSceneLocked,
    withClickTimer: !isRemote
  })

  const [currentAction, setCurrentAction] = useState<ActionNameBunny>('Idle')

  const currentAimPitch = useRef(0)
  const wasAttackingRef = useRef(false)
  const smoothAttackBlend = useRef(0)

  const abdomenAimPivotRef = useRef<Group | null>(null)
  const shoulderRAimPivotRef = useRef<Group | null>(null)
  const footLRef = useRef<Bone | null>(null)
  const footRRef = useRef<Bone | null>(null)

  // 2. Вставляємо проміжні вузли-обгортки (Pivot) для безпечного процедурного наведення
  useLayoutEffect(() => {
    const abdomen = nodes.Root.getObjectByName('Abdomen')
    const shoulderR = nodes.Root.getObjectByName('ShoulderR')

    if (abdomen?.parent && !abdomenAimPivotRef.current) {
      const pivot = new Group()
      pivot.name = 'AbdomenAimPivot'
      abdomen.parent.add(pivot)
      pivot.add(abdomen)
      abdomenAimPivotRef.current = pivot
    }

    if (shoulderR?.parent && !shoulderRAimPivotRef.current) {
      const pivot = new Group()
      pivot.name = 'ShoulderRAimPivot'
      shoulderR.parent.add(pivot)
      pivot.add(shoulderR)
      shoulderRAimPivotRef.current = pivot
    }

    footLRef.current = (nodes.Root.getObjectByName('FootL') as Bone) ?? null
    footRRef.current = (nodes.Root.getObjectByName('FootR') as Bone) ?? null
  }, [nodes.Root])

  // 3. Базовий шар анімацій (ноги та пересування) без примусового .reset() під час fadeOut
  useEffect(() => {
    const action = actions[currentAction]
    if (!action) {
      return
    }

    action.enabled = true
    action.setEffectiveTimeScale(1)
    action.setEffectiveWeight(1)
    if (action.getEffectiveWeight() < 0.01) {
      action.reset()
    }
    action.fadeIn(0.22).play()

    return () => {
      action.fadeOut(0.22)
    }
  }, [currentAction, actions])

  useFrame((state, rawDelta) => {
    const delta = Math.min(Math.max(rawDelta, 0.001), 0.1)

    const isAttackingNow = isRemote
      ? Boolean(characteristics.remoteActions?.isShooting)
      : localControls.leftClick

    const weaponAction = actions['Weapon']

    // 4. Верхній шар атаки морквиною поверх бігу/стрибків
    if (isAttackingNow !== wasAttackingRef.current) {
      wasAttackingRef.current = isAttackingNow
      if (weaponAction) {
        if (isAttackingNow) {
          weaponAction.reset()
          weaponAction.enabled = true
          weaponAction.setEffectiveTimeScale(1)
          weaponAction.setEffectiveWeight(WEAPON_ACTION_WEIGHT)
          weaponAction.setLoop(LoopOnce, 1)
          weaponAction.clampWhenFinished = true
          weaponAction.fadeIn(0.15).play()
        } else {
          weaponAction.fadeOut(0.22)
        }
      }
    }

    // 5. Базовий шар ніг (leftClick: false, щоб ноги бігли безперервно)
    const activeControls = isRemote
      ? {
          ...localControls,
          forward: characteristics.speed > 0.2,
          shift: characteristics.speed > 0.2 && characteristics.speed <= 3,
          sitDown: false,
          interact: Boolean(characteristics.remoteActions?.isInteracting),
          leftClick: false
        }
      : {
          ...localControls,
          sitDown: false,
          leftClick: false
        }

    const nextAction = getNextActionBunny(activeControls, characteristics)

    if (nextAction !== currentAction) {
      setCurrentAction(nextAction)
    }

    // 6. Плавне наведення корпусу/плеча за кутом камери (pitch)
    const targetBlend = isAttackingNow ? 1 : 0
    smoothAttackBlend.current = MathUtils.lerp(
      smoothAttackBlend.current,
      targetBlend,
      1 - Math.exp(-14 * delta)
    )

    const blend = smoothAttackBlend.current

    let targetPitch = 0
    if (isAttackingNow) {
      if (isRemote) {
        targetPitch = characteristics.remoteActions?.aimPitch ?? 0
      } else {
        _aimEuler.setFromQuaternion(state.camera.quaternion, 'YXZ')
        targetPitch = MathUtils.clamp(
          _aimEuler.x + (characteristics.isThirdPersonView ? 0.15 : 0),
          // • якщо потрібно нахилятися сильніше, збільште значення до -1.1, 1.1 (~63°)
          -0.6, // <-- максимальний кут нахилу вниз (у радіанах, ~ -34°)
          0.6 // <-- максимальний кут нахилу вгору (у радіанах, ~ +34°)
        )
      }
    }

    currentAimPitch.current = MathUtils.lerp(
      currentAimPitch.current,
      targetPitch,
      1 - Math.exp(-15 * delta)
    )

    const pitch = currentAimPitch.current * blend

    if (abdomenAimPivotRef.current) {
      abdomenAimPivotRef.current.rotation.x = -pitch * 0.6 // 60% нахилу бере на себе живіт/тулуб
    }

    if (shoulderRAimPivotRef.current) {
      shoulderRAimPivotRef.current.rotation.x = -pitch * 0.4 // 40% бере на себе плече з морквиною
    }

    // зчитуємо у кісток FootL та FootR реальні світові координати під час бігу чи ходьби та фіксуємо дотик до снігу.
    const footL = footLRef.current
    const footR = footRRef.current

    if (footL && footR && group.current) {
      // Оновлюємо світові матриці скелета перед зчитуванням (важливо для точного кадру!)
      // Оновлюємо матриці лише вздовж ланцюжка предків для обох лап (без обходу всього скелета)
      footL.updateWorldMatrix(true, false)
      footR.updateWorldMatrix(true, false)

      footL.getWorldPosition(_footPosL)
      footR.getWorldPosition(_footPosR)

      group.current.getWorldQuaternion(_worldQuat)
      _worldEuler.setFromQuaternion(_worldQuat, 'YXZ')
      const bodyRotY = _worldEuler.y

      // Зміщуємо точку відбитка від щиколотки вперед на центр стопи (~8 см)
      _footOffset.set(0, 0, 0.08).applyQuaternion(_worldQuat)
      _footPosL.add(_footOffset)
      _footPosR.add(_footOffset)

      const groundThreshold = 0.25

      const isLDown = _footPosL.y <= groundThreshold
      const isRDown = _footPosR.y <= groundThreshold

      // Передаємо -bodyRotY, щоб 2D-овал у площині XZ розвертався в той самий бік, що й 3D-модель
      if (isLDown && !wasFootLDown.current) {
        snowTracksManager.addTrack(_footPosL.x, _footPosL.z, -bodyRotY, 0.2)
      }
      if (isRDown && !wasFootRDown.current) {
        snowTracksManager.addTrack(_footPosR.x, _footPosR.z, -bodyRotY, 0.2)
      }

      wasFootLDown.current = isLDown
      wasFootRDown.current = isRDown
    }
  })

  useLayoutEffect(() => {
    if (!isRemote && characteristics.modelGroupRef) {
      characteristics.modelGroupRef.current = group.current
      return () => {
        if (characteristics.modelGroupRef) {
          characteristics.modelGroupRef.current = null
        }
      }
    }
  }, [isRemote, characteristics.modelGroupRef])

  return (
    <group ref={group} dispose={null} scale={0.5}>
      <group name="Scene">
        <primitive object={nodes.Root} />
        <skinnedMesh
          name="Bunny"
          geometry={nodes.Bunny.geometry}
          material={materials.Atlas}
          skeleton={nodes.Bunny.skeleton}
          castShadow
          receiveShadow
        />
        <skinnedMesh
          name="Carrot"
          geometry={nodes.Carrot.geometry}
          material={materials.Atlas}
          skeleton={nodes.Carrot.skeleton}
          castShadow
          receiveShadow
        />
      </group>
    </group>
  )
}
