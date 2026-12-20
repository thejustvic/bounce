// oxlint-disable max-lines-per-function
import {useGlobalStore} from '@/components/global-provider/global-store'
import {Edges, RoundedBox, Text} from '@react-three/drei'
import {useFrame} from '@react-three/fiber'
import {useEffect, useMemo, useRef, useState} from 'react'
import {createSeededRandom, hashStringToSeed} from '../../utils/helpers'
import {catSound} from './cat-sound'
import {TetrominoCat} from './tetromino-cat'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  CELL_STEP,
  getOccupiedCells,
  gridToWorld,
  isValidMove,
  pivotToWorld,
  RotationIndex,
  splitIntoConnectedParts,
  TetrominoType,
  tryRotateWithKick
} from './tetromino-grid'
import {TetrominoSideControls} from './tetromino-side-controls'

const STORAGE_KEY = 'cat-tetris-best-score'

interface CatTetrisBoxProps {
  position?: [number, number, number]
  scale?: number
  seedKey?: string
}

interface PlacedCat {
  id: string
  type: TetrominoType
  rotation: RotationIndex
  pivotX: number
  pivotY: number
  aliveCount: number
  cells: [number, number][]
}

const ALL_TYPES: TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

const boxW = BOARD_WIDTH * CELL_STEP
const boxH = BOARD_HEIGHT * CELL_STEP

export function TetrominoBox({
  position = [0, 3.5, 0], // Зависає в повітрі на висоті 3.5 м
  scale = 0.65,
  seedKey = 'cat-tetris-room'
}: CatTetrisBoxProps) {
  const [globalState] = useGlobalStore()

  const countRef = useRef(1)
  const dropTimerRef = useRef(0)

  // 1. Виправлення дубліката ключа 'cat-3' у StrictMode:
  // Генеруємо ID зовні сеттера або через crypto.randomUUID() / префікс часу
  const createCatId = () =>
    `cat-${countRef.current++}-${Math.random().toString(36).slice(2, 6)}`

  // Детермінований генератор послідовності фігур (7-bag або випадковий з ваших хелперів)
  const rng = useMemo(
    () => createSeededRandom(hashStringToSeed(seedKey)),
    [seedKey]
  )
  const nextType = (): TetrominoType =>
    ALL_TYPES[Math.floor(rng() * ALL_TYPES.length)]

  const [isPaused, setIsPaused] = useState(true) // Старт на паузі, поки гравець не натисне PLAY
  const [showGhost, setShowGhost] = useState(true)
  const [speedMultiplier, setSpeedMultiplier] = useState(1)
  const [score, setScore] = useState(0)

  const [nextPieceType, setNextPieceType] = useState<TetrominoType>(() =>
    nextType()
  )
  const [isGameOver, setIsGameOver] = useState(false)
  const [bestScore, setBestScore] = useState<number>(() => {
    if (typeof window === 'undefined') {
      return 0
    }
    return Number(localStorage.getItem(STORAGE_KEY) || 0)
  })

  // Ігровий стакан 20x10 (null = порожньо, string = id кота)
  const [board, setBoard] = useState<(string | null)[][]>(() =>
    Array.from({length: BOARD_HEIGHT}, () => Array(BOARD_WIDTH).fill(null))
  )

  // Вже приземлені котики
  const [placedCats, setPlacedCats] = useState<PlacedCat[]>([])

  // Активний котик, який зараз падає з неба
  const [active, setActive] = useState<{
    id: string
    type: TetrominoType
    rotation: RotationIndex
    pivotX: number
    pivotY: number
  }>(() => ({
    id: 'cat-0',
    type: nextType(),
    rotation: 0,
    pivotX: 5,
    pivotY: BOARD_HEIGHT - 1
  }))

  // Зберігаємо актуальні посилання на стан, щоб уникнути застарілих замикань і подвійних викликів у StrictMode
  const activeRef = useRef(active)
  activeRef.current = active

  const boardRef = useRef(board)
  boardRef.current = board

  // Гравітація падіння котиків з неба (1 клітинка кожні 1.5 с)
  useFrame((_, delta) => {
    if (isPaused || globalState.is3DSceneLocked) {
      return
    }

    dropTimerRef.current += delta * speedMultiplier
    if (dropTimerRef.current >= 1.5) {
      dropTimerRef.current = 0
      const curr = activeRef.current
      const currentBoard = boardRef.current

      if (
        isValidMove(
          currentBoard,
          curr.type,
          curr.rotation,
          curr.pivotX,
          curr.pivotY - 1
        )
      ) {
        setActive({...curr, pivotY: curr.pivotY - 1})
      } else {
        lockAndSpawnNext(curr, currentBoard)
      }
    }
  })

  // Слухач клавіші [P] — працює ЗАВЖДИ (коли 3D-сцена не заблокована)
  useEffect(() => {
    const onKeyDownPause = (e: KeyboardEvent) => {
      if (globalState.is3DSceneLocked) {
        return
      }
      if (e.code === 'KeyP') {
        e.preventDefault()
        togglePause()
      }
    }

    window.addEventListener('keydown', onKeyDownPause)
    return () => window.removeEventListener('keydown', onKeyDownPause)
  }, [globalState.is3DSceneLocked])

  // Слухач ігрових клавіш (I / J / K / L / M) — активний тільки під час гри
  useEffect(() => {
    if (isPaused || globalState.is3DSceneLocked) {
      return
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyJ') {
        e.preventDefault()
        moveLeft()
      }
      if (e.code === 'KeyL') {
        e.preventDefault()
        moveRight()
      }
      if (e.code === 'KeyK') {
        e.preventDefault()
        moveDown()
      }
      if (e.code === 'KeyI') {
        e.preventDefault()
        rotatePiece()
      }
      if (e.code === 'KeyM') {
        e.preventDefault()
        hardDrop()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isPaused, globalState.is3DSceneLocked, board])

  const lockAndSpawnNext = (
    curr: typeof active,
    currentBoard: (string | null)[][]
  ) => {
    const nextBoard = currentBoard.map(row => [...row])
    const cells = getOccupiedCells(
      curr.type,
      curr.rotation,
      curr.pivotX,
      curr.pivotY
    )

    // 1. Формуємо запис про щойно приземленого кота
    const newCat: PlacedCat = {
      id: curr.id,
      type: curr.type,
      rotation: curr.rotation,
      pivotX: curr.pivotX,
      pivotY: curr.pivotY,
      aliveCount: 4,
      cells // Зберігаємо масив його 4 клітинок [col, row]
    }

    // Записуємо клітинки в стакан
    cells.forEach(([col, row]) => {
      if (row >= 0 && row < BOARD_HEIGHT && col >= 0 && col < BOARD_WIDTH) {
        nextBoard[row][col] = curr.id
      }
    })

    // 2. Перевіряємо повністю заповнені рядки
    const fullRowIndices: number[] = []
    for (let r = 0; r < BOARD_HEIGHT; r++) {
      if (nextBoard[r].every(cell => cell !== null)) {
        fullRowIndices.push(r)
      }
    }

    if (fullRowIndices.length > 0) {
      const fullSet = new Set(fullRowIndices)

      const survivingRows = nextBoard.filter((_, r) => !fullSet.has(r))
      const emptyTopRows = Array.from({length: fullRowIndices.length}, () =>
        Array(BOARD_WIDTH).fill(null)
      )
      setBoard([...survivingRows, ...emptyTopRows])
      setScore(prev => {
        const updated = prev + fullRowIndices.length * 100
        if (updated > bestScore) {
          setBestScore(updated)
          localStorage.setItem(STORAGE_KEY, String(updated))
        }
        return updated
      })

      // 3. Оновлюємо кожного кота на полі без перекручування скелета:
      setPlacedCats(prev =>
        [...prev, newCat]
          .map(cat => {
            // Залишаємо тільки ті клітинки кота, які НЕ потрапили у згорілі рядки,
            // та опускаємо їх вниз на кількість згорілих рядків під ними
            const updatedCells: [number, number][] = cat.cells
              .filter(([, row]) => !fullSet.has(row))
              .map(([col, row]) => {
                const dropBy = fullRowIndices.filter(r => r < row).length
                return [col, row - dropBy]
              })

            // Рахуємо, скільки згорілих рядків було НИЖЧЕ найнижчої клітинки цього кота
            // (або в межах його висоти) — на стільки рядків вниз зсунулася вся фігура!
            const oldMinRow = Math.min(...cat.cells.map(([, r]) => r))
            const clearedBelowOrAt = fullRowIndices.filter(
              r => r <= oldMinRow
            ).length

            return {
              ...cat,
              cells: updatedCells,
              aliveCount: updatedCells.length,
              pivotY: cat.pivotY - clearedBelowOrAt
            }
          })
          // Видаляємо котів, у яких не залишилося жодної клітинки (aliveCount === 0)
          .filter(cat => cat.aliveCount > 0)
      )
      catSound.playMeow(fullRowIndices.length)
    } else {
      setBoard(nextBoard)
      setPlacedCats(prev => [...prev, newCat])
      catSound.playDrop()
    }

    // Спавн наступного котика з унікальним ID
    const spawnType = nextPieceType
    setNextPieceType(nextType()) // Одразу готуємо наступного для вікна NEXT

    const spawnX = 5
    const spawnY = BOARD_HEIGHT - 1

    if (!isValidMove(nextBoard, spawnType, 0, 5, BOARD_HEIGHT - 2)) {
      setIsGameOver(true)
      setIsPaused(true)
      return
    }

    if (!isValidMove(nextBoard, spawnType, 0, spawnX, spawnY)) {
      setBoard(
        Array.from({length: BOARD_HEIGHT}, () => Array(BOARD_WIDTH).fill(null))
      )
      setPlacedCats([])
      setScore(0)
    }

    setActive({
      id: createCatId(),
      type: spawnType,
      rotation: 0,
      pivotX: spawnX,
      pivotY: spawnY
    })
  }

  const ghostPivotY = useMemo(() => {
    let gy = active.pivotY
    while (
      isValidMove(board, active.type, active.rotation, active.pivotX, gy - 1)
    ) {
      gy--
    }
    return gy
  }, [board, active])

  const moveLeft = () => {
    if (isPaused || globalState.is3DSceneLocked) {
      return
    }
    const curr = activeRef.current
    if (
      isValidMove(
        boardRef.current,
        curr.type,
        curr.rotation,
        curr.pivotX - 1,
        curr.pivotY
      )
    ) {
      setActive({...curr, pivotX: curr.pivotX - 1})
    }
  }

  const moveRight = () => {
    if (isPaused || globalState.is3DSceneLocked) {
      return
    }
    const curr = activeRef.current
    if (
      isValidMove(
        boardRef.current,
        curr.type,
        curr.rotation,
        curr.pivotX + 1,
        curr.pivotY
      )
    ) {
      setActive({...curr, pivotX: curr.pivotX + 1})
    }
  }

  const moveDown = () => {
    if (isPaused || globalState.is3DSceneLocked) {
      return
    }
    const curr = activeRef.current
    if (
      isValidMove(
        boardRef.current,
        curr.type,
        curr.rotation,
        curr.pivotX,
        curr.pivotY - 1
      )
    ) {
      dropTimerRef.current = 0
      setActive({...curr, pivotY: curr.pivotY - 1})
    }
  }

  const rotatePiece = () => {
    if (isPaused || globalState.is3DSceneLocked) {
      return
    }
    const curr = activeRef.current
    const kicked = tryRotateWithKick(
      boardRef.current,
      curr.type,
      curr.rotation,
      1,
      curr.pivotX,
      curr.pivotY
    )
    if (kicked) {
      setActive({...curr, ...kicked})
      catSound.playRotate()
    }
  }

  const hardDrop = () => {
    if (isPaused || globalState.is3DSceneLocked) {
      return
    }
    const curr = activeRef.current
    const currentBoard = boardRef.current
    let dropY = curr.pivotY
    while (
      isValidMove(
        currentBoard,
        curr.type,
        curr.rotation,
        curr.pivotX,
        dropY - 1
      )
    ) {
      dropY--
    }
    lockAndSpawnNext({...curr, pivotY: dropY}, currentBoard)
  }

  const togglePause = () => {
    if (globalState.is3DSceneLocked) {
      return
    }
    setIsPaused(prev => {
      const nextPaused = !prev
      // onActiveChange?.(!nextPaused) // Повідомляємо сцену, чи активне керування тетрісом
      return nextPaused
    })
  }

  const resetGame = () => {
    if (globalState.is3DSceneLocked) {
      return
    }
    setBoard(
      Array.from({length: BOARD_HEIGHT}, () => Array(BOARD_WIDTH).fill(null))
    )
    setPlacedCats([])
    setScore(0)
    setIsPaused(false)
    setIsGameOver(false)
    setNextPieceType(nextType()) // Одразу готуємо наступного для вікна NEXT
  }

  const changeSpeed = () => {
    if (globalState.is3DSceneLocked) {
      return
    }
    setSpeedMultiplier(s => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))
  }

  const toggleGhost = () => {
    if (globalState.is3DSceneLocked) {
      return
    }
    setShowGhost(v => !v)
  }

  return (
    <group position={position} scale={scale}>
      {/* 1. Ледь помітна напівпрозора скляна коробка 10 x 20 x 1.2 */}
      <mesh position={[0, boxH / 2, 0]}>
        <boxGeometry args={[boxW, boxH, 1.3]} />
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={0.08}
          roughness={0.15}
          metalness={0.05}
          depthWrite={false}
        />
        {/* Тонкий світлий контур граней коробки */}
        <Edges threshold={15} color="#ffffff" opacity={0.35} transparent />
      </mesh>

      {/* 2. М'яка підсвітка-платформа знизу коробки (щоб вона не виглядала відірваною) */}
      <mesh position={[0, -0.05, 0]}>
        <boxGeometry args={[boxW + 0.3, 0.1, 1.5]} />
        <meshStandardMaterial color="#ffffff" transparent opacity={0.22} />
      </mesh>

      {/* 3. Активний котик, який летить зверху */}
      <TetrominoCat
        key={active.id}
        type={active.type}
        rotationIndex={active.rotation}
        position={pivotToWorld(
          active.type,
          active.pivotX,
          active.pivotY,
          active.rotation
        )}
      />

      {/* 4. Усі приземлені котики в коробці */}
      {placedCats.map(cat => {
        if (cat.cells.length === 4) {
          return (
            <TetrominoCat
              key={cat.id}
              type={cat.type}
              rotationIndex={cat.rotation}
              position={pivotToWorld(
                cat.type,
                cat.pivotX,
                cat.pivotY,
                cat.rotation
              )}
            />
          )
        }

        // Розбиваємо вцілілі клітинки на зв'язані шматочки (2 клітинки залишаться одним котиком "голова+хвіст"!)
        return splitIntoConnectedParts(cat.cells).map((part, pIdx) => (
          <TetrominoCat
            key={`${cat.id}-part-${pIdx}`}
            type={cat.type}
            partCells={part}
            position={[0, 0, 0]}
          />
        ))
      })}

      {/* Бічна панель 3D-кнопок на грані коробки */}
      <TetrominoSideControls
        isPaused={isPaused}
        showGhost={showGhost}
        onToggleGhost={toggleGhost}
        speedMultiplier={speedMultiplier}
        onCycleSpeed={changeSpeed}
        onReset={resetGame}
        score={score}
        onMoveLeft={moveLeft}
        onMoveRight={moveRight}
        onMoveDown={moveDown}
        onRotate={rotatePiece}
        onHardDrop={hardDrop}
        onTogglePause={togglePause}
        nextType={nextPieceType}
        bestScore={bestScore}
      />

      {/* Напівпрозорий котик-тінь (Ghost Piece) на дні стакана */}
      {showGhost && !isPaused && ghostPivotY !== active.pivotY && (
        <group>
          {getOccupiedCells(
            active.type,
            active.rotation,
            active.pivotX,
            ghostPivotY
          ).map(([col, row], idx) => (
            <mesh key={idx} position={gridToWorld(col, row)}>
              <boxGeometry args={[0.96, 0.96, 0.96]} />
              <meshBasicMaterial
                // color="#7CE8FF"
                color="blue"
                transparent
                // opacity={0.45}
                opacity={0.5}
                wireframe
              />
            </mesh>
          ))}
        </group>
      )}

      {isGameOver && (
        <group position={[0, (BOARD_HEIGHT * CELL_STEP) / 2, 0.9]}>
          <RoundedBox args={[7.2, 3.6, 0.4]} radius={0.28} smoothness={4}>
            <meshPhysicalMaterial
              color="#1a1a24"
              transparent
              opacity={0.82}
              roughness={0.25}
            />
          </RoundedBox>

          <Text
            raycast={() => null}
            position={[0, 0.75, 0.25]}
            fontSize={0.78}
            color="#F7D2D2"
            anchorX="center"
            anchorY="middle"
          >
            GAME OVER
          </Text>

          <Text
            raycast={() => null}
            position={[0, -0.05, 0.25]}
            fontSize={0.38}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            {`SCORE: ${score}  •  BEST: ${bestScore}`}
          </Text>

          <group
            position={[0, -0.95, 0.25]}
            onClick={e => {
              e.stopPropagation()
              resetGame()
            }}
          >
            <RoundedBox args={[3.4, 0.85, 0.25]} radius={0.18}>
              <meshStandardMaterial color="#CCF2D8" />
            </RoundedBox>
            <Text
              raycast={() => null}
              position={[0, 0, 0.16]}
              fontSize={0.34}
              color="#1a1a24"
              anchorX="center"
              anchorY="middle"
            >
              ↺ PLAY AGAIN
            </Text>
          </group>
        </group>
      )}
    </group>
  )
}
