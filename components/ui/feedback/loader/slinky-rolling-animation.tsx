'use client'

import {useEffect, useRef} from 'react'

const TURNS = 36
const SAMPLES_PER_TURN = 18
const TOTAL_POINTS = TURNS * SAMPLES_PER_TURN
const SEGMENTS = TOTAL_POINTS - 1

const PALETTE = [
  {r: 0, g: 87, b: 183}, // #0057b7
  {r: 46, g: 125, b: 50}, // #2e7d32
  {r: 255, g: 221, b: 0} // #fd0
]

function getCoilColor(ratio: number, shade = 1): string {
  const scaled = ratio * (PALETTE.length - 1)
  const idx = Math.min(Math.floor(scaled), PALETTE.length - 2)
  const localT = scaled - idx

  const c1 = PALETTE[idx]
  const c2 = PALETTE[idx + 1]

  const r = Math.min(255, Math.round((c1.r + (c2.r - c1.r) * localT) * shade))
  const g = Math.min(255, Math.round((c1.g + (c2.g - c1.g) * localT) * shade))
  const b = Math.min(255, Math.round((c1.b + (c2.b - c1.b) * localT) * shade))

  return `rgb(${r}, ${g}, ${b})`
}

const SEGMENT_COLORS = Array.from({length: SEGMENTS}, (_, s) => {
  const ratio = s / (SEGMENTS - 1)
  const angle = (s / SAMPLES_PER_TURN) * Math.PI * 2
  const shade = 0.95 + Math.sin(angle) * 0.12
  return getCoilColor(ratio, shade)
})

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

export interface SlinkyRollingAnimationProps {
  /** Фіксований множник швидкості (використовується, якщо не передано progress) */
  speed?: number
  /** Прогрес завантаження від 0 до 100 — автоматично прискорює рух від minSpeed до maxSpeed */
  progress?: number
  /** Швидкість на старті завантаження при progress = 0 (за замовчуванням 0.6) */
  minSpeed?: number
  /** Максимальна швидкість при progress = 100 (за замовчуванням 2.4) */
  maxSpeed?: number
  /** Базова тривалість одного кроку в мс (за замовчуванням 1800 мс) */
  stepDuration?: number
  /** Тривалість паузи між кроками від 0 до 0.45 (за замовчуванням 0.05) */
  pauseRatio?: number
  /** Напрямок перекочування: вправо або вліво */
  direction?: 'right' | 'left'
  /** Класи для керування розмірами та позиціонуванням контейнера */
  className?: string
}

export function SlinkyRollingAnimation({
  speed = 1,
  progress,
  minSpeed = 0.6,
  maxSpeed = 2.4,
  stepDuration = 1800,
  pauseRatio = 0.05,
  direction = 'right',
  className = 'h-44 w-48'
}: SlinkyRollingAnimationProps) {
  const linesRef = useRef<(SVGLineElement | null)[]>([])
  const shadowRef = useRef<SVGEllipseElement | null>(null)

  const configRef = useRef({
    speed,
    progress,
    minSpeed,
    maxSpeed,
    stepDuration,
    pauseRatio
  })
  configRef.current = {
    speed,
    progress,
    minSpeed,
    maxSpeed,
    stepDuration,
    pauseRatio
  }

  useEffect(() => {
    let frameId: number
    let lastTime = performance.now()
    let accumulatedProgress = 0
    let smoothedSpeed =
      typeof configRef.current.progress === 'number'
        ? configRef.current.minSpeed
        : configRef.current.speed

    const animate = (now: number) => {
      const dt = Math.min(now - lastTime, 100) // Захист від стрибків при перемиканні вкладок
      lastTime = now

      const {
        speed: baseSpeed,
        progress: loadProgress,
        minSpeed: minS,
        maxSpeed: maxS,
        stepDuration: currentStepDuration,
        pauseRatio: currentPause
      } = configRef.current

      // Обчислюємо цільову швидкість: або з прогресу завантаження, або з фіксованого speed
      let targetSpeed = baseSpeed
      if (typeof loadProgress === 'number') {
        const clampedLoad = Math.max(0, Math.min(100, loadProgress)) / 100
        // Легке прискорення під кінець завантаження
        targetSpeed = minS + (maxS - minS) * Math.pow(clampedLoad, 1.2)
      }

      // Плавна інерція швидкості (lerp), щоб розгін був природним без ривків
      smoothedSpeed += (targetSpeed - smoothedSpeed) * 0.08

      const fullCycleMs =
        (currentStepDuration * 2) / Math.max(0.05, smoothedSpeed)
      accumulatedProgress = (accumulatedProgress + dt / fullCycleMs) % 1
      const animProgress = accumulatedProgress

      const pts: {x: number; y: number; zOrder: number}[] = new Array(
        TOTAL_POINTS
      )

      const floorY = 78
      const stepSpan = 34
      const stackHeight = 14
      const coilRadiusX = 14.5
      const coilRadiusY = 4.2

      const isStep1 = animProgress < 0.5
      const phaseProgress = isStep1
        ? animProgress * 2
        : (animProgress - 0.5) * 2

      const smoothProgress =
        (isStep1
          ? easeInOutCubic(phaseProgress)
          : 1 + easeInOutCubic(phaseProgress)) * 0.5
      const cameraOffset = smoothProgress * (stepSpan * 2)

      const startPadX = isStep1 ? 26 : 26 + stepSpan
      const endPadX = startPadX + stepSpan
      const midX = (startPadX + endPadX) / 2
      const archRadiusX = stepSpan / 2
      const archRadiusY = 36

      const clampedPause = Math.max(0, Math.min(0.45, currentPause))
      const moveWindow = 0.45
      const maxDelay = Math.max(0.05, 1 - moveWindow - clampedPause)

      for (let p = 0; p < TOTAL_POINTS; p++) {
        const wireRatio = p / (TOTAL_POINTS - 1)
        const spiralAngle = (p / SAMPLES_PER_TURN) * Math.PI * 2

        const order = isStep1 ? wireRatio : 1 - wireRatio
        const delay = order * maxDelay

        const rawT = (phaseProgress - delay) / moveWindow
        const clampedT = Math.max(0, Math.min(1, rawT))
        const easedT = easeInOutCubic(clampedT)

        const arcAngle = easedT * Math.PI

        const baseLock =
          clampedT === 0 ? startPadX : clampedT === 1 ? endPadX : null
        const rawCenterX =
          baseLock !== null ? baseLock : midX - Math.cos(arcAngle) * archRadiusX

        const centerX = rawCenterX - cameraOffset
        let centerY = floorY - Math.sin(arcAngle) * archRadiusY

        const startHeight = (1 - order) * stackHeight
        const endHeight = order * stackHeight
        const currentStackHeight =
          startHeight * (1 - easedT) + endHeight * easedT

        centerY -= currentStackHeight * Math.abs(Math.cos(arcAngle))

        const ringTilt = isStep1 ? arcAngle : Math.PI + arcAngle

        const localX = Math.cos(spiralAngle) * coilRadiusX
        const localZ = Math.sin(spiralAngle) * coilRadiusY

        const rotatedX =
          localX * Math.cos(ringTilt) - localZ * Math.sin(ringTilt)
        const rotatedY =
          localX * Math.sin(ringTilt) + localZ * Math.cos(ringTilt)

        const frontFace = Math.sin(spiralAngle) * Math.cos(ringTilt)
        const zOrder = -centerY + frontFace * 2

        pts[p] = {
          x: centerX + rotatedX,
          y: centerY + rotatedY,
          zOrder
        }
      }

      const drawList = new Array<{s: number; z: number}>(SEGMENTS)
      for (let s = 0; s < SEGMENTS; s++) {
        drawList[s] = {
          s,
          z: (pts[s].zOrder + pts[s + 1].zOrder) * 0.5
        }
      }
      drawList.sort((a, b) => a.z - b.z)

      if (shadowRef.current) {
        const wave = Math.sin(phaseProgress * Math.PI)
        shadowRef.current.setAttribute('rx', (30 + wave * 6).toFixed(1))
        shadowRef.current.setAttribute(
          'opacity',
          (0.14 - wave * 0.04).toFixed(2)
        )
      }

      for (let i = 0; i < SEGMENTS; i++) {
        const line = linesRef.current[i]
        if (!line) {
          continue
        }
        const segIdx = drawList[i].s
        const p1 = pts[segIdx]
        const p2 = pts[segIdx + 1]

        line.setAttribute('x1', p1.x.toFixed(2))
        line.setAttribute('y1', p1.y.toFixed(2))
        line.setAttribute('x2', p2.x.toFixed(2))
        line.setAttribute('y2', p2.y.toFixed(2))
        line.setAttribute('stroke', SEGMENT_COLORS[segIdx])
      }

      frameId = requestAnimationFrame(animate)
    }

    frameId = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frameId)
  }, [])

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <svg
        viewBox="0 0 100 100"
        className="h-full w-full overflow-visible drop-shadow-[0_8px_16px_rgba(46,125,50,0.35)]"
      >
        <g
          transform={
            direction === 'left' ? 'translate(86, 0) scale(-1, 1)' : undefined
          }
        >
          <ellipse
            ref={shadowRef}
            cx="43"
            cy="82"
            rx="30"
            ry="4"
            fill="#0057b7"
            opacity="0.14"
          />

          {Array.from({length: SEGMENTS}).map((_, i) => (
            <line
              key={i}
              ref={el => {
                linesRef.current[i] = el
              }}
              x1="26"
              y1="78"
              x2="26"
              y2="78"
              stroke={SEGMENT_COLORS[i]}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          ))}
        </g>
      </svg>
    </div>
  )
}
