/* eslint-disable max-lines */
/* eslint-disable max-lines-per-function */
/* eslint-disable @typescript-eslint/no-non-null-assertion */
import {useCardChecklistStore} from '@/components/cards/card-checklist/card-checklist-store'
import {useCheckboxHandlers} from '@/components/cards/card-checklist/checklist/checkbox/checkbox-handlers'
import {Checkbox} from '@/components/cards/card-checklist/checklist/types'
import {useCardInfoStore} from '@/components/cards/card-info/card-info-store'
import {getSearchCard} from '@/components/cards/get-search-card'
import {Card} from '@/components/cards/types'
import tw from '@/components/common/tw-styled-components'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {Html, useGLTF} from '@react-three/drei'
import {useFrame} from '@react-three/fiber'
import {useMainSequence} from '@scene/core/use-main-sequence'
import {observer} from 'mobx-react-lite'
import {Suspense, useEffect, useMemo, useRef, useState} from 'react'
import {
  BufferGeometry,
  Euler,
  InstancedMesh,
  Material,
  Matrix4,
  Quaternion,
  Vector3,
  type Mesh,
  type MeshStandardMaterial
} from 'three'
import type {GLTF} from 'three-stdlib'
import {Point, PositionType} from '../../utils/helpers'
import {TextWithBg} from '../spring/tulip-instances'
import {MushroomField} from './mushrooms/mushroom-field'
import {WeatherClouds} from './weather-clouds'
import {WeatherRain} from './weather-rain'

type GLTFResult = GLTF & {
  nodes: {
    tree001_Material_0: Mesh
    // Dynamic template for all 800 planes
    [key: `Plane${string}_Material001_0`]: Mesh
  }
  materials: {
    Material: MeshStandardMaterial
    ['Material.001']: MeshStandardMaterial
  }
}

const calcPositions = (newData: Point[]) => {
  const positions: PositionType[] = []

  newData.forEach(point => {
    positions.push([point.x, 0, point.z])
  })
  return positions
}

interface CardDataProps {
  card: Card | undefined
  checklist: Checkbox[] | undefined
}

const getBaseConstants = (checklist: Checkbox[] | undefined) => {
  const baseRadius = 10
  const referenceCount = 2
  const scaleFactor = Math.sqrt(
    Math.max(referenceCount, checklist?.length ?? 0) / referenceCount
  )
  const fieldRadius = baseRadius * scaleFactor

  const itemRadius = 5
  const minRequiredDistance = itemRadius * 2

  return {
    baseRadius,
    referenceCount,
    scaleFactor,
    fieldRadius,
    minRequiredDistance
  }
}

export const Trees = observer(() => {
  const id = String(getSearchCard())

  const [, cardChecklistStore] = useCardChecklistStore()
  const [cardInfoState] = useCardInfoStore()

  const checklist = cardChecklistStore.getAllCheckboxes(id)
  const card = cardInfoState.card

  const {fieldRadius, minRequiredDistance} = getBaseConstants(checklist)

  const [positions, updatePositions] = useState<PositionType[]>([])
  const [shouldShrink, updateShouldShrink] = useState(false)
  const [cardData, updateCardData] = useState<CardDataProps>({
    card: card,
    checklist: checklist
  })

  useMainSequence({
    updatePositions,
    updateShouldShrink,
    updateCardData,
    calcPositions,
    checklist,
    cardData,
    card,
    minRequiredDistance,
    fieldRadius
  })

  return (
    <group>
      <Suspense fallback={<LoadingTrees />}>
        <IsAllCompleted checklist={cardData.checklist} />
        <TreeLindenInstances
          checklist={cardData.checklist}
          positions={positions}
          card={cardData.card}
          shouldShrink={shouldShrink}
        />
        {/* a separate Suspense will prevent the tree rendering from stopping */}
        <Suspense fallback={null}>
          <Mushrooms />
        </Suspense>
      </Suspense>
    </group>
  )
})

const Mushrooms = observer(() => {
  const [state] = useGlobalStore()

  return state.isAllCompletedInScene ? (
    <>
      <WeatherClouds />
      <WeatherRain count={2000} area={55} height={30} />
      <MushroomField />
    </>
  ) : (
    <></>
  )
})

const TwWrapper = tw.div`
  text-2xl
  text-white
  bold
  -ml-14
  pb-10
  truncate
`

const LoadingTrees = () => {
  return (
    <Html>
      <TwWrapper>loading of trees...</TwWrapper>
    </Html>
  )
}

const IsAllCompleted = observer(
  ({checklist}: {checklist: Checkbox[] | undefined}) => {
    // track the delayed result
    const [, store] = useGlobalStore()

    // check immediately if all items are checked
    const isAllCompleted = useMemo(() => {
      if (!checklist?.length) {
        return false
      }
      return checklist.every(checkbox => checkbox.is_completed)
    }, [checklist])

    useEffect(() => {
      if (!isAllCompleted) {
        store.setIsAllCompletedInScene(false)
        return
      }

      // wait 3 seconds (3000ms) before updating the result
      const timer = setTimeout(() => {
        store.setIsAllCompletedInScene(true)
      }, 3000)

      // cancel the timer if an item gets unchecked before 3s
      return () => clearTimeout(timer)
    }, [isAllCompleted])

    return (
      <Html>
        <TwWrapper>
          {/* {state.isAllCompletedInScene ? 'all completed' : 'not all completed'} */}
        </TwWrapper>
      </Html>
    )
  }
)

interface TreeLindenInstancesProps {
  positions: PositionType[]
  card: Card | undefined
  checklist: Checkbox[] | undefined
  shouldShrink: boolean
}

export const TreeLindenInstances = observer(
  ({positions, checklist}: TreeLindenInstancesProps) => {
    const {nodes, materials} = useGLTF(
      '/models/tree_linden.glb'
    ) as unknown as GLTFResult

    const leafData = useMemo(() => {
      return {
        geometry: nodes.Plane001_Material001_0.geometry,
        material: materials['Material.001']
      }
    }, [nodes, materials])

    return (
      <>
        {positions?.map((position, index) => {
          const checkbox = checklist?.[index]
          const isCompleted = Boolean(checkbox?.is_completed)
          const text = checkbox?.title ?? ''
          return (
            <TreeLindenModel
              key={index}
              position={position}
              materials={materials}
              leafData={leafData} // data for service mesh
              gltfNodes={nodes} // original GLTFResult
              checkbox={checkbox}
              isCompleted={isCompleted}
              text={text}
            />
          )
        })}
      </>
    )
  }
)

interface TreeProps {
  position: [number, number, number]
  materials: any
  leafData: {geometry: BufferGeometry; material: Material}
  gltfNodes: any // Raw data for reading coordinates from Blender
  checkbox: Checkbox | undefined
  isCompleted: boolean
  text: string
}

{
  /**
    • If you want a spread within a 1–2 meter radius, set MAX_DISTANCE_FORCE = 3 and AIR_RESISTANCE = 0.92.
    • If you want a spread with a radius of 5–8 meters, set MAX_DISTANCE_FORCE = 10 and AIR_RESISTANCE = 0.98.
    */
}
// --- TREE LEAVES PHYSICS SETTINGS ---
const MIN_DISTANCE_FORCE = 5 // Minimum range (initial velocity)
const MAX_DISTANCE_FORCE = 20 // Maximum range (initial velocity)
const AIR_RESISTANCE = 0.98 // Air resistance (0.90 — will fall under the tree, 0.99 — will fly very far)
const TARGET_ROTATION = 0.3
const ABSOLUTE_GROUND_Y = 0.1
const RETURN_SPEED = 1.5 // the speed of leaves returning from the ground to the tree
// Amplitude (range) in radians: determines how far the leaf sways from side to side (approximately ±11.5°). Increase this value to 0.5–0.8 for more pronounced swaying, or decrease it to 0.05 for very subtle movement
const WOBBLE_AMPLITUDE = 0.2 // Amplitude of oscillation in the air (in radians, 0.2 ≈ 11.5°)
// oscillation frequency (speed): determines how quickly the leaf vibrates in the air. A lower number (e.g., 4–5) will make the movement smoother and more "paper-like."
const WOBBLE_FREQUENCY = 10 // Frequency (speed) of swaying
const ROTATION_LERP_SPEED = 2 // how quickly a leaf turns to its final angle during flight

// Auxiliary objects for calculations without memory allocation in loops
const tempMatrix = new Matrix4()
const tempPosition = new Vector3()
const tempRotation = new Quaternion()
const tempScale = new Vector3()

const tempTargetQuat = new Quaternion()
const tempWobbleQuat = new Quaternion()
const tempEuler = new Euler()

export const TreeLindenModel = observer(
  ({
    position,
    materials,
    leafData,
    gltfNodes,
    checkbox,
    isCompleted,
    text
  }: TreeProps) => {
    const [globalState] = useGlobalStore()
    const {updateCheckboxIsCompleted} = useCheckboxHandlers()

    const leavesRef = useRef<InstancedMesh>(null)

    // A ref for recording the exact time when isCompleted became true.
    const fallStartTimeRef = useRef<number | null>(null)

    // A single ref to control the tree's sleep state (true = leaves fly, false = tree sleeps)
    const isAnimatingRef = useRef<boolean>(false)

    // collecting the keys for all 800 planes.
    const branchKeys = useMemo(() => {
      return Object.keys(gltfNodes).filter(key => key.startsWith('Plane'))
    }, [gltfNodes])

    // create an array of physical data for each branch.
    const physicsData = useMemo(() => {
      return branchKeys.map(() => {
        const angle = Math.random() * Math.PI * 2
        const force =
          MIN_DISTANCE_FORCE +
          Math.random() * (MAX_DISTANCE_FORCE - MIN_DISTANCE_FORCE)

        // a random angle from 0 to 360 degrees along the Y-axis
        const randomY = Math.random() * Math.PI * 2
        const finalRotation = new Quaternion().setFromEuler(
          new Euler(0, randomY, Math.PI / 2 - TARGET_ROTATION, 'YXZ')
        )

        return {
          yVelocity: 0,
          xVelocity: Math.cos(angle) * force,
          zVelocity: Math.sin(angle) * force,
          rotVelocity: (Math.random() - 0.5) * 5,
          delay: 0,
          isFalling: false,
          finalRotation // targeted turn of this branch
        }
      })
    }, [branchKeys])

    // Initialization of positions
    useEffect(() => {
      if (!leavesRef.current) {
        return
      }

      const localGroundY = -position[1] - ABSOLUTE_GROUND_Y

      branchKeys.forEach((key, index) => {
        const originalMesh = gltfNodes[key]
        if (originalMesh) {
          // If the checkbox is ALREADY selected upon loading, we immediately drop the leaves to the floor.
          if (isCompleted) {
            const data = physicsData[index]

            // 1. Copy the starting coordinates from Blender for the simulation.
            const simPos = originalMesh.position.clone()
            const simRot = originalMesh.quaternion.clone()

            // Temporary local copies of velocities, to avoid corrupting the original physicsData
            let simXVel = data.xVelocity
            let simZVel = data.zVelocity
            let simYVel = 0

            // Simulation time step (simulating a stable 60 FPS)
            const simDelta = 1 / 60

            // Set the time for calculating the swaying sine wave (starting point)
            let simTime = 0

            // 2. simulate the flight step by step until the leaf falls below ground level.
            while (simPos.y > localGroundY) {
              simTime += simDelta

              // Downward and sideways movement (an exact replica of useFrame physics)
              simYVel += 9.8 * simDelta * 0.5
              simPos.y -= simYVel * simDelta
              simPos.x += simXVel * simDelta
              simPos.z += simZVel * simDelta

              // Air resistance
              simXVel *= Math.pow(AIR_RESISTANCE, simDelta * 60)
              simZVel *= Math.pow(AIR_RESISTANCE, simDelta * 60)

              // Rocking and smooth angle leveling
              const wobbleAngle =
                Math.sin(simTime * WOBBLE_FREQUENCY + index) * WOBBLE_AMPLITUDE

              tempEuler.set(0, wobbleAngle, 0)
              tempWobbleQuat.setFromEuler(tempEuler)

              tempTargetQuat.copy(data.finalRotation).multiply(tempWobbleQuat)
              simRot.slerp(tempTargetQuat, simDelta * ROTATION_LERP_SPEED)
            }

            // 3. Once the sheet reaches the ground, secure it firmly to the floor and apply the final angle.
            tempPosition.set(simPos.x, localGroundY, simPos.z)
            tempRotation.copy(data.finalRotation) // Or simRot, if you want to keep a slight element of randomness regarding the landing angle.
          } else {
            // If it hasn't been done, we distribute them onto the branches within the crown, as usual.
            tempPosition.copy(originalMesh.position)
            tempRotation.copy(originalMesh.quaternion)
          }

          // Constructing a matrix based on position, rotation, and scale from Blender.
          tempMatrix.compose(tempPosition, tempRotation, originalMesh.scale)
          // write the matrix for a specific branch based on its index (0–799).
          leavesRef.current!.setMatrixAt(index, tempMatrix)
        }
      })

      // If the scene started with the checkbox already checked, we fix the timer,
      // so that `useFrame` knows it shouldn't animate the fall — it's already on the ground
      if (isCompleted) {
        fallStartTimeRef.current = 0 // mark the start, so as to skip the explosion.
      }

      // inform Three.js that the matrix has been updated.
      leavesRef.current.instanceMatrix.needsUpdate = true
    }, [branchKeys, gltfNodes])

    useFrame((state, delta) => {
      if (!leavesRef.current) {
        return
      }

      const elapsedTime = state.clock.getElapsedTime()
      let hasUpdates = false

      // THE MAGIC OF OPTIMIZATION FOR THE FOREST:
      // If the tree loaded in an already completed state (fallStartTime === 0), it remains motionless.
      if (isCompleted && fallStartTimeRef.current === 0) {
        return
      }

      // THE MAGIC OF OPTIMIZATION FOR THE GREEN FOREST:
      // If the task is NOT completed, the fall timer is reset, and the tree has finished reassembling —
      // put it completely to sleep
      if (
        !isCompleted &&
        fallStartTimeRef.current === null &&
        !isAnimatingRef.current
      ) {
        return
      }

      let activeBranchesCount = 0 // count how many branches are still in the air right now.
      const absoluteGroundY = -position[1] - ABSOLUTE_GROUND_Y // [1] — This is the Y-coordinate of your tree on the map.

      branchKeys.forEach((key, index) => {
        const data = physicsData[index]
        const originalMesh = gltfNodes[key]
        if (!originalMesh) {
          return
        }

        if (isCompleted) {
          // ==========================================
          // FALL MODE (isCompleted === true)
          // ==========================================
          if (fallStartTimeRef.current === null) {
            fallStartTimeRef.current = elapsedTime
            isAnimatingRef.current = true // Waking up the tree for movement

            // reset the scattering momentum for each branch before it falls!
            // When the outer loop is just beginning
            // and the processor processes the very first branch (index === 0), the gateway opens.
            // The inner loop is run only once,
            // instantly "charging" new random velocities
            // for all 800 branches of this tree simultaneously.
            if (index === 0) {
              branchKeys.forEach((_, idx) => {
                const item = physicsData[idx]
                const angle = Math.random() * Math.PI * 2
                const force =
                  MIN_DISTANCE_FORCE +
                  Math.random() * (MAX_DISTANCE_FORCE - MIN_DISTANCE_FORCE)

                item.xVelocity = Math.cos(angle) * force
                item.zVelocity = Math.sin(angle) * force
                item.yVelocity = 0

                // a new random Y-rotation for this fall
                const randomY = Math.random() * Math.PI * 2
                tempEuler.set(0, randomY, Math.PI / 2 - TARGET_ROTATION, 'YXZ')
                item.finalRotation.setFromEuler(tempEuler)
              })
            }
          }
          const timeSinceTrigger = elapsedTime - fallStartTimeRef.current

          if (!data.isFalling && timeSinceTrigger > data.delay) {
            data.isFalling = true
          }

          if (data.isFalling) {
            // read the current matrix of a specific leaf.
            leavesRef.current!.getMatrixAt(index, tempMatrix)
            tempMatrix.decompose(tempPosition, tempRotation, tempScale)

            if (tempPosition.y > absoluteGroundY) {
              // Downward and sideways movement
              data.yVelocity += 9.8 * delta * 0.5 // 0.5 — deceleration coefficient for air
              tempPosition.y -= data.yVelocity * delta
              tempPosition.x += data.xVelocity * delta
              tempPosition.z += data.zVelocity * delta

              // Air resistance
              data.xVelocity *= Math.pow(AIR_RESISTANCE, delta * 60)
              data.zVelocity *= Math.pow(AIR_RESISTANCE, delta * 60)

              // Swaying and smooth leveling toward the ground
              const wobbleAngle =
                Math.sin(elapsedTime * WOBBLE_FREQUENCY + index) *
                WOBBLE_AMPLITUDE

              tempEuler.set(0, wobbleAngle, 0)
              tempWobbleQuat.setFromEuler(tempEuler)

              tempTargetQuat.copy(data.finalRotation).multiply(tempWobbleQuat)
              tempRotation.slerp(tempTargetQuat, delta * ROTATION_LERP_SPEED)

              // write the updated coordinates back into the instance matrix.
              tempMatrix.compose(tempPosition, tempRotation, tempScale)
              leavesRef.current!.setMatrixAt(index, tempMatrix)

              hasUpdates = true
              activeBranchesCount++ // This branch is still flying toward the ground.
            } else if (tempPosition.y !== absoluteGroundY) {
              // Securing to the ground flat against the surface
              tempPosition.y = absoluteGroundY
              data.xVelocity = 0
              data.zVelocity = 0
              tempRotation.copy(data.finalRotation)

              // write the updated coordinates back into the instance matrix.
              tempMatrix.compose(tempPosition, tempRotation, tempScale)
              leavesRef.current!.setMatrixAt(index, tempMatrix)

              hasUpdates = true
            }
          }
        } else {
          // ==========================================
          // COLLECTION MODE (isCompleted === false)
          // ==========================================
          if (fallStartTimeRef.current !== null) {
            fallStartTimeRef.current = null // Reset to null so the tree comes back to life for future clicks.
            isAnimatingRef.current = true // Waking up the tree for the flight back
          }
          data.isFalling = false
          data.yVelocity = 0

          leavesRef.current!.getMatrixAt(index, tempMatrix)
          tempMatrix.decompose(tempPosition, tempRotation, tempScale)

          const distanceToOriginal = tempPosition.distanceTo(
            originalMesh.position
          )
          const angleToOriginal = tempRotation.angleTo(originalMesh.quaternion)

          // If the leaf is still lying on the ground or flying through the air, gently pull it onto the branch.
          if (distanceToOriginal > 0.001 || angleToOriginal > 0.001) {
            tempPosition.lerp(originalMesh.position, delta * RETURN_SPEED)
            tempRotation.slerp(originalMesh.quaternion, delta * RETURN_SPEED)

            // write the updated coordinates back into the instance matrix.
            tempMatrix.compose(tempPosition, tempRotation, tempScale)
            leavesRef.current!.setMatrixAt(index, tempMatrix)

            hasUpdates = true
            activeBranchesCount++ // This branch still turns back into the crown.
          } else if (tempPosition.x !== originalMesh.position.x) {
            // Perfect fixation at a specific point with Blender
            tempPosition.copy(originalMesh.position)
            tempRotation.copy(originalMesh.quaternion)

            // write the updated coordinates back into the instance matrix.
            tempMatrix.compose(tempPosition, tempRotation, tempScale)
            leavesRef.current!.setMatrixAt(index, tempMatrix)

            hasUpdates = true
          }
        }
      })

      // If all 800 branches have finished moving (landed or returned), put the tree into a sleep state.
      if (activeBranchesCount === 0) {
        isAnimatingRef.current = false
      }

      // update the image in WebGL only if movement has occurred.
      if (hasUpdates) {
        leavesRef.current.instanceMatrix.needsUpdate = true
      }
    })

    return (
      <group
        dispose={null}
        onPointerDown={event => {
          if (globalState.is3DSceneLocked) {
            return
          }
          // prevent click from bleeding through to objects behind
          event.stopPropagation()
          if (checkbox) {
            updateCheckboxIsCompleted(!checkbox.is_completed, checkbox.id)
          }
        }}
      >
        {/* Main tree group on the map */}
        <group position={position}>
          {/* render the trunk as a standard mesh */}
          <mesh
            geometry={gltfNodes.tree001_Material_0.geometry}
            material={materials.Material}
            rotation={[-Math.PI / 2, 0, -1.109]}
            castShadow
            receiveShadow
          />

          {/*
          CLEAN INSTANCED MESH WITH 800 OBJECTS:
          It uses up just 1 draw call for the entire tree and runs super fast!
        */}
          <instancedMesh
            ref={leavesRef}
            args={[leafData.geometry, leafData.material, branchKeys.length]} // [geometry, material, 800]
            castShadow
            receiveShadow
            frustumCulled={false}
            material-color="#fcac65"
          />
          <TextWithBg
            text={text}
            plateTextColor={'#3E2723'}
            plateBgColor={'grey'}
            tree
          />
        </group>
      </group>
    )
  }
)
