// oxlint-disable max-lines-per-function
import {useCoopStore} from '@/components/coop/coop-store'
import {useGlobalStore} from '@/components/global-provider/global-store'
import {Edges, RoundedBox, Text} from '@react-three/drei'
import {useFrame} from '@react-three/fiber'
import {observer} from 'mobx-react-lite'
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

const STORAGE_KEY = 'cat-tetromino-best-score'

interface CatTetrominoBoxProps {
  position?: [number, number, number]
  scale?: number
  seedKey?: string
  onActiveChange?: (value: boolean) => void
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

export const TetrominoBox = observer(function TetrominoBox({
  position = [0, 3.5, 0],
  scale = 0.65,
  seedKey = 'cat-tetromino-room',
  onActiveChange
}: CatTetrominoBoxProps) {
  const [globalState] = useGlobalStore()
  const [coopState, coopStore] = useCoopStore()

  const syncedGame = coopState.tetrominoGames[seedKey]

  // Коробка зайнята іншим гравцем у кімнаті
  const isLockedByOther = Boolean(
    syncedGame?.ownerId && syncedGame.ownerId !== coopStore.currentUserId
  )

  const countRef = useRef(1)
  const dropTimerRef = useRef(0)
  const lastSoundTimestampRef = useRef(0)

  const createCatId = () =>
    `cat-${countRef.current++}-${Math.random().toString(36).slice(2, 6)}`

  // 2. А для генератора фігур змішуємо seedKey + унікальний токен завантаження сторінки,
  // щоб при кожному перезавантаженні (F5) або RESET випадала нова послідовність:
  const rng = useMemo(() => {
    const sessionSalt =
      typeof window !== 'undefined' && window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : String(Math.random())
    return createSeededRandom(hashStringToSeed(`${seedKey}:${sessionSalt}`))
  }, [seedKey])

  const nextType = (): TetrominoType =>
    ALL_TYPES[Math.floor(rng() * ALL_TYPES.length)]

  const [isPaused, setIsPaused] = useState(true)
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

  const [board, setBoard] = useState<(string | null)[][]>(() =>
    Array.from({length: BOARD_HEIGHT}, () => Array(BOARD_WIDTH).fill(null))
  )

  const [placedCats, setPlacedCats] = useState<PlacedCat[]>([])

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

  const placedCatsRef = useRef(placedCats)
  placedCatsRef.current = placedCats

  useEffect(() => {
    if (!coopStore.state.isConnected) {
      return
    }

    coopStore.requestTetrominoState(seedKey)

    // Контрольний повторний запит через 600 мс, якщо канал Supabase ще прогрівався при вході
    const retryTimer = setTimeout(() => {
      if (!hasInitialSyncedRef.current) {
        coopStore.requestTetrominoState(seedKey)
      }
    }, 600)

    return () => clearTimeout(retryTimer)
  }, [coopState.isConnected, seedKey, coopStore])

  const hasInitialSyncedRef = useRef(false)

  // 1. Якщо ми НЕ активний гравець (спостерігаємо або коробка вільна, але на паузі) —
  // синхронізуємо локальний стан із даними, що прийшли по мережі від активного гравця
  useEffect(() => {
    if (!syncedGame) {
      return
    }
    // Приймаємо дані по мережі ТІЛЬКИ якщо коробкою зараз керує ІНШИЙ гравець
    // (або якщо це перше завантаження непустої дошки, коли ми зайшли в кімнату)
    const isControlledByOther =
      syncedGame.ownerId !== null &&
      syncedGame.ownerId !== coopStore.currentUserId

    const isRemoteGameOver =
      syncedGame.ownerId === null && syncedGame.isGameOver

    // інший гравець натиснув PLAY AGAIN / RESET після Game Over
    const isRemoteReset = isGameOver && !syncedGame.isGameOver

    const isInitialJoin =
      !hasInitialSyncedRef.current &&
      syncedGame.ownerId === null &&
      (syncedGame.placedCats.length > 0 || syncedGame.score > 0)

    if (
      !isControlledByOther &&
      !isInitialJoin &&
      !isRemoteGameOver &&
      !isRemoteReset
    ) {
      return
    }

    hasInitialSyncedRef.current = true

    const syncedCats = (syncedGame.placedCats ?? []) as PlacedCat[]
    setPlacedCats(syncedCats)
    setBoard(rebuildBoardFromCats(syncedCats))

    if (syncedGame.active) {
      setActive({
        id: syncedGame.active.id,
        type: syncedGame.active.type as TetrominoType,
        rotation: syncedGame.active.rotation as RotationIndex,
        pivotX: syncedGame.active.pivotX,
        pivotY: syncedGame.active.pivotY
      })
    }

    setNextPieceType(syncedGame.nextPieceType as TetrominoType)
    setScore(syncedGame.score)
    setBestScore(prev => Math.max(prev, syncedGame.bestScore))
    setSpeedMultiplier(syncedGame.speedMultiplier)
    setShowGhost(syncedGame.showGhost)
    setIsGameOver(syncedGame.isGameOver)

    // Якщо інший гравець зараз грає — локально ми в режимі спостерігача (isPaused = true)
    if (syncedGame.ownerId) {
      setIsPaused(true)
    }

    // Відтворюємо звуки дій активного гравця для глядачів
    if (
      syncedGame.soundEvent &&
      syncedGame.updatedAt > lastSoundTimestampRef.current
    ) {
      lastSoundTimestampRef.current = syncedGame.updatedAt
      if (syncedGame.soundEvent === 'drop') {
        catSound.playDrop()
      } else if (syncedGame.soundEvent === 'rotate') {
        catSound.playRotate()
      } else if (syncedGame.soundEvent === 'meow') {
        catSound.playMeow(syncedGame.meowLines ?? 1)
      }
    }
  }, [syncedGame, syncedGame?.updatedAt, coopStore.currentUserId, isGameOver])

  const activeRef = useRef(active)
  activeRef.current = active

  const boardRef = useRef(board)
  boardRef.current = board

  // Чи має поточний гравець активне керування коробкою (isActive === true)
  const isController = !isPaused && !isLockedByOther

  // Хелпер для відправки актуального знімка гри в кооп
  const broadcastSnapshot = (
    overrides?: Partial<{
      placedCats: PlacedCat[]
      active: typeof active
      nextPieceType: TetrominoType
      score: number
      bestScore: number
      speedMultiplier: number
      showGhost: boolean
      isPaused: boolean
      isGameOver: boolean
      soundEvent: 'drop' | 'rotate' | 'meow' | null
      meowLines: number
      releaseControl: boolean
      lastPressedKey?: string | null
    }>
  ) => {
    if (isLockedByOther) {
      return
    }
    coopStore.sendTetrominoState({
      seedKey,
      placedCats: overrides?.placedCats ?? placedCats,
      active: overrides?.active ?? activeRef.current,
      nextPieceType: overrides?.nextPieceType ?? nextPieceType,
      score: overrides?.score ?? score,
      bestScore: overrides?.bestScore ?? bestScore,
      speedMultiplier: overrides?.speedMultiplier ?? speedMultiplier,
      showGhost: overrides?.showGhost ?? showGhost,
      isPaused: overrides?.isPaused ?? isPaused,
      isGameOver: overrides?.isGameOver ?? isGameOver,
      soundEvent: overrides?.soundEvent ?? null,
      meowLines: overrides?.meowLines,
      releaseControl: overrides?.releaseControl,
      lastPressedKey: overrides?.lastPressedKey
    })
  }

  // Гравітація падіння котиків — працює ТІЛЬКИ у гравця з isActive === true
  useFrame((_, delta) => {
    if (!isController || globalState.is3DSceneLocked) {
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
        const nextActive = {...curr, pivotY: curr.pivotY - 1}
        setActive(nextActive)
        coopStore.sendTetrominoMove({seedKey, active: nextActive})
      } else {
        lockAndSpawnNext(curr, currentBoard)
      }
    }
  })

  // Слухач клавіші [P] — активує або ставить на паузу (якщо коробка не зайнята іншим)
  useEffect(() => {
    const onKeyDownPause = (e: KeyboardEvent) => {
      if (globalState.is3DSceneLocked || isLockedByOther) {
        return
      }
      if (e.code === 'KeyP') {
        e.preventDefault()
        togglePause()
      }
    }

    window.addEventListener('keydown', onKeyDownPause)
    return () => window.removeEventListener('keydown', onKeyDownPause)
  }, [globalState.is3DSceneLocked, isLockedByOther, isPaused])

  // Слухач ігрових клавіш (I / J / K / L / M) — активний ТІЛЬКИ коли isController === true
  useEffect(() => {
    if (!isController || globalState.is3DSceneLocked) {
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
  }, [isController, globalState.is3DSceneLocked, board])

  const lockAndSpawnNext = (
    curr: typeof active,
    currentBoard: (string | null)[][],
    pressedKey: string | null = null
  ) => {
    const nextBoard = currentBoard.map(row => [...row])
    const cells = getOccupiedCells(
      curr.type,
      curr.rotation,
      curr.pivotX,
      curr.pivotY
    )

    const newCat: PlacedCat = {
      id: curr.id,
      type: curr.type,
      rotation: curr.rotation,
      pivotX: curr.pivotX,
      pivotY: curr.pivotY,
      aliveCount: 4,
      cells
    }

    cells.forEach(([col, row]) => {
      if (row >= 0 && row < BOARD_HEIGHT && col >= 0 && col < BOARD_WIDTH) {
        nextBoard[row][col] = curr.id
      }
    })

    const fullRowIndices: number[] = []
    for (let r = 0; r < BOARD_HEIGHT; r++) {
      if (nextBoard[r].every(cell => cell !== null)) {
        fullRowIndices.push(r)
      }
    }

    let finalBoard = nextBoard
    let finalPlacedCats = [...placedCats, newCat]
    let finalScore = score
    let finalBestScore = bestScore
    let soundEvent: 'drop' | 'meow' = 'drop'

    if (fullRowIndices.length > 0) {
      const fullSet = new Set(fullRowIndices)

      const survivingRows = nextBoard.filter((_, r) => !fullSet.has(r))
      const emptyTopRows = Array.from({length: fullRowIndices.length}, () =>
        Array(BOARD_WIDTH).fill(null)
      )
      finalBoard = [...survivingRows, ...emptyTopRows]

      finalScore = score + fullRowIndices.length * 100
      if (finalScore > bestScore) {
        finalBestScore = finalScore
        localStorage.setItem(STORAGE_KEY, String(finalBestScore))
      }

      finalPlacedCats = [...placedCats, newCat]
        .map(cat => {
          const updatedCells: [number, number][] = cat.cells
            .filter(([, row]) => !fullSet.has(row))
            .map(([col, row]) => {
              const dropBy = fullRowIndices.filter(r => r < row).length
              return [col, row - dropBy]
            })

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
        .filter(cat => cat.aliveCount > 0)

      soundEvent = 'meow'
      catSound.playMeow(fullRowIndices.length)
    } else {
      catSound.playDrop()
    }

    setBoard(finalBoard)
    setPlacedCats(finalPlacedCats)
    setScore(finalScore)
    setBestScore(finalBestScore)

    const spawnType = nextPieceType
    const upcomingType = nextType()
    setNextPieceType(upcomingType)

    const spawnX = 5
    const spawnY = BOARD_HEIGHT - 1

    if (!isValidMove(finalBoard, spawnType, 0, 5, BOARD_HEIGHT - 2)) {
      setIsGameOver(true)
      setIsPaused(true)
      onActiveChange?.(false)
      broadcastSnapshot({
        placedCats: finalPlacedCats,
        nextPieceType: upcomingType,
        score: finalScore,
        bestScore: finalBestScore,
        isGameOver: true,
        isPaused: true,
        releaseControl: true,
        soundEvent,
        meowLines: fullRowIndices.length,
        lastPressedKey: pressedKey
      })
      return
    }

    if (!isValidMove(finalBoard, spawnType, 0, spawnX, spawnY)) {
      finalBoard = Array.from({length: BOARD_HEIGHT}, () =>
        Array(BOARD_WIDTH).fill(null)
      )
      finalPlacedCats = []
      finalScore = 0
      setBoard(finalBoard)
      setPlacedCats([])
      setScore(0)
    }

    const nextActive = {
      id: createCatId(),
      type: spawnType,
      rotation: 0 as RotationIndex,
      pivotX: spawnX,
      pivotY: spawnY
    }
    setActive(nextActive)

    broadcastSnapshot({
      placedCats: finalPlacedCats,
      active: nextActive,
      nextPieceType: upcomingType,
      score: finalScore,
      bestScore: finalBestScore,
      soundEvent,
      meowLines: fullRowIndices.length,
      lastPressedKey: pressedKey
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
    if (!isController || globalState.is3DSceneLocked) {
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
      const nextActive = {...curr, pivotX: curr.pivotX - 1}
      setActive(nextActive)
      coopStore.sendTetrominoMove({
        seedKey,
        active: nextActive,
        lastPressedKey: 'KeyJ'
      })
    }
  }

  const moveRight = () => {
    if (!isController || globalState.is3DSceneLocked) {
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
      const nextActive = {...curr, pivotX: curr.pivotX + 1}
      setActive(nextActive)
      coopStore.sendTetrominoMove({
        seedKey,
        active: nextActive,
        lastPressedKey: 'KeyL'
      })
    }
  }

  const moveDown = () => {
    if (!isController || globalState.is3DSceneLocked) {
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
      const nextActive = {...curr, pivotY: curr.pivotY - 1}
      setActive(nextActive)
      coopStore.sendTetrominoMove({
        seedKey,
        active: nextActive,
        lastPressedKey: 'KeyK'
      })
    }
  }

  const rotatePiece = () => {
    if (!isController || globalState.is3DSceneLocked) {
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
      const nextActive = {...curr, ...kicked}
      setActive(nextActive)
      catSound.playRotate()
      coopStore.sendTetrominoMove({
        seedKey,
        active: nextActive,
        soundEvent: 'rotate',
        lastPressedKey: 'KeyI'
      })
    }
  }

  const hardDrop = () => {
    if (!isController || globalState.is3DSceneLocked) {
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
    lockAndSpawnNext({...curr, pivotY: dropY}, currentBoard, 'KeyM')
  }

  const togglePause = () => {
    if (globalState.is3DSceneLocked || isLockedByOther) {
      return
    }
    if (isPaused && !coopStore.canClaimTetromino(seedKey)) {
      return
    }

    const nextPaused = !isPaused
    const nextIsActive = !nextPaused
    setIsPaused(nextPaused)
    onActiveChange?.(nextIsActive)

    broadcastSnapshot({
      placedCats: placedCatsRef.current,
      active: activeRef.current,
      isPaused: nextPaused,
      releaseControl: nextPaused,
      lastPressedKey: 'KeyP'
    })
  }

  const resetGame = () => {
    if (globalState.is3DSceneLocked || isLockedByOther) {
      return
    }
    if (!coopStore.canClaimTetromino(seedKey)) {
      return
    }

    const emptyBoard = Array.from({length: BOARD_HEIGHT}, () =>
      Array(BOARD_WIDTH).fill(null)
    )
    const freshNext = nextType()
    const freshActive = {
      id: createCatId(),
      type: nextType(),
      rotation: 0 as RotationIndex,
      pivotX: 5,
      pivotY: BOARD_HEIGHT - 1
    }

    setBoard(emptyBoard)
    setPlacedCats([])
    setScore(0)
    setIsPaused(false)
    setIsGameOver(false)
    setNextPieceType(freshNext)
    setActive(freshActive)
    onActiveChange?.(true)

    broadcastSnapshot({
      placedCats: [],
      active: freshActive,
      nextPieceType: freshNext,
      score: 0,
      isPaused: false,
      isGameOver: false,
      releaseControl: false
    })
  }

  const changeSpeed = () => {
    if (!isController || globalState.is3DSceneLocked) {
      return
    }
    const nextSpeed =
      speedMultiplier === 1 ? 1.5 : speedMultiplier === 1.5 ? 2 : 1
    setSpeedMultiplier(nextSpeed)
    broadcastSnapshot({speedMultiplier: nextSpeed})
  }

  const toggleGhost = () => {
    if (!isController || globalState.is3DSceneLocked) {
      return
    }
    const nextGhost = !showGhost
    setShowGhost(nextGhost)
    broadcastSnapshot({showGhost: nextGhost})
  }

  const effectivePaused = isLockedByOther
    ? Boolean(syncedGame?.isPaused)
    : isPaused

  const effectiveGameOver =
    syncedGame && syncedGame.ownerId !== coopStore.currentUserId
      ? Boolean(syncedGame.isGameOver)
      : isGameOver

  return (
    <group position={position} scale={scale}>
      {/* 1. Напівпрозора скляна коробка 10 x 20 x 1.2 */}
      <mesh position={[0, boxH / 2, 0]}>
        <boxGeometry args={[boxW, boxH, 1.3]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.07}
          depthWrite={false}
        />
        <Edges threshold={15} color="#ffffff" opacity={0.35} transparent />
      </mesh>

      {/* Індикатор над коробкою, коли грає інший гравець у коопі */}
      {isLockedByOther && syncedGame?.ownerName && (
        <Text
          raycast={() => null}
          position={[0, boxH + 0.85, 0]}
          fontSize={0.55}
          color="#CCF2D8"
          anchorX="center"
          anchorY="middle"
        >
          {`PLAYING: ${syncedGame.ownerName}`}
        </Text>
      )}

      {/* 2. М'яка підсвітка-платформа знизу коробки */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[boxW, 0.1, 1.5]} />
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
              isPlaced
              position={pivotToWorld(
                cat.type,
                cat.pivotX,
                cat.pivotY,
                cat.rotation
              )}
            />
          )
        }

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
        isPaused={effectivePaused}
        remotePressedKey={isLockedByOther ? syncedGame?.lastPressedKey : null}
        remotePressedTimestamp={
          isLockedByOther ? syncedGame?.updatedAt : undefined
        }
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
        disabled={isLockedByOther}
      />

      {/* Напівпрозорий котик-тінь (Ghost Piece) на дні стакана */}
      {showGhost && !effectivePaused && ghostPivotY !== active.pivotY && (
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
                color="blue"
                transparent
                opacity={0.15}
                wireframe
              />
            </mesh>
          ))}
        </group>
      )}

      {effectiveGameOver && (
        <group position={[0, (BOARD_HEIGHT * CELL_STEP) / 2, 0.9]}>
          <RoundedBox args={[7.2, 3.6, 0.4]} radius={0.28} smoothness={4}>
            <meshBasicMaterial
              color="#ffffff"
              transparent
              opacity={0.07}
              depthWrite={false}
            />
          </RoundedBox>

          <Text
            raycast={() => null}
            position={[+0, 0.75, 0.25]}
            fontSize={0.78}
            color="#F7D2D2"
            anchorX="center"
            anchorY="middle"
          >
            GAME OVER
          </Text>

          <Text
            raycast={() => null}
            position={[+0, -0.05, 0.25]}
            fontSize={0.38}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
          >
            {`SCORE: ${score}  •  BEST: ${bestScore}`}
          </Text>

          {!isLockedByOther && (
            <group
              position={[+0, -0.95, 0.25]}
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
                position={[+0, +0, 0.16]}
                fontSize={0.34}
                color="#1a1a24"
                anchorX="center"
                anchorY="middle"
              >
                ↺ PLAY AGAIN
              </Text>
            </group>
          )}
        </group>
      )}
    </group>
  )
})

function rebuildBoardFromCats(cats: PlacedCat[]): (string | null)[][] {
  const freshBoard: (string | null)[][] = Array.from(
    {length: BOARD_HEIGHT},
    () => Array(BOARD_WIDTH).fill(null)
  )
  for (const cat of cats) {
    for (const [col, row] of cat.cells) {
      if (row >= 0 && row < BOARD_HEIGHT && col >= 0 && col < BOARD_WIDTH) {
        freshBoard[row][col] = cat.id
      }
    }
  }
  return freshBoard
}
