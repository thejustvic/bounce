import {useFrame} from '@react-three/fiber'
import {RefObject} from 'react'
import {Euler, Group, Quaternion, Vector3} from 'three'
import {ModelCharacteristics} from '../ui/use-character-logic'
import {MovementState, usePlayerControls} from '../utils/helpers'

export type ActionNameBunny =
  | 'Death'
  | 'Duck'
  | 'HitReact'
  | 'Idle'
  | 'Jump'
  | 'Jump_Idle'
  | 'Jump_Land'
  | 'No'
  | 'Punch'
  | 'Run'
  | 'Walk'
  | 'Wave'
  | 'Weapon'
  | 'Yes'

export type ActionNameHuman =
  | 'A_TPose'
  | 'Crouch_Fwd_Loop'
  | 'Crouch_Idle_Loop'
  | 'Dance_Loop'
  | 'Death01'
  | 'Driving_Loop'
  | 'Fixing_Kneeling'
  | 'Hit_Chest'
  | 'Hit_Head'
  | 'Idle_Loop'
  | 'Idle_Talking_Loop'
  | 'Idle_Torch_Loop'
  | 'Interact'
  | 'Jog_Fwd_Loop'
  | 'Jump_Land'
  | 'Jump_Loop'
  | 'Jump_Start'
  | 'PickUp_Table'
  | 'Pistol_Aim_Down'
  | 'Pistol_Aim_Neutral'
  | 'Pistol_Aim_Up'
  | 'Pistol_Idle_Loop'
  | 'Pistol_Reload'
  | 'Pistol_Shoot'
  | 'Punch_Cross'
  | 'Punch_Jab'
  | 'Push_Loop'
  | 'Roll'
  | 'Roll_RM'
  | 'Sitting_Enter'
  | 'Sitting_Exit'
  | 'Sitting_Idle_Loop'
  | 'Sitting_Talking_Loop'
  | 'Spell_Simple_Enter'
  | 'Spell_Simple_Exit'
  | 'Spell_Simple_Idle_Loop'
  | 'Spell_Simple_Shoot'
  | 'Sprint_Loop'
  | 'Swim_Fwd_Loop'
  | 'Swim_Idle_Loop'
  | 'Sword_Attack'
  | 'Sword_Attack_RM'
  | 'Sword_Idle'
  | 'Walk_Formal_Loop'
  | 'Walk_Loop'

export type ActionNameDolphin = 'Swim'

export const getNextActionBunny = (
  controls: MovementState,
  characteristics: ModelCharacteristics
): ActionNameBunny => {
  const {moveData, is3DSceneLocked, isJumping, isPreparingJump, isFlying} =
    characteristics
  const {forward, backward, left, right, shift, leftClick, interact} = controls

  const joyMagnitude = Math.hypot(moveData.current.x, moveData.current.y)
  const isMoving = forward || backward || left || right || joyMagnitude > 0.05
  const isWalking = shift || (joyMagnitude > 0.05 && joyMagnitude < 0.7)

  if (is3DSceneLocked && isFlying) {
    return 'Jump_Idle'
  }

  if (is3DSceneLocked) {
    return 'Idle'
  }

  if (leftClick) {
    return 'Weapon'
  }

  if (interact) {
    return 'Punch'
  }

  if (isPreparingJump || isJumping || isFlying) {
    return 'Jump_Idle'
  }

  if (isMoving && isWalking) {
    return 'Walk'
  }

  if (isMoving) {
    return 'Run'
  }

  return 'Idle'
}

export const getNextActionHuman = (
  controls: MovementState,
  characteristics: ModelCharacteristics
): ActionNameHuman => {
  const {moveData, is3DSceneLocked, isFlying, isPreparingJump, isFalling} =
    characteristics
  const {forward, backward, left, right, shift, sitDown, leftClick, interact} =
    controls

  const joyMagnitude = Math.hypot(moveData.current.x, moveData.current.y)
  const isMoving = forward || backward || left || right || joyMagnitude > 0.05
  const isWalking = shift || (joyMagnitude > 0.05 && joyMagnitude < 0.7)

  if (is3DSceneLocked && isFlying) {
    return 'Jump_Loop'
  }

  if (is3DSceneLocked) {
    return 'Idle_Talking_Loop'
  }

  if (leftClick) {
    return 'Spell_Simple_Shoot'
  }

  if (interact) {
    return 'Interact'
  }

  if (isFlying) {
    return 'Jump_Loop'
  }

  if (isPreparingJump) {
    return 'Jump_Start'
  }

  if (isFalling) {
    return 'Jump_Land'
  }

  if (isMoving && sitDown) {
    return 'Crouch_Fwd_Loop'
  }

  if (sitDown) {
    return 'Crouch_Idle_Loop'
  }

  if (isMoving && isWalking) {
    return 'Walk_Loop'
  }

  if (isMoving) {
    return 'Jog_Fwd_Loop'
  }

  return 'Idle_Loop'
}

const _tempEuler = new Euler() // caching for performance
const targetQuaternion = new Quaternion()
const rotationAxis = new Vector3(0, 1, 0)

export const useMoveForwardCamera = (
  group: RefObject<Group | null>,
  characteristics: ModelCharacteristics,
  isRemote = false
): void => {
  const {is3DSceneLocked, isThirdPersonView, moveData} = characteristics
  const controls = usePlayerControls({is3DSceneLocked})

  useFrame((state, rawDelta) => {
    if (is3DSceneLocked || !group.current || isRemote) {
      return
    }

    const delta = Math.min(Math.max(rawDelta, 0.001), 0.1)

    const {forward, backward, left, right, leftClick} = controls
    const inputX =
      moveData.current.x !== 0
        ? moveData.current.x
        : Number(left) - Number(right)
    const inputZ =
      moveData.current.y !== 0
        ? -moveData.current.y
        : Number(backward) - Number(forward)

    const isMoving = Math.abs(inputX) > 0.05 || Math.abs(inputZ) > 0.05

    _tempEuler.setFromQuaternion(state.camera.quaternion, 'YXZ')
    const cameraAngle = _tempEuler.y

    if (!isThirdPersonView) {
      targetQuaternion.setFromAxisAngle(rotationAxis, cameraAngle + Math.PI)
      /**
       * При значенні 35 за один кадр на 60 FPS (delta ≈ 0.0167 с) модель долає 1 - e^(-35 * 0.0167) ≈ 44% кута за один кадр,
       * а за 3–4 кадри (~50–65 мс) вирівнюється майже на 95%.
       */
      const fpTurnSmoothness = 1 - Math.exp(-35 * delta)
      group.current.quaternion.slerp(targetQuaternion, fpTurnSmoothness)
    } else if (isMoving || leftClick) {
      // Якщо стріляємо стоячи на місці — offset = 0 (дивимось прямо туди, куди й камера)
      const offset = isMoving ? Math.atan2(inputX, -inputZ) : 0
      const finalAngle = cameraAngle + offset + Math.PI
      targetQuaternion.setFromAxisAngle(rotationAxis, finalAngle)

      const turnSmoothness = 1 - Math.exp(-(leftClick ? 20 : 12) * delta)
      group.current.quaternion.slerp(targetQuaternion, turnSmoothness)
    }
  })
}
