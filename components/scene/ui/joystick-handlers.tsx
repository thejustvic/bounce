import React, {useCallback, useRef, useState} from 'react'

export interface Vector2 {
  x: number
  y: number
}

interface Handlers {
  stickPos: Vector2
  manualTiltAngle: Vector2
  isDoubleTapHolding: boolean
  pointerHandlers: {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => void
  }
}

const SENSITIVITY = 0.8 // 1.0 — standard, 0.5 — half as slow
const DOUBLE_TAP_DELAY = 200 // максимальний час очікування другого тапу (у мс)
const TAP_MOVE_THRESHOLD = 15 // максимальний зсув пальця (у пікселях), щоб тап не вважався рухом стіка

// Безпечна допоміжна функція для вібрації (працює на Android, безпечно ігнорується на iOS/ПК)
const triggerHaptic = (pattern: number | number[]) => {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(pattern)
  }
}

interface JoystickProps {
  label: string
  onUpdate: (v: Vector2) => void
  onTap?: () => void
  onDoubleTap?: () => void
  onDoubleTapHoldChange?: (isHolding: boolean) => void
  radius: number
}

export const useJoystickHandlers = ({
  label,
  onUpdate,
  onTap,
  onDoubleTap,
  onDoubleTapHoldChange,
  radius
}: JoystickProps): Handlers => {
  const [manualTiltAngle, setManualTiltAngle] = useState<Vector2>({x: 0, y: 0})
  const [stickPos, setStickPos] = useState<Vector2>({x: 0, y: 0})
  const [isDoubleTapHolding, setIsDoubleTapHolding] = useState<boolean>(false)

  const activePointerId = useRef<number | null>(null)
  const startPos = useRef<Vector2>({x: 0, y: 0})
  const lastTapTime = useRef<number>(0)
  const hasMoved = useRef<boolean>(false)
  const isHoldingRef = useRef<boolean>(false)
  const singleTapTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // Ігноруємо другий палець, якщо цей джойстик уже захоплений
      if (activePointerId.current !== null) {
        return
      }

      // Захоплюємо вказівник: браузер миттєво віддає всі події руху цьому елементу
      e.currentTarget.setPointerCapture(e.pointerId)
      activePointerId.current = e.pointerId
      startPos.current = {x: e.clientX, y: e.clientY}
      hasMoved.current = false

      // Перевіряємо, чи це друге швидке торкання для активації Double-Tap & Hold
      const now = Date.now()
      if (now - lastTapTime.current < DOUBLE_TAP_DELAY) {
        // Скасовуємо запланований одинарний тап, бо це початок подвійного
        if (singleTapTimeoutRef.current) {
          clearTimeout(singleTapTimeoutRef.current)
          singleTapTimeoutRef.current = null
        }

        isHoldingRef.current = true
        setIsDoubleTapHolding(true)
        onDoubleTapHoldChange?.(true)
        triggerHaptic(35) // Тактильний клік при увімкненні режиму утримання
        lastTapTime.current = 0
      }
    },
    [onDoubleTapHoldChange]
  )

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== activePointerId.current) {
        return
      }

      let dx = e.clientX - startPos.current.x
      let dy = e.clientY - startPos.current.y
      const distance = Math.sqrt(dx * dx + dy * dy)

      if (distance > TAP_MOVE_THRESHOLD) {
        hasMoved.current = true
        // Якщо почали рухати стік після першого тапу — скасовуємо очікування одинарного тапу
        if (singleTapTimeoutRef.current) {
          clearTimeout(singleTapTimeoutRef.current)
          singleTapTimeoutRef.current = null
        }
      }

      if (distance > radius) {
        dx *= radius / distance
        dy *= radius / distance
      }

      setStickPos({x: dx, y: dy})
      setManualTiltAngle({x: dx * 0.5, y: -dy * 0.5})

      if (label === 'LOOK') {
        // look around Up/Down (Y) and Left/Right (X)
        onUpdate({
          x: (dx / radius) * SENSITIVITY, // change 'dx' to '-dx' here to reverse Left/Right
          y: (dy / radius) * SENSITIVITY // change 'dy' to '-dy' here to reverse Up/Down
        })
      } else {
        // move around Forward/Backward (Y) and Left/Right (X)
        onUpdate({
          x: dx / radius, // change '-dx' to 'dx' here to reverse Left/Right
          y: -dy / radius // change '-dy' to 'dy' here to reverse Forward/Backward
        })
      }
    },
    [label, onUpdate, radius]
  )

  const handleRelease = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== activePointerId.current) {
        return
      }

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }

      // Якщо був активний режим утримання — завершуємо його при відпусканні пальця
      if (isHoldingRef.current) {
        isHoldingRef.current = false
        setIsDoubleTapHolding(false)
        onDoubleTapHoldChange?.(false)

        // Якщо гравець відпустив палець майже одразу без руху — це звичайний подвійний тап
        if (e.type === 'pointerup' && !hasMoved.current) {
          triggerHaptic([20, 40, 20]) // Подвійний короткий імпульс для подвійного тапу
          onDoubleTap?.()
        } else {
          triggerHaptic(15) // Легкий відгук при виході з режиму утримання
        }
      } else if (e.type === 'pointerup' && !hasMoved.current) {
        // Фіксуємо час першого короткого тапу та плануємо одинарний тап
        lastTapTime.current = Date.now()

        if (singleTapTimeoutRef.current) {
          clearTimeout(singleTapTimeoutRef.current)
        }

        singleTapTimeoutRef.current = setTimeout(() => {
          triggerHaptic(15)
          onTap?.()
          lastTapTime.current = 0
          singleTapTimeoutRef.current = null
        }, DOUBLE_TAP_DELAY)
      } else {
        // Скидаємо таймер, якщо це був звичайний рух стіком
        lastTapTime.current = 0
      }

      activePointerId.current = null
      setStickPos({x: 0, y: 0})
      setManualTiltAngle({x: 0, y: 0})
      onUpdate({x: 0, y: 0})
    },
    [onUpdate, onTap, onDoubleTap, onDoubleTapHoldChange]
  )

  return {
    stickPos,
    manualTiltAngle,
    isDoubleTapHolding,
    pointerHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: handleRelease,
      onPointerCancel: handleRelease
    }
  }
}
