/*
Command: npx gltfjsx@6.5.3 public/one.glb --transform --types --resolution 1024
Files: public/one.glb [8.11MB] > one.glb [2.43MB] (70%)
*/
import {useAnimations, useGLTF} from '@react-three/drei'
import {useFrame, useGraph} from '@react-three/fiber'
import {ModelCharacteristics} from '@scene/entities/use-character-logic'
import {snowTracksManager} from '@scene/environments/winter/snow-tracks-store'
import {
  ActionNameHuman,
  getNextActionHuman
} from '@scene/utils/actions-of-models'
import {usePlayerControls} from '@scene/utils/helpers'
import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {
  AnimationClip,
  Bone,
  Euler,
  Group,
  MathUtils,
  MeshStandardMaterial,
  Quaternion,
  SkinnedMesh,
  Vector3
} from 'three'
import {GLTF, SkeletonUtils} from 'three-stdlib'

const _aimEuler = new Euler()
const _footPosL = new Vector3()
const _footPosR = new Vector3()
const _worldQuat = new Quaternion()
const _worldEuler = new Euler()

const LOWER_AND_ROOT_BONES = new Set([
  'root',
  'pelvis',
  'thigh_l',
  'calf_l',
  'foot_l',
  'ball_l',
  'ball_leaf_l',
  'thigh_r',
  'calf_r',
  'foot_r',
  'ball_r',
  'ball_leaf_r'
])

const SHOOT_ACTION_WEIGHT = 6

interface GLTFAction extends AnimationClip {
  name: ActionNameHuman
}

type GLTFResult = GLTF & {
  nodes: {
    Mannequin_1: SkinnedMesh
    Mannequin_2: SkinnedMesh
    root: Bone
  }
  materials: {
    M_Main: MeshStandardMaterial
    M_Joints: MeshStandardMaterial
  }
  animations: GLTFAction[]
}

interface HumanModelProps {
  characteristics: ModelCharacteristics
  isRemote?: boolean
}
export const HumanModel = ({
  characteristics,
  isRemote = false
}: HumanModelProps) => {
  const group = useRef<Group>(null)

  // Рефи для відстеження торкання та кісток
  const wasFootLDown = useRef(false)
  const wasFootRDown = useRef(false)
  const footLRef = useRef<Bone | null>(null)
  const footRRef = useRef<Bone | null>(null)

  const {scene, animations} = useGLTF('/models/one.glb')
  const clone = useMemo(() => SkeletonUtils.clone(scene), [scene])
  const {nodes, materials} = useGraph(clone) as unknown as GLTFResult

  const processedAnimations = useMemo(() => {
    return animations.map(clip => {
      if (clip.name !== 'Spell_Simple_Shoot') {
        return clip
      }
      const upperClip = clip.clone()
      upperClip.tracks = upperClip.tracks.filter(track => {
        const boneName = track.name.split('.')[0]
        return !LOWER_AND_ROOT_BONES.has(boneName)
      })
      return upperClip
    })
  }, [animations])

  const {actions} = useAnimations(processedAnimations, group)

  const localControls = usePlayerControls({
    is3DSceneLocked: isRemote ? true : characteristics.is3DSceneLocked,
    withClickTimer: !isRemote
  })

  const [currentAction, setCurrentAction] =
    useState<ActionNameHuman>('Idle_Talking_Loop')

  const currentAimPitch = useRef(0)
  const wasShootingRef = useRef(false)

  const smoothShootBlend = useRef(0)

  const spineAimPivotRef = useRef<Group | null>(null)
  const clavicleAimPivotRef = useRef<Group | null>(null)

  useLayoutEffect(() => {
    const spine01 = nodes.root.getObjectByName('spine_01')
    const clavicleL = nodes.root.getObjectByName('clavicle_l')

    if (spine01?.parent && !spineAimPivotRef.current) {
      const pivot = new Group()
      pivot.name = 'SpineAimPivot'
      spine01.parent.add(pivot)
      pivot.add(spine01)
      spineAimPivotRef.current = pivot
    }

    if (clavicleL?.parent && !clavicleAimPivotRef.current) {
      const pivot = new Group()
      pivot.name = 'ClavicleAimPivot'
      clavicleL.parent.add(pivot)
      pivot.add(clavicleL)
      clavicleAimPivotRef.current = pivot
    }

    // Зберігаємо кістки стоп (ball_l / ball_r вже розташовані на підошві по центру стопи)
    footLRef.current = (nodes.root.getObjectByName('ball_l') as Bone) ?? null
    footRRef.current = (nodes.root.getObjectByName('ball_r') as Bone) ?? null
  }, [nodes.root])

  // Base locomotion layer (legs & full-body states)
  useEffect(() => {
    const action = actions[currentAction]
    if (!action) {
      return
    }

    action.enabled = true
    action.setEffectiveTimeScale(1)
    action.setEffectiveWeight(1)
    // Не робимо .reset(), якщо кліп уже плавно затухає — просто піднімаємо його вагу!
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

    const isShootingNow = isRemote
      ? Boolean(characteristics.remoteActions?.isShooting)
      : localControls.leftClick

    const shootAction = actions['Spell_Simple_Shoot']

    // 1. Керування верхнім шаром анімації пострілу
    if (isShootingNow !== wasShootingRef.current) {
      wasShootingRef.current = isShootingNow
      if (shootAction) {
        if (isShootingNow) {
          shootAction.reset()
          shootAction.enabled = true
          shootAction.setEffectiveTimeScale(1)
          shootAction.setEffectiveWeight(SHOOT_ACTION_WEIGHT)
          shootAction.fadeIn(0.25).play()
        } else {
          shootAction.fadeOut(0.25)
        }
      }
    }

    // 2. Базовий шар анімації ніг і пересування
    const activeControls = isRemote
      ? {
          ...localControls,
          forward: characteristics.speed > 0.2,
          shift: characteristics.speed > 0.2 && characteristics.speed <= 3,
          sitDown: Boolean(characteristics.remoteActions?.isSitting),
          interact: Boolean(characteristics.remoteActions?.isInteracting),
          leftClick: false
        }
      : {
          ...localControls,
          leftClick: false
        }

    const nextAction = getNextActionHuman(activeControls, characteristics)

    if (nextAction !== currentAction) {
      setCurrentAction(nextAction)
    }

    const targetBlend = isShootingNow ? 1 : 0
    smoothShootBlend.current = MathUtils.lerp(
      smoothShootBlend.current,
      targetBlend,
      1 - Math.exp(-14 * delta)
    )

    const blend = smoothShootBlend.current

    let targetPitch = 0
    if (isShootingNow) {
      if (isRemote) {
        targetPitch = characteristics.remoteActions?.aimPitch ?? 0
      } else {
        _aimEuler.setFromQuaternion(state.camera.quaternion, 'YXZ')
        targetPitch = MathUtils.clamp(
          _aimEuler.x + (characteristics.isThirdPersonView ? 0.15 : 0),
          -1.1,
          1.1
        )
      }
    }

    currentAimPitch.current = MathUtils.lerp(
      currentAimPitch.current,
      targetPitch,
      1 - Math.exp(-15 * delta)
    )

    const yaw = 0.5 * blend
    const pitch = currentAimPitch.current * blend

    // Абсолютне присвоєння — нуль накопичення, нуль фрізів, нуль прокручування
    if (spineAimPivotRef.current) {
      spineAimPivotRef.current.rotation.y = -yaw // горизонтальний розворот тулуба (зараз ~0.5 рад ≈ 28.6°)
      spineAimPivotRef.current.rotation.z = pitch * 0.7 // 70% вертикального нахилу на хребет
    }

    if (clavicleAimPivotRef.current) {
      clavicleAimPivotRef.current.rotation.z = pitch * 0.3 // 30% на ліву ключицю
    }

    const footL = footLRef.current
    const footR = footRRef.current

    if (footL && footR && group.current) {
      // Оновлюємо світові матриці лише вздовж ланцюжка предків для обох стоп
      footL.updateWorldMatrix(true, false)
      footR.updateWorldMatrix(true, false)

      footL.getWorldPosition(_footPosL)
      footR.getWorldPosition(_footPosR)

      group.current.getWorldQuaternion(_worldQuat)
      _worldEuler.setFromQuaternion(_worldQuat, 'YXZ')
      const bodyRotY = _worldEuler.y

      // Якщо використовуєте ball_l/ball_r, додатковий _footOffset зазвичай не потрібен
      // (або можна дати мінімальне зміщення назад до п'яти: _footOffset.set(0, 0, -0.04).applyQuaternion(_worldQuat))

      const groundThreshold = 0.35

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
    /**
        Як це працює при перемиканні персонажів (human ↔ bunny ↔ car)

        • Коли гравець обирає HumanModel або BunnyModel (!isRemote), useLayoutEffect записує посилання на кореневу <group ref={group}> моделі у characteristics.modelGroupRef.current.
        • Коли гравець сідає в машину (car або sleigh), HumanModel розмонтовується, cleanup-функція очищає modelGroupRef.current = null, а useCharacterLogic пропускає updateModelForwardCamera завдяки перевірці if (!isVehicle && modelGroupRef.current).
     */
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
    <group ref={group} dispose={null} scale={1.3} castShadow receiveShadow>
      <group name="Scene" castShadow receiveShadow>
        <group name="Armature" castShadow receiveShadow>
          <primitive object={nodes.root} castShadow receiveShadow />
        </group>
        <group name="Mannequin" castShadow receiveShadow>
          <skinnedMesh
            name="Mannequin_1"
            geometry={nodes.Mannequin_1.geometry}
            material={materials.M_Main}
            skeleton={nodes.Mannequin_1.skeleton}
            castShadow
            receiveShadow
          />
          <skinnedMesh
            name="Mannequin_2"
            geometry={nodes.Mannequin_2.geometry}
            material={materials.M_Joints}
            skeleton={nodes.Mannequin_2.skeleton}
            castShadow
            receiveShadow
          />
        </group>
      </group>
    </group>
  )
}

/**
 * ============================================================================
 * ANIMATION LAYERING & PROCEDURAL AIMING MANIFEST (Three.js / R3F)
 * ============================================================================
 *
 * Core principle: Strictly separate AnimationMixer bone tracks from procedural
 * overrides so keyframe blending never fights with manual transforms.
 *
 * 1. Never mutate transforms directly on bones controlled by AnimationMixer:
 *    - Modifying `bone.rotation` or `bone.quaternion` via `+=` / `.multiply()`
 *      causes cumulative spin or gimbal glitches during `fadeIn`/`fadeOut`
 *      transitions when the mixer skips overwriting a track for a frame.
 *    - Solution: Wrap target bones (`spine_01`, `clavicle_l`) in intermediate
 *      `THREE.Group` pivots (`SpineAimPivot`, `ClavicleAimPivot`) and assign
 *      absolute angles (`pivot.rotation.y = ...`).
 *
 * 2. Filter animation tracks BEFORE initializing `useAnimations`:
 *    - To combine lower-body locomotion with upper-body actions, clone the
 *      overlay clip and strip lower-body/root tracks (`root`, `pelvis`, legs)
 *      inside `useMemo` before passing clips to `useAnimations`.
 *    - Mutating `clip.tracks` afterward breaks internal `_propertyBindings`.
 *
 * 3. Control overlay priority via weight ratios (`setEffectiveWeight`):
 *    - `AnimationMixer` blends active clips proportionally. With base locomotion
 *      at weight `1` and overlay action at weight `6`, the upper body follows
 *      the action (~86%) while legs (absent from the overlay clip) run at 100%.
 *    - Avoid calling `.reset()` on a base action that has not finished fading
 *      out (`getEffectiveWeight() >= 0.01`) to prevent frame-0 snapping.
 *
 * 4. Decouple procedural smoothing (`lerp`) from mixer fade timings:
 *    - Drive procedural pivot angles with an independent exponential `lerp`
 *      factor (`smoothShootBlend`) rather than `action.getEffectiveWeight()`
 *      to guarantee jitter-free entry and exit on the first frame of input.
 * ============================================================================
 */
