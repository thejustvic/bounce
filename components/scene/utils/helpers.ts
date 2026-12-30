/* eslint-disable max-lines-per-function */
import {CardVisualType, PlayerSizeType} from '@/components/cards/types'
import {useEffect, useRef, useState} from 'react'

export interface Point {
  x: number
  z: number
}
export type PositionType = [x: number, y: number, z: number]

const clickTimer = 850

export type MovementState = {
  forward: boolean
  backward: boolean
  left: boolean
  right: boolean
  jump: boolean
  shift: boolean
  sitDown: boolean
  leftClick: boolean
  interact: boolean
}
interface PlayerControlsProps {
  is3DSceneLocked: boolean
  withClickTimer?: boolean
  clickDuration?: number
}
export const usePlayerControls = ({
  is3DSceneLocked,
  withClickTimer = false,
  clickDuration = clickTimer
}: PlayerControlsProps): MovementState => {
  const keys: Record<string, keyof MovementState> = {
    KeyW: 'forward',
    ArrowUp: 'forward',
    KeyS: 'backward',
    ArrowDown: 'backward',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    ShiftLeft: 'shift',
    ShiftRight: 'shift',
    KeyC: 'sitDown',
    Space: 'jump',
    KeyE: 'interact'
  }

  const moveFieldByKey = (key: string): keyof MovementState | undefined =>
    keys[key]

  const [movement, setMovement] = useState<MovementState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false,
    shift: false,
    sitDown: false,
    leftClick: false,
    interact: false
  })

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const interactTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (is3DSceneLocked) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
      if (interactTimeoutRef.current) {
        clearTimeout(interactTimeoutRef.current)
      }
      setMovement({
        forward: false,
        backward: false,
        left: false,
        right: false,
        jump: false,
        shift: false,
        sitDown: false,
        leftClick: false,
        interact: false
      })
    }
  }, [is3DSceneLocked])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (is3DSceneLocked) {
        return
      }
      const field = moveFieldByKey(e.code)
      if (!field) {
        return
      }

      const preventDefaultKeys = [
        'Space',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight'
      ]
      if (preventDefaultKeys.includes(e.code)) {
        e.preventDefault()
      }

      if (e.code === 'KeyC') {
        setMovement(m => {
          const isSitting = !m.sitDown
          return {
            ...m,
            sitDown: isSitting,
            // if sit down, turn off shift. if stand up, leave it as is
            shift: isSitting ? false : m.shift
          }
        })
      } else if (e.code === 'ShiftLeft') {
        setMovement(m => ({
          ...m,
          // allow shift to be enabled only if the character is not sitting
          shift: !m.sitDown
        }))
      } else if (e.code === 'KeyE') {
        // ignore auto-repeat when a key is held down
        if (e.repeat) {
          return
        }
        if (interactTimeoutRef.current) {
          clearTimeout(interactTimeoutRef.current)
        }
        setMovement(m => ({...m, interact: true}))
      } else {
        setMovement(m => ({...m, [field]: true}))
      }
    }

    const handleKeyUp = (e: KeyboardEvent): void => {
      if (is3DSceneLocked) {
        return
      }
      const field = moveFieldByKey(e.code)
      if (!field || e.code === 'KeyC') {
        return
      }

      if (e.code === 'KeyE') {
        if (withClickTimer) {
          interactTimeoutRef.current = setTimeout(() => {
            setMovement(m => ({...m, interact: false}))
          }, clickDuration)
        } else {
          setMovement(m => ({...m, interact: false}))
        }
      } else {
        setMovement(m => ({...m, [field]: false}))
      }
    }

    const handleMouseDown = (e: MouseEvent): void => {
      // Якщо клікнули не напряму по тегу <canvas> (наприклад, по джойстику або кнопці UI) — ігноруємо
      if ((e.target as HTMLElement)?.tagName !== 'CANVAS') {
        return
      }

      if (is3DSceneLocked) {
        return
      }
      // if the user clicks again before the clickDuration milliseconds are up, cancel the old timer
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }

      if (e.button === 0) {
        // 0 — this is the left button
        setMovement(m => ({...m, leftClick: true}))
      }
    }

    const handleMouseUp = (e: MouseEvent): void => {
      // Якщо клікнули не напряму по тегу <canvas> (наприклад, по джойстику або кнопці UI) — ігноруємо
      if ((e.target as HTMLElement)?.tagName !== 'CANVAS') {
        return
      }
      if (is3DSceneLocked) {
        return
      }
      if (e.button === 0) {
        if (withClickTimer) {
          // instead of instant false, start a timer for clickDuration milliseconds
          timeoutRef.current = setTimeout(() => {
            setMovement(m => ({...m, leftClick: false}))
          }, clickDuration)
        } else {
          setMovement(m => ({...m, leftClick: false}))
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('keyup', handleKeyUp)
    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('keyup', handleKeyUp)
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [is3DSceneLocked])

  return movement
}

export const pluralize = (
  count: number,
  noun: string,
  suffix = 's'
): string => {
  return `${count} ${noun}${count !== 1 ? suffix : ''}`
}

// Utilities for deterministic randomness

// helper function for converting a string (e.g., card.id) into a numeric seed
export const hashStringToSeed = (str: string): number => {
  let hash = 2166136261
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

// fast deterministic generator (returns a number from 0 to 1, like Math.random)
export const createSeededRandom = (seed: number) => {
  return () => {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const seededRandomRange = (
  random: () => number,
  min: number,
  max: number
): number => {
  return random() * (max - min) + min
}

export const generateNonOverlappingPoints = ({
  numberOfItems,
  fieldRadius,
  minRequiredDistance,
  seedKey = 'default-seed'
}: {
  numberOfItems: number
  fieldRadius: number
  minRequiredDistance: number
  seedKey?: string
}): Point[] => {
  const random = createSeededRandom(hashStringToSeed(seedKey))
  const points: Point[] = []
  const maxAttempts = 1000

  for (let i = 0; i < numberOfItems; i++) {
    let found = false
    let attempts = 0

    while (!found && attempts < maxAttempts) {
      attempts++

      // use a deterministic random()
      const newPoint: Point = {
        x: (random() * 2 - 1) * fieldRadius,
        z: (random() * 2 - 1) * fieldRadius
      }

      const isOverlapping = points.some(p => {
        const dx = p.x - newPoint.x
        const dz = p.z - newPoint.z
        const distance = Math.sqrt(dx * dx + dz * dz)
        return distance < minRequiredDistance
      })

      if (!isOverlapping) {
        points.push(newPoint)
        found = true
      }
    }
  }

  return points
}

const hashString = (str: string): number => {
  let hash = 2166136261
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export const getPlayerStartPosition = (
  selectedVisualMode: CardVisualType[number] | undefined,
  playerSize: PlayerSizeType[number],
  userId?: string
): [number, number, number] => {
  const bunnyInWinter = 0.2
  const humanInWinter = 0.4
  const carInWinter = 0.2
  const spawnHeight =
    playerSize === 'sleigh'
      ? 0.8
      : playerSize === 'bunny' && selectedVisualMode === 'winter'
        ? bunnyInWinter
        : playerSize === 'human' && selectedVisualMode === 'winter'
          ? humanInWinter
          : playerSize === 'car' && selectedVisualMode === 'winter'
            ? carInWinter
            : 0
  const baseZ = selectedVisualMode === 'summer' ? 100 : 121

  if (!userId) {
    return [0, spawnHeight, baseZ]
  }

  // determined angle (0..2π) and radial offset (1.5..4 m) based on userId
  const hash = hashString(userId)
  const angle = ((hash % 360) * Math.PI) / 180
  const radius = 1.5 + ((hash >>> 8) % 250) / 100 // from 1.5 to 4.0 meters

  const offsetX = Math.cos(angle) * radius
  const offsetZ = Math.sin(angle) * radius

  return [offsetX, spawnHeight, baseZ + offsetZ]
}
