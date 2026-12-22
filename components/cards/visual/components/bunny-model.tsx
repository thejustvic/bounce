/*
Command for boilerplate: npx gltfjsx@6.5.3 public/bunny.gltf --transform --types --resolution 1024
Files: bunny.gltf [1.45MB] > bunny.glb [397.81KB] (73%)
*/

import {useAnimations, useGLTF} from '@react-three/drei'
import {useFrame, useGraph} from '@react-three/fiber'
import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {
  AnimationClip,
  Bone,
  Group,
  LoopOnce,
  LoopRepeat,
  MeshStandardMaterial,
  SkinnedMesh
} from 'three'
import {GLTF, SkeletonUtils} from 'three-stdlib'
import {ModelCharacteristics} from '../ui/use-character-logic'
import {usePlayerControls} from '../utils/helpers'
import {ActionNameBunny, getNextActionBunny} from './model-helpers'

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
  const {scene, animations} = useGLTF('/models/bunny.glb')
  const clone = useMemo(() => SkeletonUtils.clone(scene), [scene])
  const {nodes, materials} = useGraph(clone) as unknown as GLTFResult
  const {actions} = useAnimations(animations, group)

  // listen to the keyboard ONLY if it is the local player
  const localControls = usePlayerControls({
    is3DSceneLocked: isRemote ? true : characteristics.is3DSceneLocked,
    withClickTimer: !isRemote
  })

  const [currentAction, setCurrentAction] = useState<ActionNameBunny>('Idle')

  useEffect(() => {
    const action = actions[currentAction]
    if (action) {
      const isWeapon = currentAction === 'Weapon'
      const fadeDuration = isWeapon ? 0.15 : 0.25

      if (isWeapon) {
        action.setLoop(LoopOnce, 1)
        action.clampWhenFinished = true
      } else {
        action.setLoop(LoopRepeat, Infinity)
      }

      action.reset().fadeIn(fadeDuration).play()
      return () => {
        action.fadeOut(fadeDuration)
      }
    }
  }, [currentAction, actions])

  useFrame(() => {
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

    const nextAction = getNextActionBunny(activeControls, characteristics)

    if (nextAction !== currentAction) {
      setCurrentAction(nextAction)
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
