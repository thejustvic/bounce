'use client'

import {useEffect, useRef} from 'react'

const TURNS = 26 // Кількість повних обертів суцільної спіралі
const SAMPLES_PER_TURN = 10 // Плавність кожного оберту
const TOTAL_POINTS = TURNS * SAMPLES_PER_TURN
const SEGMENTS = TOTAL_POINTS - 1

const PALETTE = [
  {r: 0, g: 87, b: 183}, // #0057b7
  {r: 46, g: 125, b: 50}, // #2e7d32
  {r: 255, g: 221, b: 0} // #fd0
]

function getCoilColor(ratio: number): string {
  const scaled = ratio * (PALETTE.length - 1)
  const idx = Math.min(Math.floor(scaled), PALETTE.length - 2)
  const localT = scaled - idx

  const c1 = PALETTE[idx]
  const c2 = PALETTE[idx + 1]

  const r = Math.round(c1.r + (c2.r - c1.r) * localT)
  const g = Math.round(c1.g + (c2.g - c1.g) * localT)
  const b = Math.round(c1.b + (c2.b - c1.b) * localT)

  return `rgb(${r}, ${g}, ${b})`
}

// Центральна вісь літери "B" із точним дотиком до лівого краю (x = 0)
function getSpinePoint(t: number): {
  x: number
  y: number
  nx: number
  ny: number
  wallTouch: number // 1 — у точці дотику до стіни, 0 — у польоті на дузі
} {
  if (t < 0.48) {
    const local = t / 0.48
    const theta = -Math.PI / 2 + local * Math.PI
    const rx = 44
    const ry = 18
    const x = Math.cos(theta) * rx
    const y = 32 + Math.sin(theta) * ry

    const dx = -Math.sin(theta) * rx
    const dy = Math.cos(theta) * ry
    const len = Math.hypot(dx, dy) || 1
    // Чим ближче до країв дуги (local = 0 або 1), тим ближче до стіни
    const wallTouch = Math.pow(Math.abs(local - 0.5) * 2, 3)
    return {x, y, nx: -dy / len, ny: dx / len, wallTouch}
  } else if (t < 0.52) {
    // Центральний дотик рівно по лінії x = 0
    return {
      x: 0,
      y: 50,
      nx: 0,
      ny: 1,
      wallTouch: 1
    }
  } else {
    const local = (t - 0.52) / 0.48
    const theta = -Math.PI / 2 + local * Math.PI
    const rx = 48
    const ry = 18
    const x = Math.cos(theta) * rx
    const y = 68 + Math.sin(theta) * ry

    const dx = -Math.sin(theta) * rx
    const dy = Math.cos(theta) * ry
    const len = Math.hypot(dx, dy) || 1
    const wallTouch = Math.pow(Math.abs(local - 0.5) * 2, 3)
    return {x, y, nx: -dy / len, ny: dx / len, wallTouch}
  }
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

export function SlinkyBAnimation() {
  const linesRef = useRef<(SVGLineElement | null)[]>([])

  useEffect(() => {
    let frameId: number
    const startTime = performance.now()
    const cycleDuration = 3800

    const animate = (now: number) => {
      const elapsed = (now - startTime) % cycleDuration
      const progress = elapsed / cycleDuration

      // Обчислюємо всі точки суцільного дроту спіралі на поточному кадрі
      const pts: {x: number; y: number}[] = new Array(TOTAL_POINTS)

      for (let p = 0; p < TOTAL_POINTS; p++) {
        // Позиція точки вздовж усієї довжини дроту (0 = верхній хвіст, 1 = нижній кінець)
        const wireRatio = p / (TOTAL_POINTS - 1)
        // Кут оберту спіралі в цій точці
        const spiralAngle = (p / SAMPLES_PER_TURN) * Math.PI * 2

        // Послідовна хвиля: чим ближче точка до переднього кінця (wireRatio -> 1), тим раніше вона стартує
        const frontIndex = 1 - wireRatio
        const stepDelay = frontIndex * 0.26
        const moveWindow = 0.19

        let currentT = 0
        let jumpArc = 0

        if (progress < 0.45) {
          // ФАЗА 1: Суцільна пружина витягується з верхньої бази і вимальовує літеру "B"
          const raw = (progress - stepDelay) / moveWindow
          const clamped = Math.max(0, Math.min(1, raw))
          const eased = easeInOutCubic(clamped)

          currentT = wireRatio * eased
          jumpArc = Math.sin(clamped * Math.PI) * 7
        } else if (progress < 0.55) {
          // Пауза на сформованій літері "B"
          currentT = wireRatio
          jumpArc = 0
        } else {
          // ФАЗА 2: Хвіст пружини послідовно підтягується вперед, змикаючи всю спіраль біля нижньої бази
          const closeProgress = progress - 0.55
          const raw = (closeProgress - stepDelay) / moveWindow
          const clamped = Math.max(0, Math.min(1, raw))
          const eased = easeInOutCubic(clamped)

          currentT = wireRatio + (1 - wireRatio) * eased
          jumpArc = Math.sin(clamped * Math.PI) * 7
        }

        const spine = getSpinePoint(currentT)

        // Біля стіни (wallTouch -> 1) виток стає плоским і паралельним до краю екрана
        const coilRadius = (9.5 + jumpArc * 0.25) * (1 - spine.wallTouch * 0.85)
        const radialOffset = Math.cos(spiralAngle) * coilRadius
        const depthOffset = Math.sin(spiralAngle) * 2.5 * (1 - spine.wallTouch)

        // Половина товщини дроту (1.5px), щоб кільця щільно торкалися лівого краю екрана без обрізання
        const edgePadding = 1.5
        const rawX =
          edgePadding +
          spine.x +
          spine.nx * radialOffset +
          depthOffset * 0.4 +
          jumpArc * 0.45

        // Жорсткий обмежувач лівої стіни: жодна точка дроту не зайде лівіше за край екрана
        const x = Math.max(edgePadding, rawX)
        const y = spine.y + spine.ny * radialOffset - jumpArc * 0.2

        pts[p] = {x, y}
      }

      // З'єднуємо сусідні точки в одну нерозривну лінію дроту
      for (let s = 0; s < SEGMENTS; s++) {
        const line = linesRef.current[s]
        if (!line) {
          continue
        }
        const p1 = pts[s]
        const p2 = pts[s + 1]
        line.setAttribute('x1', p1.x.toFixed(2))
        line.setAttribute('y1', p1.y.toFixed(2))
        line.setAttribute('x2', p2.x.toFixed(2))
        line.setAttribute('y2', p2.y.toFixed(2))
      }

      frameId = requestAnimationFrame(animate)
    }

    frameId = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frameId)
  }, [])

  return (
    <div
      aria-hidden="true"
      // Приклади розмірів:
      // Компактний: sm:h-32 sm:w-24
      // Середній: sm:h-44 sm:w-32
      // Великий (поточний): sm:h-56 sm:w-40
      // Гігантський (на пів екрана): sm:h-96 sm:w-72
      className="pointer-events-none absolute left-0 top-24 z-20 hidden select-none sm:block sm:top-28 sm:h-56 sm:w-40"
    >
      <svg
        viewBox="0 0 70 100"
        className="h-full w-full overflow-visible drop-shadow-[0_6px_16px_rgba(46,125,50,0.35)]"
      >
        {Array.from({length: SEGMENTS}).map((_, s) => {
          const ratio = s / (SEGMENTS - 1)
          return (
            <line
              key={s}
              ref={el => {
                linesRef.current[s] = el
              }}
              x1="6"
              y1="14"
              x2="6"
              y2="14"
              stroke={getCoilColor(ratio)}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          )
        })}
      </svg>
    </div>
  )
}
