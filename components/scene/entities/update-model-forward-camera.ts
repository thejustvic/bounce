import {ModelCharacteristics} from '@scene/entities/use-character-logic'
import {isMobile} from 'react-device-detect'
import {Camera, Euler, Group, Quaternion, Vector3} from 'three'
import {MovementState} from '../utils/helpers'

const _cameraEuler = new Euler()
const rotationAxis = new Vector3(0, 1, 0)
const targetQuaternion = new Quaternion()

export const updateModelForwardCamera = ({
  group,
  camera,
  delta,
  characteristics,
  controls,
  isRemote = false
}: {
  group: Group | null
  camera: Camera
  delta: number
  characteristics: ModelCharacteristics
  controls: MovementState
  isRemote?: boolean
}): void => {
  const {is3DSceneLocked, isThirdPersonView, moveData} = characteristics
  if (is3DSceneLocked || !group || isRemote) {
    return
  }

  const {forward, backward, left, right, leftClick} = controls
  const inputX = isMobile ? moveData.current.x : Number(right) - Number(left)
  const inputZ = isMobile
    ? -moveData.current.y
    : Number(backward) - Number(forward)
  const isMoving = Math.abs(inputX) > 0.01 || Math.abs(inputZ) > 0.01

  // Стабільний горизонтальний кут камери без виродження при погляді вниз
  _cameraEuler.setFromQuaternion(camera.quaternion, 'YXZ')
  const cameraAngle = _cameraEuler.y + Math.PI

  if (!isThirdPersonView) {
    targetQuaternion.setFromAxisAngle(rotationAxis, cameraAngle)
    const fpTurnSmoothness = 1 - Math.exp(-35 * delta)
    group.quaternion.slerp(targetQuaternion, fpTurnSmoothness)
  } else if (isMoving || leftClick) {
    const offset = isMoving ? Math.atan2(-inputX, -inputZ) : 0
    const finalAngle = cameraAngle + offset
    targetQuaternion.setFromAxisAngle(rotationAxis, finalAngle)

    const turnSmoothness = 1 - Math.exp(-(leftClick ? 20 : 12) * delta)
    group.quaternion.slerp(targetQuaternion, turnSmoothness)
  }
}
