/*
Command: npx gltfjsx@6.5.3 public/one.glb --transform --types --resolution 1024
Files: public/one.glb [8.11MB] > one.glb [2.43MB] (70%)
*/
import {useAnimations, useGLTF} from '@react-three/drei'
import {useFrame, useGraph} from '@react-three/fiber'
import {useEffect, useMemo, useRef, useState} from 'react'
import {
  AnimationClip,
  Bone,
  Euler,
  Group,
  MathUtils,
  MeshStandardMaterial,
  SkinnedMesh
} from 'three'

import {GLTF, SkeletonUtils} from 'three-stdlib'
import {ModelCharacteristics} from '../ui/use-character-logic'
import {usePlayerControls} from '../utils/helpers'
import {
  ActionNameHuman,
  getNextActionHuman,
  useMoveForwardCamera
} from './model-helpers'

const _aimEuler = new Euler()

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
  const {scene, animations} = useGLTF('/models/one.glb')
  const clone = useMemo(() => SkeletonUtils.clone(scene), [scene])
  const {nodes, materials} = useGraph(clone) as unknown as GLTFResult
  const {actions} = useAnimations(animations, group)

  // listen to the keyboard ONLY if it is the local player
  const localControls = usePlayerControls({
    is3DSceneLocked: isRemote ? true : characteristics.is3DSceneLocked,
    withClickTimer: !isRemote
  })

  const [currentAction, setCurrentAction] =
    useState<ActionNameHuman>('Idle_Talking_Loop')

  const aimBones = useMemo(() => {
    return {
      spine02: nodes.root.getObjectByName('spine_02') as Bone | undefined,
      spine03: nodes.root.getObjectByName('spine_03') as Bone | undefined,
      clavicleL: nodes.root.getObjectByName('clavicle_l') as Bone | undefined,
      upperarmL: nodes.root.getObjectByName('upperarm_l') as Bone | undefined
    }
  }, [nodes.root])

  // Реф для плавного входу/виходу нахилу, щоб рука не смикалася при кліку
  const currentAimPitch = useRef(0)

  useEffect(() => {
    const action = actions[currentAction]
    if (action) {
      action.reset().fadeIn(0.5).play()
      return () => {
        action.fadeOut(0.5)
      }
    }
  }, [currentAction, actions])

  useFrame((state, rawDelta) => {
    const delta = Math.min(Math.max(rawDelta, 0.001), 0.1)
    // for a remote player, simulate a W key press if they are moving
    const activeControls = isRemote
      ? {
          ...localControls,
          forward: characteristics.speed > 0.2,
          shift: characteristics.speed > 0.2 && characteristics.speed <= 3,
          sitDown: Boolean(characteristics.remoteActions?.isSitting),
          interact: Boolean(characteristics.remoteActions?.isInteracting),
          leftClick: Boolean(characteristics.remoteActions?.isShooting)
        }
      : localControls

    const nextAction = getNextActionHuman(activeControls, characteristics)

    if (nextAction !== currentAction) {
      setCurrentAction(nextAction)
    }

    const isShootingSpell =
      currentAction === 'Spell_Simple_Shoot' ||
      nextAction === 'Spell_Simple_Shoot'

    let targetPitch = 0
    if (isShootingSpell) {
      if (isRemote) {
        targetPitch = characteristics.remoteActions?.aimPitch ?? 0
      } else {
        // Отримуємо вертикальний кут погляду камери
        _aimEuler.setFromQuaternion(state.camera.quaternion, 'YXZ')
        // У 3-й особі камера трохи нахилена вниз за замовчуванням (-0.25), можна компенсувати це зміщенням +0.15
        targetPitch = MathUtils.clamp(
          _aimEuler.x + (characteristics.isThirdPersonView ? 0.15 : 0),
          -1.1,
          1.1
        )
      }
    }

    // Плавно підводимо кут наведення
    currentAimPitch.current = MathUtils.lerp(
      currentAimPitch.current,
      targetPitch,
      1 - Math.exp(-15 * delta)
    )

    if (Math.abs(currentAimPitch.current) > 0.001) {
      const pitch = currentAimPitch.current

      // Розподіляємо нахил між хребтом і лівим плечем для природної пози Iron Man
      // Примітка: у скелеті UE Mannequin вісь Z зазвичай відповідає за нахил вперед/назад.
      // Якщо нахил працює в протилежний бік — змініть знак "+" на "-", або спробуйте .y замість .z
      if (aimBones.spine02) {
        aimBones.spine02.rotation.z += pitch * 0.35
      }
      if (aimBones.spine03) {
        aimBones.spine03.rotation.z += pitch * 0.35
      }
      if (aimBones.clavicleL) {
        aimBones.clavicleL.rotation.z += pitch * 0.3
      }
    }
  })

  // rotate the model behind the camera ONLY for the local player
  useMoveForwardCamera(group, characteristics, isRemote)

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
