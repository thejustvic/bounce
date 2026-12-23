import React, {useCallback, useRef, useState} from 'react'

export interface Vector2 {
  x: number
  y: number
}

interface Handlers {
  stickPos: Vector2
  manualTiltAngle: Vector2
  pointerHandlers: {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => void
  }
}

const SENSITIVITY = 0.8 // 1.0 — standard, 0.5 — half as slow

interface JoystickProps {
  label: string
  onUpdate: (v: Vector2) => void
  radius: number
}

export const useJoystickHandlers = ({
  label,
  onUpdate,
  radius
}: JoystickProps): Handlers => {
  const [manualTiltAngle, setManualTiltAngle] = useState<Vector2>({x: 0, y: 0})
  const [stickPos, setStickPos] = useState<Vector2>({x: 0, y: 0})

  const activePointerId = useRef<number | null>(null)
  const startPos = useRef<Vector2>({x: 0, y: 0})

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    // Ігноруємо другий палець, якщо цей джойстик уже захоплений
    if (activePointerId.current !== null) {
      return
    }

    // Захоплюємо вказівник: браузер миттєво віддає всі події руху цьому елементу
    e.currentTarget.setPointerCapture(e.pointerId)
    activePointerId.current = e.pointerId
    startPos.current = {x: e.clientX, y: e.clientY}
  }, [])

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== activePointerId.current) {
        return
      }

      let dx = e.clientX - startPos.current.x
      let dy = e.clientY - startPos.current.y

      const distance = Math.sqrt(dx * dx + dy * dy)
      if (distance > radius) {
        dx *= radius / distance
        dy *= radius / distance
      }

      setStickPos({x: dx, y: dy})
      setManualTiltAngle({x: dx * 0.5, y: -dy * 0.5})

      if (label === 'LOOK') {
        onUpdate({
          x: (dx / radius) * SENSITIVITY,
          y: (dy / radius) * SENSITIVITY
        })
      } else {
        onUpdate({
          x: dx / radius,
          y: -dy / radius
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

      activePointerId.current = null
      setStickPos({x: 0, y: 0})
      setManualTiltAngle({x: 0, y: 0})
      onUpdate({x: 0, y: 0})
    },
    [onUpdate]
  )

  return {
    stickPos,
    manualTiltAngle,
    pointerHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: handleRelease,
      onPointerCancel: handleRelease
    }
  }
}
