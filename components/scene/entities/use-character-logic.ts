// oxlint-disable max-lines-per-function max-depth
import {PlayerSizeType} from '@/components/cards/types'
import {useFrame, useThree} from '@react-three/fiber'
import type {RapierRigidBody} from '@react-three/rapier'
import {useRapier} from '@react-three/rapier'
import {RefObject, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {isMobile} from 'react-device-detect'
import {Euler, Group, PerspectiveCamera, Quaternion, Vector3} from 'three'
import {usePlayerControls} from '../utils/helpers'
import {updateModelForwardCamera} from './update-model-forward-camera'
import {useCarEngineSound} from './use-car-engine-sound'

const CAMERA_AUTO_CENTER_DELAY = 1.0 // time in seconds until alignment begins
const CAMERA_AUTO_CENTER_SPEED = 2.0 // alignment turn speed (1.0 = very smooth, 4.0 = fast)
const CAMERA_DEFAULT_PITCH_CAR = -0.25 // high view from above (~14°)

const JUMP_PREP_DURATION = 0.2 // 200ms time for jump-start animation
const DOUBLE_CLICK_WINDOW = 0.25 // 250ms time between the first and second click
const THRUST_DELAY = 0.25 // 250ms delay before activating up thrust
const GROUNDED_THRESHOLD = 0.1 // vertical speed threshold for ground

// side camera view
const CAMERA_OFFSET = new Vector3(1, 0.5, 4) // x: sideways, y: up, z: back
const CAMERA_OFFSET_HUMAN = new Vector3(1, -0.5, 4) // x: sideways, y: up, z: back
const CAMERA_OFFSET_CAR = new Vector3(0, 0.6, 5) // x: sideways, y: up, z: back

const CAMERA_OFFSET_MOBILE = new Vector3(0, 0.5, 6) // x: sideways, y: up, z: back
const CAMERA_OFFSET_MOBILE_HUMAN = new Vector3(0, -0.8, 5) // x: sideways, y: up, z: back
const CAMERA_OFFSET_MOBILE_CAR = new Vector3(0, 0.5, 7) // x: sideways, y: up, z: back

// temporary variables outside the renderer to avoid Garbage Collection
const _tempVec = new Vector3()
const _tempEuler = new Euler()
const _upAxis = new Vector3(0, 1, 0)
const _tempOffset = new Vector3()
const _tempTargetCam = new Vector3()

const _tempQuat = new Quaternion()
const _tempEulerCar = new Euler()

const PITCH_MARGIN = 0.17 // ~9.7° відступу від полюсів ±90° (межа ~80.3°)
const MAX_PITCH_DOWN = -Math.PI / 2 + PITCH_MARGIN

export type HeadPointType = {x?: number; y: number; z: number}

export interface CarTelemetry {
  currentSpeed: number
  currentSteer: number
  acceleration: number
  verticalSpeed?: number
}

interface CharacterLogicProps {
  rigidBodyRef: RefObject<RapierRigidBody | null>
  modelGroupRef?: RefObject<Group | null>
  movement: {
    moveData: RefObject<{x: number; y: number}>
    lookData: RefObject<{x: number; y: number}>
  }
  characteristics: {
    is3DSceneLocked: boolean
    isSpectatorMode?: boolean // coopState.isSessionLimitReached
    smoothnessFactor: number
    isThirdPersonView: boolean
    speed: number
    headPoint: HeadPointType
    jumpForce: number
    playerSize: PlayerSizeType[number]
    isPlayerAutoCenterCamera: boolean
  }
}

export interface ModelCharacteristics {
  modelGroupRef?: RefObject<Group | null>
  isThirdPersonView: boolean
  is3DSceneLocked: boolean
  isFlying: boolean
  isJumping: boolean
  isFalling: boolean
  isPreparingJump: boolean
  justDropped: boolean
  speed: number
  carTelemetryRef: RefObject<CarTelemetry>
  rigidBodyRef: RefObject<RapierRigidBody | null>
  moveData: RefObject<{x: number; y: number}>
  remoteActions?: {
    isInteracting?: boolean
    isShooting?: boolean
    isSitting?: boolean
    aimPitch: number
  }
}

export const useCharacterLogic = (
  props: CharacterLogicProps
): ModelCharacteristics => {
  const {rigidBodyRef, movement, characteristics} = props
  const {moveData, lookData} = movement
  const {
    is3DSceneLocked,
    isSpectatorMode,
    smoothnessFactor,
    isThirdPersonView,
    speed,
    headPoint,
    jumpForce,
    playerSize,
    isPlayerAutoCenterCamera
  } = characteristics
  const isVehicle = playerSize === 'car' || playerSize === 'sleigh'
  const {updateEngineSound} = useCarEngineSound(
    playerSize === 'car' && !is3DSceneLocked && !isSpectatorMode
  )
  const controls = usePlayerControls({is3DSceneLocked})
  const {camera} = useThree()
  const {rapier, world} = useRapier()
  const rayOrigin = useMemo(() => new Vector3(), [])
  const rayDir = useMemo(() => new Vector3(), [])

  const [isPreparingJump, setIsPreparingJump] = useState(false)

  // animation states
  const [isJumping, setIsJumping] = useState(false)
  const [isFalling, setIsFalling] = useState(false)

  const spectatorPosRef = useRef<Vector3 | null>(null)
  const modelGroupRef = useRef<Group | null>(null)
  const isFlying = useRef(false)
  const wasFlying = useRef(false) // flight status in the last frame
  const smoothedMobileMove = useRef({x: 0, y: 0})
  const smoothedLookDelta = useRef(1 / 60)
  const cameraIdleTimer = useRef(0)
  const lastCamQuat = useMemo(() => new Quaternion(), [])
  const lastJumpTime = useRef(0)
  const jumpPressed = useRef(false)
  const jumpTargetTime = useRef<number | null>(null)
  const smoothedFocusPoint = useRef(new Vector3())
  const isFocusInitialized = useRef(false)
  const currentCamDist = useRef<number | null>(null)
  const lockedReverseYaw = useRef<number | null>(null)

  // Math.PI for that the movement and first-person logic immediately know that the vehicle is facing forward
  const carYaw = useRef(!isThirdPersonView ? Math.PI : 0)
  const smoothedCarYaw = useRef(!isThirdPersonView ? Math.PI : 0)

  const driverLookOffset = useRef({yaw: 0, pitch: 0})

  const currentSpeed = useRef(0)
  const currentSteer = useRef(0)
  const carTelemetryRef = useRef<CarTelemetry>({
    currentSpeed: 0,
    currentSteer: 0,
    acceleration: 0
  })
  const kickTimer = useRef(0) // effect progress from 0 to 1 (0 = inactive)
  const wasStopped = useRef(true) // was the car parked before this?

  const isCameraInitialized = useRef(false)
  const prevIsVehicle = useRef(isVehicle)

  useLayoutEffect(() => {
    if (isCameraInitialized.current) {
      return
    }
    isCameraInitialized.current = true

    // кролику треба дивитись вище, ніж решті
    const personLook = playerSize === 'bunny' ? 0.25 : 0.15

    // Initial viewing angle:
    // yaw (Y) — rotation left/right in radians (0 = looking towards -Z, Math.PI = towards +Z)
    // pitch (X) — tilt up/down (e.g., -0.25 = slightly from above, looking down)
    const firstPersonLook = personLook
    const thirdPersonLook = isMobile ? 0 : personLook
    const initialYaw = -0.1 // погляд трохи правіше
    const initialPitch = isThirdPersonView ? thirdPersonLook : firstPersonLook
    smoothedMobileMove.current = {x: 0, y: 0}

    _tempEuler.set(initialPitch, initialYaw, 0, 'YXZ')
    camera.quaternion.setFromEuler(_tempEuler)
    lastCamQuat.copy(camera.quaternion)

    if (isVehicle) {
      const startYaw = !isThirdPersonView ? initialYaw + Math.PI : initialYaw
      carYaw.current = startYaw
      smoothedCarYaw.current = startYaw
    }
  }, [camera, isThirdPersonView, isVehicle, playerSize, lastCamQuat])

  useLayoutEffect(() => {
    const body = rigidBodyRef.current
    if (!body) {
      return
    }

    // 1. Перехід: ЛЮДИНА -> АВТО (садимо в напрямку погляду)
    if (!prevIsVehicle.current && isVehicle) {
      // Визначаємо куди дивиться людина (з модельки або з камери)
      let targetYaw = 0
      if (modelGroupRef.current) {
        _tempEuler.setFromQuaternion(modelGroupRef.current.quaternion, 'YXZ')
        targetYaw = _tempEuler.y
      } else {
        _tempEuler.setFromQuaternion(camera.quaternion, 'YXZ')
        targetYaw = _tempEuler.y + Math.PI
      }

      // Повертаємо фізичне тіло авто в цей бік
      _tempQuat.setFromAxisAngle(_upAxis, targetYaw)
      body.setRotation(
        {x: _tempQuat.x, y: _tempQuat.y, z: _tempQuat.z, w: _tempQuat.w},
        true
      )
      body.setAngvel({x: 0, y: 0, z: 0}, true)

      // Скидаємо локальний поворот внутрішньої групи, оскільки тепер крутиться сам RigidBody
      if (modelGroupRef.current) {
        modelGroupRef.current.quaternion.set(0, 0, 0, 1)
      }

      // Синхронізуємо змінні керування авто та скидаємо стару швидкість/кермо
      carYaw.current = targetYaw
      smoothedCarYaw.current = targetYaw
      currentSpeed.current = 0
      currentSteer.current = 0
      driverLookOffset.current = {yaw: 0, pitch: 0}

      // У 3-й особі вирівнюємо камеру позаду авто
      if (isThirdPersonView) {
        _tempEuler.setFromQuaternion(camera.quaternion, 'YXZ')
        _tempEuler.y = targetYaw + Math.PI
        camera.quaternion.setFromEuler(_tempEuler)
        lastCamQuat.copy(camera.quaternion)
      }
    }

    // 2. Перехід: АВТО -> ЛЮДИНА (виходимо у напрямку носа авто)
    if (prevIsVehicle.current && !isVehicle) {
      // Зчитуємо фактичний світовий кут авто
      const rot = body.rotation()
      _tempQuat.set(rot.x, rot.y, rot.z, rot.w)
      _tempEulerCar.setFromQuaternion(_tempQuat, 'YXZ')
      const lastVehicleYaw = _tempEulerCar.y

      // Скидаємо обертання та швидкість RigidBody в нуль
      body.setRotation({x: 0, y: 0, z: 0, w: 1}, true)
      body.setAngvel({x: 0, y: 0, z: 0}, true)

      // Передаємо колишній кут авто візуальній модельці людини
      if (modelGroupRef.current) {
        modelGroupRef.current.quaternion.setFromAxisAngle(
          _upAxis,
          lastVehicleYaw
        )
      }

      // У 1-й особі розвертаємо камеру вперед по ходу руху
      if (!isThirdPersonView) {
        _tempEuler.setFromQuaternion(camera.quaternion, 'YXZ')
        _tempEuler.y = lastVehicleYaw + Math.PI
        camera.quaternion.setFromEuler(_tempEuler)
        lastCamQuat.copy(camera.quaternion)
      }
    }

    prevIsVehicle.current = isVehicle
  }, [isVehicle, isThirdPersonView, rigidBodyRef, camera, lastCamQuat])

  // cache vectors so they don't have to be created 60 times per second
  const v = useMemo(
    () => ({
      direction: new Vector3(),
      front: new Vector3(),
      side: new Vector3(),
      targetVel: new Vector3()
    }),
    []
  )

  const cameraOffset = useMemo(() => {
    if (playerSize === 'human') {
      if (isMobile) {
        return CAMERA_OFFSET_MOBILE_HUMAN
      } else {
        return CAMERA_OFFSET_HUMAN
      }
    }
    if (isMobile) {
      return isVehicle ? CAMERA_OFFSET_MOBILE_CAR : CAMERA_OFFSET_MOBILE
    } else {
      return isVehicle ? CAMERA_OFFSET_CAR : CAMERA_OFFSET
    }
  }, [isVehicle, playerSize])

  useFrame((state, rawDelta) => {
    const body = rigidBodyRef.current
    if (!body) {
      return
    }

    const safeRaw =
      Number.isFinite(rawDelta) && rawDelta > 0 ? rawDelta : 1 / 60
    const delta = Math.min(Math.max(safeRaw, 0.001), 0.1)
    smoothedLookDelta.current += (delta - smoothedLookDelta.current) * 0.1

    const flyingNow = isFlying.current

    const time = state.clock.getElapsedTime()

    // 'flight mode' exit detection
    if (wasFlying.current && !flyingNow) {
      const vel = body.linvel()
      body.setLinvel({x: vel.x * 0.5, y: -2, z: vel.z * 0.5}, true)
    }

    // 'flight mode' entry detection
    if (!wasFlying.current && flyingNow) {
      body.setLinvel({x: 0, y: 0, z: 0}, true)
    }

    // === SPECTATOR MODE BRANCH (when synchronization energy = 0%) ===
    if (isSpectatorMode) {
      // initialize the observer camera's starting position upon entering the mode
      // one-time full state reset upon entering observer mode
      if (!spectatorPosRef.current) {
        spectatorPosRef.current = camera.position.clone()

        // stop the character's/vehicle's physical body
        const curVel = body.linvel()
        body.setLinvel({x: 0, y: Math.min(curVel.y, 0), z: 0}, true)
        body.setAngvel({x: 0, y: 0, z: 0}, true)

        // adjusting speed, steering, acceleration, and car sound
        currentSpeed.current = 0
        currentSteer.current = 0
        carTelemetryRef.current = {
          currentSpeed: 0,
          currentSteer: 0,
          acceleration: 0,
          verticalSpeed: 0
        }
        updateEngineSound(0, false, 0)

        // reset flight and jump states, as well as accumulated movement
        isFlying.current = false
        wasFlying.current = false
        jumpTargetTime.current = null
        jumpPressed.current = false
        smoothedMobileMove.current = {x: 0, y: 0}
        setIsJumping(false)
        setIsFalling(false)
        setIsPreparingJump(false)
      }

      if (!is3DSceneLocked) {
        // 2. free look with mouse / right joystick
        _tempEuler.setFromQuaternion(camera.quaternion, 'YXZ')
        let deltaYaw = 0
        let deltaPitch = 0

        if (isMobile) {
          deltaYaw = -lookData.current.x * 2 * delta
          deltaPitch = -lookData.current.y * 2 * delta
        } else {
          const sensitivity = 0.001
          deltaYaw = -lookData.current.x * sensitivity
          deltaPitch = -lookData.current.y * sensitivity
          const lookDecay = Math.exp(-smoothnessFactor * delta)
          lookData.current.x *= lookDecay
          lookData.current.y *= lookDecay
        }

        _tempEuler.y += deltaYaw
        _tempEuler.x = Math.max(
          MAX_PITCH_DOWN,
          Math.min(Math.PI / 2 - PITCH_MARGIN, _tempEuler.x + deltaPitch)
        )
        camera.quaternion.setFromEuler(_tempEuler)
        lastCamQuat.copy(camera.quaternion)

        // 3. free camera flight (WASD + Space for up + Shift/SitDown for down)
        const inputX = isMobile
          ? moveData.current.x
          : Number(controls.right) - Number(controls.left)
        const inputZ = isMobile
          ? -moveData.current.y
          : Number(controls.backward) - Number(controls.forward)
        const inputY = isMobile
          ? 0
          : Number(controls.jump) - Number(controls.sitDown)

        v.direction.set(inputX, 0, inputZ)
        if (v.direction.lengthSq() > 0) {
          v.direction.normalize().applyQuaternion(camera.quaternion)
        }
        v.direction.y += inputY
        if (v.direction.lengthSq() > 1) {
          v.direction.normalize()
        }

        const spectatorSpeed = controls.shift ? 18 : 10 // acceleration on Shift
        spectatorPosRef.current.addScaledVector(
          v.direction,
          spectatorSpeed * delta
        )
      }

      camera.position.copy(spectatorPosRef.current)
      return // finalizing the shot: body physics and camera attachment to the model are not being performed
    }

    // when exiting Spectator Mode (after energy has been restored), clear the ref
    // so that the camera instantly returns to your character
    if (spectatorPosRef.current) {
      spectatorPosRef.current = null
      isFocusInitialized.current = false
    }

    // === STAGE 1: Reading mouse rotation (prior to physics) ===
    if (!is3DSceneLocked) {
      const cameraRotatedExternally =
        camera.quaternion.angleTo(lastCamQuat) > 0.005

      const hasMouseInput =
        cameraRotatedExternally ||
        Math.abs(lookData.current.x) > 0.0001 ||
        Math.abs(lookData.current.y) > 0.0001

      _tempEuler.setFromQuaternion(camera.quaternion, 'YXZ')

      let deltaYaw = 0
      let deltaPitch = 0

      if (isMobile) {
        deltaYaw = -lookData.current.x * 2 * delta
        deltaPitch = -lookData.current.y * 2 * delta
      } else {
        // with a "smoothnessFactor" value of 35–50, "sensitivity" should be 0.001
        // values 0.002–0.003 are standard for  e.movementX/Y pixels values (as in PointerLockControls)
        const sensitivity = 0.001
        deltaYaw = -lookData.current.x * sensitivity
        deltaPitch = -lookData.current.y * sensitivity

        // Reset accumulated pixels after reading them in the frame
        // lookData.current.x = 0
        // lookData.current.y = 0
        // or keep the smooth decay with Math.exp(-smoothnessFactor * delta)...
        const lookDecay = Math.exp(-smoothnessFactor * delta)
        lookData.current.x *= lookDecay
        lookData.current.y *= lookDecay
      }

      if (isVehicle && !isThirdPersonView) {
        driverLookOffset.current.yaw = Math.max(
          -1.75,
          Math.min(1.75, driverLookOffset.current.yaw + deltaYaw)
        )
        driverLookOffset.current.pitch = Math.max(
          -Math.PI / 3,
          Math.min(0.4, driverLookOffset.current.pitch + deltaPitch)
        )

        const isDriving = Math.abs(currentSpeed.current) > 2.0
        if (hasMouseInput || !isDriving) {
          cameraIdleTimer.current = 0
        } else {
          cameraIdleTimer.current += delta
        }

        if (cameraIdleTimer.current >= CAMERA_AUTO_CENTER_DELAY) {
          const smoothAlign = 1 - Math.exp(-CAMERA_AUTO_CENTER_SPEED * delta)
          driverLookOffset.current.yaw +=
            (0 - driverLookOffset.current.yaw) * smoothAlign
          driverLookOffset.current.pitch +=
            (0 - driverLookOffset.current.pitch) * smoothAlign
        }
      } else {
        // For the pedestrian and third-person view, we update the camera immediately (instant response to WASD inputs!)
        driverLookOffset.current.yaw = 0
        driverLookOffset.current.pitch = 0

        _tempEuler.y += deltaYaw
        _tempEuler.x += deltaPitch

        const angleView = isThirdPersonView ? 0.35 : Math.PI / 2 - PITCH_MARGIN
        _tempEuler.x = Math.max(
          MAX_PITCH_DOWN,
          Math.min(angleView, _tempEuler.x)
        )

        const forwardInput = isMobile
          ? moveData.current.y
          : Number(controls.forward) - Number(controls.backward)
        const sideInput = isMobile
          ? moveData.current.x
          : Number(controls.right) - Number(controls.left)

        const isMovingPedestrian =
          !isVehicle &&
          isThirdPersonView &&
          isPlayerAutoCenterCamera &&
          (Math.abs(forwardInput) > 0.1 || Math.abs(sideInput) > 0.1)

        const isDriving = isVehicle && Math.abs(currentSpeed.current) > 0.5
        const shouldAutoCenter = isDriving || isMovingPedestrian

        if (hasMouseInput || !shouldAutoCenter) {
          cameraIdleTimer.current = 0
          lockedReverseYaw.current = null
        } else {
          cameraIdleTimer.current += delta
        }

        if (
          shouldAutoCenter &&
          cameraIdleTimer.current >= CAMERA_AUTO_CENTER_DELAY
        ) {
          const smoothAlign = 1 - Math.exp(-CAMERA_AUTO_CENTER_SPEED * delta)

          if (isVehicle) {
            const targetCamYaw = carYaw.current + Math.PI
            const diffYaw = Math.atan2(
              Math.sin(targetCamYaw - _tempEuler.y),
              Math.cos(targetCamYaw - _tempEuler.y)
            )
            _tempEuler.y += diffYaw * smoothAlign
            _tempEuler.x +=
              (CAMERA_DEFAULT_PITCH_CAR - _tempEuler.x) * smoothAlign
          } else {
            // Якщо почали йти назад — фіксуємо кут на 180° один раз, щоб камера облетіла персонажа
            if (forwardInput < -0.2 && lockedReverseYaw.current === null) {
              lockedReverseYaw.current = _tempEuler.y + Math.PI
            } else if (forwardInput > 0.1) {
              // Щойно перейшли на рух вперед — повертаємося до звичайного стеження за швидкістю
              lockedReverseYaw.current = null
            }

            if (lockedReverseYaw.current !== null) {
              const diffYaw = Math.atan2(
                Math.sin(lockedReverseYaw.current - _tempEuler.y),
                Math.cos(lockedReverseYaw.current - _tempEuler.y)
              )
              _tempEuler.y += diffYaw * smoothAlign

              // Коли камера майже довернула на 180°, знімаємо фіксацію
              if (Math.abs(diffYaw) < 0.05) {
                lockedReverseYaw.current = null
              }
            } else {
              const vel = body.linvel()
              const horizSpeed = Math.hypot(vel.x, vel.z)

              if (horizSpeed > 0.2) {
                const moveWorldYaw = Math.atan2(vel.x, vel.z)
                const targetCamYaw = moveWorldYaw + Math.PI

                const diffYaw = Math.atan2(
                  Math.sin(targetCamYaw - _tempEuler.y),
                  Math.cos(targetCamYaw - _tempEuler.y)
                )

                const sideFactor = forwardInput > 0.2 ? 1.0 : 0.45
                _tempEuler.y += diffYaw * smoothAlign * sideFactor
              }
            }

            const defaultPedestrianPitch = isMobile ? -0.1 : 0.05
            _tempEuler.x +=
              (defaultPedestrianPitch - _tempEuler.x) * smoothAlign
          }
        }

        camera.quaternion.setFromEuler(_tempEuler)
        lastCamQuat.copy(camera.quaternion)
      }
    }

    let moveX = moveData.current.x
    let moveY = moveData.current.y

    if (isMobile) {
      const moveSmooth = 1 - Math.exp(-20 * delta)
      smoothedMobileMove.current.x +=
        (moveData.current.x - smoothedMobileMove.current.x) * moveSmooth
      smoothedMobileMove.current.y +=
        (moveData.current.y - smoothedMobileMove.current.y) * moveSmooth

      moveX = smoothedMobileMove.current.x
      moveY = smoothedMobileMove.current.y
    }

    // movement physics (if the scene is not locked)
    if (is3DSceneLocked) {
      /* don't change anything in the body */
    } else if (isVehicle) {
      const {forward, backward, left, right, jump, sitDown} = controls

      // altitude control for flying sleds
      let verticalVel = body.linvel().y

      if (playerSize === 'sleigh') {
        body.setGravityScale(0, true)

        const MIN_GROUND_CLEARANCE = 0.8 // minimum distance from the center of the sled to the ground
        const currentPos = body.translation()

        // cast a ray downwards from the sled, ignoring its own collider (the final "body" argument)
        const downRay = new rapier.Ray(
          {x: currentPos.x, y: currentPos.y, z: currentPos.z},
          {x: 0, y: -1, z: 0}
        )
        const hit = world.castRay(
          downRay,
          10,
          true,
          undefined,
          undefined,
          undefined,
          body
        )

        const verticalInput = Number(jump) - Number(sitDown)
        let targetVertical = verticalInput * (speed * 0.6)

        if (hit && hit.timeOfImpact <= MIN_GROUND_CLEARANCE) {
          // if the ground is too close, we block the descent and give a gentle upward push when hitting a hill
          if (targetVertical < 0) {
            targetVertical = 0
          }
          const penetration = MIN_GROUND_CLEARANCE - hit.timeOfImpact
          if (penetration > 0.05) {
            targetVertical = Math.max(targetVertical, penetration * 8)
          }
        }

        verticalVel +=
          (targetVertical - verticalVel) * (1 - Math.exp(-5 * delta))
      } else {
        body.setGravityScale(1, true)
      }

      const throttleInput =
        moveY !== 0 ? moveY : Number(forward) - Number(backward)

      const steerInput = moveX !== 0 ? -moveX : Number(left) - Number(right)

      const maxSpeed = speed
      const maxReverseSpeed = speed * 0.5
      const targetSpeed =
        throttleInput > 0
          ? throttleInput * maxSpeed
          : throttleInput * maxReverseSpeed

      const accelRate = throttleInput !== 0 ? 4.0 : 0.5
      const prevSpeed = currentSpeed.current
      currentSpeed.current +=
        (targetSpeed - currentSpeed.current) *
        (1 - Math.exp(-accelRate * delta))

      const instantAccel = (currentSpeed.current - prevSpeed) / delta

      const maxSteerAngle = 0.65
      currentSteer.current +=
        (steerInput * maxSteerAngle - currentSteer.current) *
        (1 - Math.exp(-10 * delta))

      const speedRatio = Math.min(
        Math.abs(currentSpeed.current) / Math.max(maxSpeed * 0.25, 0.01),
        1
      )
      const reverseSign = currentSpeed.current >= -0.05 ? 1 : -1
      const turnSpeed = 2.8

      carYaw.current +=
        currentSteer.current * turnSpeed * speedRatio * reverseSign * delta

      carTelemetryRef.current.currentSpeed = currentSpeed.current
      carTelemetryRef.current.currentSteer = currentSteer.current
      carTelemetryRef.current.acceleration = instantAccel
      carTelemetryRef.current.verticalSpeed = verticalVel

      const engineSpeedRatio =
        Math.abs(currentSpeed.current) / Math.max(maxSpeed, 0.01)
      const isThrottling = Math.abs(throttleInput) > 0.05

      // calculation of slippage force (from 0 to 1)
      let skidAmount = 0

      // situation A: wheel spin at the start (pressing the gas while speed is still low)
      if (isThrottling && engineSpeedRatio < 0.35) {
        skidAmount = Math.max(skidAmount, (1 - engineSpeedRatio / 0.35) * 0.85)
      }

      // situation B: sudden braking or a U-turn (direction of acceleration opposite to the direction of motion)
      if (
        (throttleInput > 0.1 && currentSpeed.current < -0.5) ||
        (throttleInput < -0.1 && currentSpeed.current > 0.5)
      ) {
        skidAmount = 1.0
      }

      // situation C: tire squeal/hissing during a sharp turn at high speed
      const steerRatio = Math.abs(currentSteer.current) / maxSteerAngle
      if (engineSpeedRatio > 0.45 && steerRatio > 0.6) {
        const cornerSkid =
          ((engineSpeedRatio - 0.45) / 0.55) * ((steerRatio - 0.6) / 0.4)
        skidAmount = Math.max(skidAmount, cornerSkid * 0.9)
      }

      updateEngineSound(engineSpeedRatio, isThrottling, skidAmount)

      const angularVelY =
        currentSteer.current * turnSpeed * speedRatio * reverseSign

      body.setAngvel({x: 0, y: angularVelY, z: 0}, true)

      // Оновлюємо carYaw з фактичної орієнтації тіла для камери
      const rot = body.rotation()
      _tempQuat.set(rot.x, rot.y, rot.z, rot.w)
      _tempEulerCar.setFromQuaternion(_tempQuat, 'YXZ')
      carYaw.current = _tempEulerCar.y

      const forwardX = Math.sin(carYaw.current)
      const forwardZ = Math.cos(carYaw.current)

      const yawDiff = Math.atan2(
        Math.sin(carYaw.current - smoothedCarYaw.current),
        Math.cos(carYaw.current - smoothedCarYaw.current)
      )
      smoothedCarYaw.current += yawDiff * (1 - Math.exp(-30 * delta))

      body.setLinvel(
        {
          x: forwardX * currentSpeed.current,
          y: verticalVel, // for a car, it’s gravity; for a sled, it’s flight control.
          z: forwardZ * currentSpeed.current
        },
        true
      )
    } else {
      // the logic of an ordinary character
      const inputX = isMobile
        ? moveX
        : Number(controls.right) - Number(controls.left)
      const inputZ = isMobile
        ? -moveY
        : Number(controls.backward) - Number(controls.forward)

      v.front.set(0, 0, inputZ)
      v.side.set(inputX, 0, 0)

      // get the direction relative to the camera with save normalization
      v.direction.set(inputX, 0, inputZ)
      if (v.direction.lengthSq() > 0) {
        v.direction.normalize().applyQuaternion(camera.quaternion)
      }

      // reset Y so that looking up/down does not affect horizontal speed
      if (!isFlying.current) {
        v.direction.y = 0
        if (v.direction.lengthSq() > 0) {
          v.direction.normalize()
        }
      }

      // re-normalize, because after removing Y the length of the vector has changed
      v.direction.normalize()

      // jumping and flight logic
      const currentVelocity = body.linvel()
      const strength = Math.min(Math.sqrt(inputX * inputX + inputZ * inputZ), 1)
      const vy = currentVelocity.y
      const grounded = Math.abs(vy) < GROUNDED_THRESHOLD
      const {jump} = controls

      // jumping verification
      if (jump && !jumpPressed.current) {
        jumpPressed.current = true
        const timeSinceLastJump = time - lastJumpTime.current

        // double jump verification
        if (
          timeSinceLastJump > 0.01 &&
          timeSinceLastJump < DOUBLE_CLICK_WINDOW
        ) {
          isFlying.current = !isFlying.current
          body.setGravityScale(isFlying.current ? 0 : 1, true)

          if (isFlying.current) {
            body.setLinvel(
              {x: currentVelocity.x, y: 0, z: currentVelocity.z},
              true
            )
          }

          jumpTargetTime.current = null
          setIsPreparingJump(false)
          lastJumpTime.current = 0
        } else {
          // this is the first jump
          lastJumpTime.current = time

          if (grounded && !isFlying.current) {
            jumpTargetTime.current = time + JUMP_PREP_DURATION
            setIsPreparingJump(true)
          }
        }
      }

      if (!jump) {
        jumpPressed.current = false
      }

      // calculation of vertical velocity
      let targetY = isFlying.current ? v.direction.y * speed * strength : vy

      // thrust
      if (
        isFlying.current &&
        jump &&
        time - lastJumpTime.current > THRUST_DELAY
      ) {
        targetY = speed
      }

      // logic of preparing for the jump
      if (jumpTargetTime.current !== null) {
        if (time >= jumpTargetTime.current) {
          targetY = jumpForce
          jumpTargetTime.current = null
          setIsPreparingJump(false)
          setIsJumping(true)
        } else {
          targetY = 0
        }
      }

      // application of speed
      v.targetVel.set(
        v.direction.x * speed * strength,
        targetY,
        v.direction.z * speed * strength
      )

      body.setLinvel(v.targetVel, true)

      const characterY = body.translation().y // the height at which the character is located

      // animation state updates
      if (!isFlying.current && jumpTargetTime.current === null) {
        const jumping = vy > 0.5

        // fall: down speed + height check (e.g. > 0.5 from ground)
        // use current character Y position (characterY)
        const falling = vy < -0.5 && characterY > 0.5

        if (isJumping !== jumping) {
          setIsJumping(jumping)
        }
        if (isFalling !== falling) {
          setIsFalling(falling)
        }
      } else {
        if (isJumping) {
          setIsJumping(false)
        }
        if (isFalling) {
          setIsFalling(false)
        }
      }
    }

    // === STAGE 3: Synchronizing the camera with the car's nose after updating carYaw ===
    if (!is3DSceneLocked && isVehicle && !isThirdPersonView) {
      _tempEuler.set(
        driverLookOffset.current.pitch,
        smoothedCarYaw.current + Math.PI + driverLookOffset.current.yaw,
        0,
        'YXZ'
      )
      camera.quaternion.setFromEuler(_tempEuler)
      lastCamQuat.copy(camera.quaternion)
    }

    // update the ref for detection in the next frame
    wasFlying.current = isFlying.current

    // camera position — always at the end of useFrame
    if (modelGroupRef.current) {
      modelGroupRef.current.updateWorldMatrix(true, false)
      modelGroupRef.current.getWorldPosition(_tempVec)
    } else {
      const bodyPos = body.translation()
      _tempVec.set(bodyPos.x, bodyPos.y, bodyPos.z)
    }

    if (isThirdPersonView) {
      // 1. Спочатку піднімаємо цільову точку фокусу на рівень голови/кузова
      _tempVec.x += headPoint?.x ?? 0
      _tempVec.y += headPoint?.y ?? 0
      _tempVec.z += headPoint?.z ?? 0

      // 2. Згладжуємо ТІЛЬКИ точку фокусу (позицію машини/персонажа)
      if (
        !isFocusInitialized.current ||
        smoothedFocusPoint.current.distanceToSquared(_tempVec) > 100
      ) {
        smoothedFocusPoint.current.copy(_tempVec)
        isFocusInitialized.current = true
      } else {
        /**
         * Camera & rotation smoothing coefficients (1 - exp(-k * delta)):
         *
         * - PC 1st-person ("firstPersonViewSmoothnessFactor" = 25, ~34% @ 60 FPS):
         *   Camera position is copied rigidly; high k keeps mouse look crisp with zero inertia.
         * - PC 3rd-person ("thirdPersonViewSmoothnessFactor" = 21, ~30% @ 60 FPS):
         *   Sweet spot that filters out Rapier physics micro-steps on 60–144Hz monitors while keeping a smooth follow.
         * - Vehicle 3rd-person (PC & Mobile = 8, ~12% @ 60 FPS / ~6% @ 120 FPS):
         *   Acts as a soft suspension damper, absorbing high-speed collision steps and giving a cinematic follow on turns.
         * - Mobile Pedestrian 3rd-person (28, ~37% @ 60 FPS / ~21% @ 120 FPS):
         *   Absorbs frame-pacing mismatches between physics and mobile displays without a "rubber-band" effect.
         * - Body/model rotation in "updateModelForwardCamera" in 1st-person ("slerp" = 35, ~44% @ 60 FPS):
         *   High responsiveness so the character mesh doesn't lag behind rapid camera turns.
         */
        const posSmoothness = isVehicle ? 8 : isMobile ? 28 : smoothnessFactor
        smoothedFocusPoint.current.lerp(
          _tempVec,
          1 - Math.exp(-posSmoothness * delta)
        )
      }

      // 3. Додаємо орбітальний офсет вже до згладженої точки фокусу
      _tempOffset.copy(cameraOffset).applyQuaternion(camera.quaternion)
      _tempTargetCam.addVectors(smoothedFocusPoint.current, _tempOffset)

      // 4. Захист від провалювання під землю (downRay)
      const rayStartY = Math.max(
        smoothedFocusPoint.current.y + 1.0,
        _tempTargetCam.y + 1.5
      )
      const downRay = new rapier.Ray(
        {x: _tempTargetCam.x, y: rayStartY, z: _tempTargetCam.z},
        {x: 0, y: -1, z: 0}
      )
      const groundHit = world.castRay(
        downRay,
        5,
        true,
        8, // QueryFilterFlags.EXCLUDE_SENSORS
        undefined,
        undefined,
        body
      )

      if (groundHit) {
        const groundY = rayStartY - groundHit.timeOfImpact
        const minCameraY = groundY + 0.45
        if (_tempTargetCam.y < minCameraY) {
          _tempTargetCam.y = minCameraY
        }
      }

      // 5. Плавне наближення камери при зіткненні зі стінами (від smoothedFocusPoint)
      rayOrigin.copy(smoothedFocusPoint.current)
      rayDir.subVectors(_tempTargetCam, rayOrigin)
      const maxDist = rayDir.length()

      let targetDist = maxDist
      const START_OFFSET = 0.6

      if (maxDist > START_OFFSET + 0.1) {
        rayDir.normalize()
        rayOrigin.addScaledVector(rayDir, START_OFFSET)
        const castDist = maxDist - START_OFFSET

        const ray = new rapier.Ray(rayOrigin, rayDir)
        const hit = world.castRay(
          ray,
          castDist,
          true,
          8, // QueryFilterFlags.EXCLUDE_SENSORS
          undefined,
          undefined,
          body
        )

        if (hit && hit.timeOfImpact < castDist) {
          const minSafeDist = isVehicle ? 1.8 : 0.6
          targetDist = Math.max(
            minSafeDist,
            START_OFFSET + hit.timeOfImpact - 0.3
          )
        }
      } else {
        rayDir.normalize()
      }

      if (currentCamDist.current === null) {
        currentCamDist.current = targetDist
      } else {
        const distSmoothness = targetDist < currentCamDist.current ? 25 : 8
        currentCamDist.current +=
          (targetDist - currentCamDist.current) *
          (1 - Math.exp(-distSmoothness * delta))
      }

      _tempTargetCam
        .copy(smoothedFocusPoint.current)
        .addScaledVector(rayDir, currentCamDist.current)

      if (isVehicle && camera instanceof PerspectiveCamera) {
        const baseFov = 50 // your base FOV
        const maxKickFov = 8 // soft expansion (6–8 degrees produces a very subtle effect)
        const KICK_DURATION = 1.1 // total duration in seconds

        const absSpeed = Math.abs(currentSpeed.current)

        // start the timer when moving off from a standstill
        if (wasStopped.current && currentSpeed.current > 0.5) {
          kickTimer.current = 0.001 // starting progress
          wasStopped.current = false
        }

        if (absSpeed < 0.2) {
          wasStopped.current = true
        }

        let smoothWave = 0

        if (kickTimer.current > 0) {
          kickTimer.current += delta / KICK_DURATION

          if (kickTimer.current >= 1) {
            kickTimer.current = 0
          } else {
            // transforming linear time (0 -> 1) into a smooth arc (0 -> 1 -> 0)
            // Math.pow(..., 0.7) shifts the peak slightly closer to the start (~0.35 sec) and makes the return longer
            const curvedProgress = Math.pow(kickTimer.current, 0.7)
            smoothWave = Math.sin(curvedProgress * Math.PI)
          }
        }

        const targetFov = baseFov + maxKickFov * smoothWave

        if (Math.abs(camera.fov - targetFov) > 0.005) {
          // smooth catching up without sudden jumps
          camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-8 * delta))
          camera.updateProjectionMatrix()
        }
      }

      // 6. Жорстко ставимо камеру в _tempTargetCam (оскільки точка фокусу вже згладжена!)
      camera.position.copy(_tempTargetCam)
    } else {
      // For 1st person (firstPersonView):
      // 1. Raise the camera to head height
      _tempVec.y += headPoint?.y ?? 0

      // 2. Rotate the displacement vector (x — to the side, z — backward) by the horizontal viewing angle (Yaw)
      _tempOffset.set(headPoint?.x ?? 0, 0, headPoint?.z ?? 0)

      if (isVehicle) {
        // If it’s a vehicle or a sled, secure the camera relative to the vehicle’s body
        _tempOffset.applyAxisAngle(_upAxis, smoothedCarYaw.current)
      } else {
        // If it is a character, we return an offset based on the camera's horizontal orientation
        _tempEuler.setFromQuaternion(camera.quaternion, 'YXZ')
        _tempOffset.applyAxisAngle(_upAxis, _tempEuler.y)
      }

      _tempVec.add(_tempOffset)
      camera.position.copy(_tempVec)
    }

    if (!isVehicle && modelGroupRef.current) {
      updateModelForwardCamera({
        group: modelGroupRef.current,
        camera,
        delta,
        characteristics: {
          isThirdPersonView,
          is3DSceneLocked,
          isFlying: isFlying.current,
          isJumping,
          isFalling,
          isPreparingJump,
          justDropped: false,
          speed,
          carTelemetryRef,
          rigidBodyRef,
          moveData
        },
        controls
      })
    }
  })

  return {
    modelGroupRef,
    isThirdPersonView,
    is3DSceneLocked,
    isFlying: isFlying.current,
    isJumping,
    isFalling,
    isPreparingJump,
    justDropped: wasFlying.current && !isFlying.current,
    speed,
    carTelemetryRef,
    rigidBodyRef,
    moveData
  }
}

/**
 * ============================================================================
 * CHARACTER PHYSICS, CAMERA & LOCOMOTION MANIFEST (Three.js / R3F / Rapier)
 * ============================================================================
 *
 * Core principle: Enforce a strict single-pass per-frame execution pipeline
 * to prevent frame-pacing jitter, gimbal singularities, and chord-cutting lag.
 *
 * 1. Deterministic Frame Pipeline (Single useFrame Order):
 *    - Step 1: Read input & update camera orientation (`camera.quaternion`) with
 *      `'YXZ'` Euler order.
 *    - Step 2: Apply Rapier physics (`setLinvel` / `setAngvel`) using shortest-arc
 *      angle interpolation (`atan2(sin(diff), cos(diff))`) to avoid ±π wrap jumps.
 *    - Step 3: Compute camera world position from the updated body/focus point.
 *    - Step 4: Rotate the visual character mesh (`updateModelForwardCamera`)
 *      last, guaranteeing the mesh always aligns with the latest camera angle.
 *
 * 2. Pole Singularity & Gimbal Lock Prevention:
 *    - Clamp vertical pitch away from exact ±90° poles (`PITCH_MARGIN = 0.17`,
 *      ~80.3° max tilt) and extract yaw directly from `Euler.setFromQuaternion`
 *      rather than `camera.getWorldDirection` (which degenerates at vertical look).
 *
 * 3. Orbital Focus Smoothing vs. Direct Offset (No Chord-Cutting):
 *    - In 3rd-person view, smooth ONLY the target focus point (`smoothedFocusPoint`),
 *      then add the rotated orbital offset (`_tempOffset`) directly. Smoothing
 *      the final camera position cuts across the arc during fast turns, causing
 *      zoom-in clipping and perceived model stutter.
 *    - Use low stiffness (`8`) for vehicles as a suspension damper, medium (`21–28`)
 *      for pedestrians, and rigid copy (`copy`) for 1st-person vehicles so the
 *      camera never lags inside the cabin at high speed.
 *
 * 4. Safe Camera Collision & Ground Clearance (Rapier Raycasting):
 *    - Push `_tempTargetCam` above ground (`downRay`) BEFORE casting the wall-check
 *      ray so low pitch angles never clip under terrain and trigger false wall hits.
 *    - Start wall-check rays outside the player's collider (`START_OFFSET = 0.6`),
 *      pass `EXCLUDE_SENSORS` (`8`), and smooth distance asymmetrically (fast
 *      snap-in `25` on obstruction, gentle recovery `8` on release).
 *
 * 5. Zero-Allocation Frame Loop:
 *    - Reuse module-level `Vector3`, `Euler`, and `Quaternion` instances inside
 *      `useFrame` to eliminate per-frame Garbage Collection spikes.
 * ============================================================================
 */
