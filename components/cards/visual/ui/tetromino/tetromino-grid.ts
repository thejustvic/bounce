export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'
export type RotationIndex = 0 | 1 | 2 | 3 // 0°, 90°, 180°, 270° (за годинниковою)

export const BOARD_WIDTH = 10
export const BOARD_HEIGHT = 20

// Крок клітинки 1.08 дає акуратний повітряний проміжок між котами!
export const CELL_STEP = 1.08

// Цілочисельні зміщення клітинок [dx, dy] відносно точки опори фігури (pivot)
const RAW_CELLS: Record<TetrominoType, [number, number][]> = {
  I: [
    [1, 0],
    [0, 0],
    [-1, 0],
    [-2, 0]
  ], // Голова (+1) -> хвіст (-2)
  O: [
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, -1]
  ], // За годинниковою від правого верхнього
  T: [
    [1, 0],
    [0, 1],
    [0, 0],
    [-1, 0]
  ], // Голова справа, спинка вгорі, хвіст зліва
  S: [
    [1, 1],
    [0, 1],
    [0, 0],
    [-1, 0]
  ], // Голова зверху справа, хвіст знизу зліва
  Z: [
    [1, 0],
    [0, 0],
    [0, 1],
    [-1, 1]
  ], // Голова знизу справа, хвіст зверху зліва
  J: [
    [1, 1],
    [1, 0],
    [0, 0],
    [-1, 0]
  ], // Голова зверху справа
  L: [
    [1, 0],
    [0, 0],
    [-1, 0],
    [-1, 1]
  ] // Хвіст загнутий вгору зліва
}

// Поворот цілочисельних координат клітинки на 90° за годинниковою стрілкою
function rotateGridCell(
  [x, y]: [number, number],
  rot: RotationIndex,
  type: TetrominoType
): [number, number] {
  if (type === 'O') {
    return [x, y]
  }

  // Для I-блока обертання навколо центру 4×4 (-0.5, -0.5)
  if (type === 'I') {
    let cx = x + 0.5
    let cy = y + 0.5
    for (let i = 0; i < rot; i++) {
      const nx = cy
      const ny = -cx
      cx = nx
      cy = ny
    }
    return [Math.round(cx - 0.5), Math.round(cy - 0.5)]
  }

  let rx = x
  let ry = y
  for (let i = 0; i < rot; i++) {
    const nx = ry
    const ny = -rx
    rx = nx
    ry = ny
  }
  return [rx, ry]
}

// 1. Повертає 4 абсолютні клітинки [col, row] на ігровому полі (для перевірки зіткнень і запису в стакан)
export function getOccupiedCells(
  type: TetrominoType,
  rotation: RotationIndex,
  pivotX: number,
  pivotY: number
): [number, number][] {
  return RAW_CELLS[type].map(([dx, dy]) => {
    const [rx, ry] = rotateGridCell([dx, dy], rotation, type)
    return [pivotX + rx, pivotY + ry]
  })
}

// 2. Переводить клітинку (col, row) у світові координати з урахуванням CELL_STEP
export function pivotToWorld(
  type: TetrominoType,
  pivotX: number,
  pivotY: number,
  rotation: RotationIndex = 0
): [number, number, number] {
  // Для I та O локальний центр моделі [0, 0] знаходиться рівно посередині між 4 клітинками,
  // тому середнє арифметичне дає ідеальну позицію для будь-якого повороту!
  if (type === 'I' || type === 'O') {
    const cells = getOccupiedCells(type, rotation, pivotX, pivotY)
    const avgCol = cells.reduce((sum, [c]) => sum + c, 0) / 4
    const avgRow = cells.reduce((sum, [, r]) => sum + r, 0) / 4
    return gridToWorld(avgCol, avgRow)
  }

  // Для T, S, Z, J, L локальний центр моделі [0, 0] збігається з опорною клітинкою pivot [0, 0]
  return gridToWorld(pivotX, pivotY)
}

// 2. Переводить клітинку (col, row) у світові координати з урахуванням CELL_STEP
export function gridToWorld(
  col: number,
  row: number
): [number, number, number] {
  const worldX = (col - BOARD_WIDTH / 2 + 0.5) * CELL_STEP
  const worldY = (row + 0.5) * CELL_STEP
  return [worldX, worldY, 0]
}

// board: двовимірний масив [row][col], де null = пусто, або { color, catId } = зайнято
export function isValidMove(
  board: (unknown | null)[][],
  type: TetrominoType,
  rotation: RotationIndex,
  pivotX: number,
  pivotY: number
): boolean {
  const cells = getOccupiedCells(type, rotation, pivotX, pivotY)

  return cells.every(([col, row]) => {
    // Вихід за межі стакана
    if (col < 0 || col >= BOARD_WIDTH || row < 0) {
      return false
    }
    // Вище стелі стакана клітинки можуть бути (коли фігура тільки з'являється)
    if (row >= BOARD_HEIGHT) {
      return true
    }
    // Перевірка на зіткнення з уже впалими котами
    return board[row][col] === null
  })
}

// Спроба повороту зі зсувом від стіни (Wall Kick)
// Wall Kicks з підскоком вгору [0, 1] та, щоб кіт не провалювався під підлогу при повороті!
export function tryRotateWithKick(
  board: (unknown | null)[][],
  type: TetrominoType,
  currentRot: RotationIndex,
  dir: 1 | -1,
  pivotX: number,
  pivotY: number
): {rotation: RotationIndex; pivotX: number; pivotY: number} | null {
  const nextRot = ((((currentRot + dir) % 4) + 4) % 4) as RotationIndex

  // Зсуви при повороті біля стін та дна (Wall Kicks):
  // (0,0) - на місці, (-1,0) і (1,0) - вбік, (0,1) і (0,2) - підскок вгору від підлоги
  const kicks = [
    {x: 0, y: 0},
    {x: -1, y: 0},
    {x: 1, y: 0},
    {x: 0, y: 1},
    {x: 0, y: 2},
    {x: -2, y: 0},
    {x: 2, y: 0}
  ]

  for (const k of kicks) {
    if (isValidMove(board, type, nextRot, pivotX + k.x, pivotY + k.y)) {
      return {rotation: nextRot, pivotX: pivotX + k.x, pivotY: pivotY + k.y}
    }
  }

  return null
}

// Розбиває вцілілі клітинки кота на зв'язані групи (по 1, 2 або 3 клітинки)
export function splitIntoConnectedParts(
  cells: [number, number][]
): [number, number][][] {
  const visited = new Set<number>()
  const parts: [number, number][][] = []

  for (let i = 0; i < cells.length; i++) {
    if (visited.has(i)) {
      continue
    }
    const group: [number, number][] = []
    const queue = [i]
    visited.add(i)

    while (queue.length > 0) {
      // oxlint-disable-next-line typescript/no-non-null-assertion
      const currIdx = queue.shift()!
      const [cx, cy] = cells[currIdx]
      group.push([cx, cy])

      for (let j = 0; j < cells.length; j++) {
        if (visited.has(j)) {
          continue
        }
        const [nx, ny] = cells[j]
        // Сусідні по горизонталі або вертикалі (манхеттенська відстань === 1)
        if (Math.abs(cx - nx) + Math.abs(cy - ny) === 1) {
          visited.add(j)
          queue.push(j)
        }
      }
    }

    if (group.length === 3) {
      // Знаходимо центральну (кутову) клітинку, яка сусідить з обома іншими
      const midIdx = group.findIndex(([ax, ay]) => {
        const neighbors = group.filter(
          ([bx, by]) => Math.abs(ax - bx) + Math.abs(ay - by) === 1
        )
        return neighbors.length === 2
      })
      if (midIdx !== -1) {
        const mid = group[midIdx]
        const ends = group.filter((_, idx) => idx !== midIdx)

        // Зберігаємо оригінальний порядок клітинок від голови до хвоста (за індексом у cells)!
        ends.sort((a, b) => {
          const idxA = cells.findIndex(([c, r]) => c === a[0] && r === a[1])
          const idxB = cells.findIndex(([c, r]) => c === b[0] && r === b[1])
          return idxA - idxB
        })

        parts.push([ends[0], mid, ends[1]])
        continue
      }
    }

    // І для груп з 2 клітинок так само зберігаємо порядок від голови до хвоста!
    group.sort((a, b) => {
      const idxA = cells.findIndex(([c, r]) => c === a[0] && r === a[1])
      const idxB = cells.findIndex(([c, r]) => c === b[0] && r === b[1])
      return idxA - idxB
    })
    parts.push(group)
  }

  return parts
}
