import {useGlobalStore} from '@/components/global-provider/global-store'
import {useBoolean} from '@/hooks/use-boolean'
import {RoundedBox, Text} from '@react-three/drei'
import {observer} from 'mobx-react-lite'

import {TetrominoCat} from './tetromino-cat'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  CELL_STEP,
  TetrominoType
} from './tetromino-grid'

interface SideButtonProps {
  position: [number, number, number]
  label: string
  active?: boolean
  accentColor?: string
  onClick: () => void
}

function SideButton3D({
  position,
  label,
  active = false,
  accentColor = '#CBEFF7',
  onClick
}: SideButtonProps) {
  const hovered = useBoolean(false)

  return (
    <group
      position={position}
      onClick={e => {
        e.stopPropagation()
        onClick()
      }}
      onPointerOver={e => {
        e.stopPropagation()
        hovered.turnOn()
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        hovered.turnOff()
        document.body.style.cursor = 'auto'
      }}
    >
      {/* Напівпрозора капсула-кнопка у стилі самої коробки */}
      <RoundedBox args={[2.4, 0.85, 0.35]} radius={0.18} smoothness={4}>
        <meshPhysicalMaterial
          color={active ? accentColor : '#ffffff'}
          transparent
          opacity={hovered.value ? 0.38 : active ? 0.28 : 0.12}
          roughness={0.2}
          emissive={active || hovered.value ? accentColor : '#000000'}
          emissiveIntensity={hovered.value ? 0.35 : active ? 0.2 : 0}
        />
      </RoundedBox>

      {/* Текст на кнопці */}
      <Text
        raycast={() => null}
        position={[0, 0, 0.2]}
        fontSize={0.32}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        {label}
      </Text>
    </group>
  )
}

interface TetrisSideControlsProps {
  isPaused: boolean
  onTogglePause: () => void
  showGhost: boolean
  onToggleGhost: () => void
  speedMultiplier: number
  onCycleSpeed: () => void
  onReset: () => void
  score: number

  // Нові колбеки для кнопок-стрілок:
  onMoveLeft: () => void
  onMoveRight: () => void
  onMoveDown: () => void
  onRotate: () => void
  onHardDrop: () => void

  nextType: TetrominoType
  bestScore: number
}

export const TetrominoSideControls = observer(
  ({
    isPaused,
    onTogglePause,
    showGhost,
    onToggleGhost,
    speedMultiplier,
    onCycleSpeed,
    onReset,
    score,
    onMoveLeft,
    onMoveRight,
    onMoveDown,
    onRotate,
    onHardDrop,
    nextType,
    bestScore
  }: TetrisSideControlsProps) => {
    const [globalState] = useGlobalStore()
    const onPause = isPaused || globalState.is3DSceneLocked
    // Розміщуємо панель праворуч від прозорої коробки (+1.6 м від правої стінки)
    const panelX = (BOARD_WIDTH * CELL_STEP) / 2 + 1.65
    const topY = BOARD_HEIGHT - 15

    return (
      <group position={[panelX, 0, 0]}>
        <group position={[0, topY + 8, 0]}>
          <Text
            raycast={() => null}
            position={[0, 0.95, 0]}
            fontSize={0.32}
            color="#CBEFF7"
            anchorX="center"
            anchorY="middle"
          >
            NEXT
          </Text>

          <RoundedBox args={[2.4, 1.45, 0.35]} radius={0.18} smoothness={4}>
            <meshPhysicalMaterial
              color="#ffffff"
              transparent
              opacity={0.1}
              roughness={0.2}
            />
          </RoundedBox>

          {/* Зменшений живий котик наступної фігури */}
          <group position={[nextType === 'I' ? 0 : 0, -0.1, 0.35]} scale={0.44}>
            <TetrominoCat type={nextType} rotationIndex={0} />
          </group>
        </group>

        {/* Хрестовина клавіш над меню (P = вгору/поворот, L = вліво, ; = вниз, " = вправо) */}
        <group position={[0, topY + 5, 0]}>
          <KeyCap3D
            position={[0, 0.85, 0]}
            keyLabel="I"
            arrowLabel="↻"
            onPress={onRotate}
          />
          <KeyCap3D
            position={[-0.85, 0, 0]}
            keyLabel="J"
            arrowLabel="⬅"
            onPress={onMoveLeft}
          />
          <KeyCap3D
            position={[0, 0, 0]}
            keyLabel="K"
            arrowLabel="⬇"
            onPress={onMoveDown}
          />
          <KeyCap3D
            position={[0.85, 0, 0]}
            keyLabel="L"
            arrowLabel="➡"
            onPress={onMoveRight}
          />
        </group>

        <group position={[0, topY + 3.5, 0]}>
          <SideButton3D
            position={[0, -0.9, 0]}
            label="[M]  DROP ⤓"
            accentColor="#E8D5F5"
            onClick={onHardDrop}
          />
        </group>

        {/* Лічильник очок + Рекорд */}
        <Text
          raycast={() => null}
          position={[0, topY + 0.95, 0]}
          fontSize={0.36}
          color="#ffffff"
          anchorX="center"
          anchorY="middle"
        >
          {`SCORE: ${score}`}
        </Text>
        <Text
          raycast={() => null}
          position={[0, topY + 0.52, 0]}
          fontSize={0.25}
          color="#FAF0C8"
          anchorX="center"
          anchorY="middle"
        >
          {`BEST: ${bestScore}`}
        </Text>

        {/* Кнопка Пауза / Продовжити */}
        <SideButton3D
          position={[0, topY - 0.4, 0]}
          label={onPause ? '[P] ▶ PLAY' : '[P] ⏸ PAUSE'}
          active={!onPause}
          accentColor="#CCF2D8"
          onClick={onTogglePause}
        />

        {/* Кнопка Тінь приземлення (Ghost) */}
        <SideButton3D
          position={[0, topY - 1.5, 0]}
          label={showGhost ? 'GHOST: ON' : 'GHOST: OFF'}
          active={showGhost}
          accentColor="#CBEFF7"
          onClick={onToggleGhost}
        />

        {/* Кнопка Швидкість падіння */}
        <SideButton3D
          position={[0, topY - 2.6, 0]}
          label={`SPEED: ${speedMultiplier}x`}
          active={speedMultiplier > 1}
          accentColor="#FAF0C8"
          onClick={onCycleSpeed}
        />

        {/* Кнопка Скинути гру */}
        <SideButton3D
          position={[0, topY - 3.7, 0]}
          label="↺ RESET"
          accentColor="#F7D2D2"
          onClick={onReset}
        />
      </group>
    )
  }
)

interface KeyCap3DProps {
  position: [number, number, number]
  keyLabel: string
  arrowLabel: string
  onPress: () => void
}

function KeyCap3D({position, keyLabel, arrowLabel, onPress}: KeyCap3DProps) {
  const hovered = useBoolean(false)

  return (
    <group
      position={position}
      onClick={e => {
        e.stopPropagation()
        onPress()
      }}
      onPointerOver={e => {
        e.stopPropagation()
        hovered.turnOn()
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        hovered.turnOff()
        document.body.style.cursor = 'auto'
      }}
    >
      {/* Напівпрозора квадратна клавіша */}
      <RoundedBox args={[0.78, 0.78, 0.32]} radius={0.14} smoothness={4}>
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={hovered.value ? 0.38 : 0.14}
          roughness={0.2}
          emissive={hovered.value ? '#CBEFF7' : '#000000'}
          emissiveIntensity={hovered.value ? 0.35 : 0}
        />
      </RoundedBox>

      {/* Символ клавіші зверху (P, L, ;, ") */}
      <Text
        raycast={() => null}
        position={[0, 0.14, 0.18]}
        fontSize={0.26}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        {keyLabel}
      </Text>

      {/* Стрілка напрямку знизу */}
      <Text
        raycast={() => null}
        position={[0, -0.17, 0.18]}
        fontSize={0.22}
        color="#CBEFF7"
        anchorX="center"
        anchorY="middle"
      >
        {arrowLabel}
      </Text>
    </group>
  )
}
