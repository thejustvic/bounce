import {useGlobalStore} from '@/components/global-provider/global-store'
import {useBoolean} from '@/hooks/use-boolean'
import {Edges, RoundedBox, Text} from '@react-three/drei'
import {observer} from 'mobx-react-lite'

import {useEffect, useState} from 'react'
import {TetrominoCat} from './tetromino-cat'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  CELL_STEP,
  TetrominoType
} from './tetromino-grid'

const TRACKED_CODES = new Set(['KeyI', 'KeyJ', 'KeyK', 'KeyL', 'KeyM', 'KeyP'])

interface SideButtonProps {
  position: [number, number, number]
  label: string
  active?: boolean
  disabled?: boolean
  pressed?: boolean
  remotePressed?: boolean
  accentColor?: string
  onClick: () => void
}

export function SideButton3D({
  position,
  label,
  active = false,
  disabled = false,
  pressed = false,
  remotePressed = false,
  accentColor = '#CBEFF7',
  onClick
}: SideButtonProps) {
  const hovered = useBoolean(false)
  const clicked = useBoolean(false) // Відстежує клік мишею по цій кнопці

  // Кнопка вважається фізично натиснутою від клавіатури, миші АБО віддаленого гравця
  const isVisualPressed =
    ((pressed || clicked.value) && !disabled) || remotePressed
  const isLit = (hovered.value && !disabled) || isVisualPressed

  return (
    <group
      position={[
        position[+0],
        position[+1],
        position[+2] - (isVisualPressed ? 0.06 : 0)
      ]}
      onPointerDown={e => {
        e.stopPropagation()
        if (!disabled) {
          clicked.turnOn()
          onClick()
        }
      }}
      onPointerUp={e => {
        e.stopPropagation()
        clicked.turnOff()
      }}
      onPointerOver={e => {
        e.stopPropagation()
        if (!disabled) {
          hovered.turnOn()
        }
      }}
      onPointerOut={() => {
        hovered.turnOff()
        clicked.turnOff() // Скидаємо затискання, якщо курсор з'їхав із кнопки
      }}
    >
      {/* Напівпрозора капсула-кнопка у стилі самої коробки */}
      <RoundedBox args={[2.4, 0.85, 0.35]} radius={0.18} smoothness={4}>
        <meshStandardMaterial
          color={active || isLit ? '#23293d' : '#161926'}
          transparent
          opacity={isLit ? 0.9 : active ? 0.78 : 0.62}
          roughness={0.5}
          emissive={active || isLit ? accentColor : '#000000'}
          emissiveIntensity={
            isVisualPressed ? 0.55 : isLit ? 0.25 : active ? 0.14 : 0
          }
        />
        <Edges
          threshold={15}
          color={active || isLit ? accentColor : '#ffffff'}
          opacity={active || isLit ? 0.85 : 0.4}
          transparent
        />
      </RoundedBox>

      {/* Текст на кнопці */}
      <Text
        raycast={() => null}
        position={[0, 0, 0.2]}
        fontSize={0.32}
        color={active ? accentColor : '#ffffff'}
        fillOpacity={1}
        outlineWidth={0.015}
        outlineColor="#0e1018"
        anchorX="center"
        anchorY="middle"
      >
        {label}
      </Text>
    </group>
  )
}

interface TetrominoSideControlsProps {
  isPaused: boolean
  disabled?: boolean
  onTogglePause: () => void
  showGhost: boolean
  onToggleGhost: () => void
  speedMultiplier: number
  onCycleSpeed: () => void
  onReset: () => void
  score: number
  onMoveLeft: () => void
  onMoveRight: () => void
  onMoveDown: () => void
  onRotate: () => void
  onHardDrop: () => void
  nextType: TetrominoType
  bestScore: number
  remotePressedKey?: string | null
  remotePressedTimestamp?: number
}

export const TetrominoSideControls = observer(
  ({
    isPaused,
    disabled = false,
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
    bestScore,
    remotePressedKey,
    remotePressedTimestamp
  }: TetrominoSideControlsProps) => {
    const [globalState] = useGlobalStore()
    const [pressedKeys, setPressedKeys] = useState<Record<string, boolean>>({})
    const [remoteKeys, setRemoteKeys] = useState<Record<string, boolean>>({})
    const onPause = isPaused || globalState.is3DSceneLocked
    const panelX = (BOARD_WIDTH * CELL_STEP) / 2 + 1.65
    const topY = BOARD_HEIGHT - 15

    useEffect(() => {
      if (disabled || globalState.is3DSceneLocked) {
        setPressedKeys({})
        return
      }

      const onKeyDown = (e: KeyboardEvent) => {
        if (TRACKED_CODES.has(e.code) && !e.repeat) {
          setPressedKeys(prev => ({...prev, [e.code]: true}))
        }
      }

      const onKeyUp = (e: KeyboardEvent) => {
        if (TRACKED_CODES.has(e.code)) {
          setPressedKeys(prev => ({...prev, [e.code]: false}))
        }
      }

      // Скидаємо підсвітку, якщо користувач згорнув вкладку під час затиснутої клавіші
      const onBlur = () => setPressedKeys({})

      window.addEventListener('keydown', onKeyDown)
      window.addEventListener('keyup', onKeyUp)
      window.addEventListener('blur', onBlur)

      return () => {
        window.removeEventListener('keydown', onKeyDown)
        window.removeEventListener('keyup', onKeyUp)
        window.removeEventListener('blur', onBlur)
      }
    }, [disabled, globalState.is3DSceneLocked])

    useEffect(() => {
      if (!remotePressedKey || !remotePressedTimestamp) {
        return
      }

      setRemoteKeys({[remotePressedKey]: true})

      const timer = setTimeout(() => {
        setRemoteKeys({})
      }, 160) // Тривалість візуального кліку у глядача (160 мс)

      return () => clearTimeout(timer)
    }, [remotePressedKey, remotePressedTimestamp])

    return (
      <group position={[panelX, +0, +0]}>
        <group position={[0, topY + 8, 0]}>
          <Text
            raycast={() => null}
            position={[0, 1.45, 0]}
            fontSize={0.62}
            color="#CBEFF7"
            outlineWidth={0.018}
            outlineColor="#0e1018"
            anchorX="center"
            anchorY="middle"
          >
            NEXT
          </Text>

          <RoundedBox
            args={[2.4, 1.45, 0.75]}
            position={[0, 0, 0.35]}
            radius={0.18}
            smoothness={4}
          >
            <meshStandardMaterial
              color="#161926"
              transparent
              opacity={0.2}
              roughness={0.5}
            />
            <Edges threshold={15} color="#CBEFF7" opacity={0.45} transparent />
          </RoundedBox>

          <group position={[0, -0.1, 0.35]} scale={0.44}>
            <TetrominoCat type={nextType} rotationIndex={0} />
          </group>
        </group>

        {/* Хрестовина клавіш керування */}
        <group position={[+0, topY + 4.2, +0]}>
          <KeyCap3D
            position={[+0, 0.85, +0]}
            keyLabel="I"
            arrowLabel="↻"
            disabled={disabled}
            pressed={Boolean(pressedKeys.KeyI)}
            remotePressed={Boolean(remoteKeys.KeyI)}
            onPress={onRotate}
          />
          <KeyCap3D
            position={[-0.85, +0, +0]}
            keyLabel="J"
            arrowLabel="⬅"
            disabled={disabled}
            pressed={Boolean(pressedKeys.KeyJ)}
            remotePressed={Boolean(remoteKeys.KeyJ)}
            onPress={onMoveLeft}
          />
          <KeyCap3D
            position={[+0, +0, +0]}
            keyLabel="K"
            arrowLabel="⬇"
            disabled={disabled}
            pressed={Boolean(pressedKeys.KeyK)}
            remotePressed={Boolean(remoteKeys.KeyK)}
            onPress={onMoveDown}
          />
          <KeyCap3D
            position={[0.85, +0, +0]}
            keyLabel="L"
            arrowLabel="➡"
            disabled={disabled}
            pressed={Boolean(pressedKeys.KeyL)}
            remotePressed={Boolean(remoteKeys.KeyL)}
            onPress={onMoveRight}
          />
        </group>

        <group position={[+0, topY + 3.5, +0]}>
          <SideButton3D
            position={[+0, -0.9, +0]}
            label="[M] DROP ⤓"
            accentColor="#E8D5F5"
            disabled={disabled}
            pressed={Boolean(pressedKeys.KeyM)}
            remotePressed={Boolean(remoteKeys.KeyM)}
            onClick={onHardDrop}
          />
        </group>

        {/* Плаский широкий бекграунд для табло рахунку */}
        <mesh position={[+0, topY + 0.74, -0.02]}>
          <planeGeometry args={[2.4, 1.1]} />
          <meshBasicMaterial
            color="#181b28"
            transparent
            opacity={0.78}
            side={2}
          />
          <Edges color="#FAF0C8" opacity={0.55} transparent />
        </mesh>

        {/* Лічильник очок + Рекорд поверх пласкої підкладки */}
        <Text
          raycast={() => null}
          position={[+0, topY + 0.95, 0.02]}
          fontSize={0.36}
          color="#ffffff"
          renderOrder={10}
          material-toneMapped={false}
          material-depthWrite={false}
          anchorX="center"
          anchorY="middle"
        >
          {`SCORE: ${score}`}
        </Text>
        <Text
          raycast={() => null}
          position={[+0, topY + 0.52, 0.02]}
          fontSize={0.25}
          color="#FAF0C8"
          renderOrder={10}
          material-toneMapped={false}
          material-depthWrite={false}
          anchorX="center"
          anchorY="middle"
        >
          {`BEST: ${bestScore}`}
        </Text>

        {/* Кнопка Пауза / Продовжити */}
        <SideButton3D
          position={[+0, topY - 0.4, +0]}
          label={disabled ? '🔒LOCKED' : onPause ? '[P]▶PLAY' : '[P]⏸PAUSE'}
          active={!onPause}
          disabled={disabled}
          pressed={Boolean(pressedKeys.KeyP)}
          remotePressed={Boolean(remoteKeys.KeyP)}
          accentColor="#CCF2D8"
          onClick={onTogglePause}
        />

        {/* Кнопка Тінь приземлення (Ghost) */}
        <SideButton3D
          position={[+0, topY - 1.5, +0]}
          label={showGhost ? 'GHOST: ON' : 'GHOST: OFF'}
          active={showGhost}
          disabled={disabled}
          accentColor="#CBEFF7"
          onClick={onToggleGhost}
        />

        {/* Кнопка Швидкість падіння */}
        <SideButton3D
          position={[+0, topY - 2.6, +0]}
          label={`SPEED: ${speedMultiplier}x`}
          active={speedMultiplier > 1}
          disabled={disabled}
          accentColor="#FAF0C8"
          onClick={onCycleSpeed}
        />

        {/* Кнопка Скинути гру */}
        <SideButton3D
          position={[+0, topY - 3.7, +0]}
          label="↺ RESET"
          disabled={disabled}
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
  disabled?: boolean
  pressed?: boolean
  remotePressed?: boolean
  onPress: () => void
}

function KeyCap3D({
  position,
  keyLabel,
  arrowLabel,
  disabled = false,
  pressed = false,
  remotePressed = false,
  onPress
}: KeyCap3DProps) {
  const hovered = useBoolean(false)
  const clicked = useBoolean(false) // Відстежує клік мишею по цій кнопці

  // Кнопка вважається фізично натиснутою від клавіатури, миші АБО віддаленого гравця
  const isVisualPressed =
    ((pressed || clicked.value) && !disabled) || remotePressed
  const isLit = (hovered.value && !disabled) || isVisualPressed

  return (
    <group
      position={[
        position[+0],
        position[+1],
        position[+2] - (isVisualPressed ? 0.06 : 0)
      ]}
      onPointerDown={e => {
        e.stopPropagation()
        if (!disabled) {
          clicked.turnOn()
          onPress()
        }
      }}
      onPointerUp={e => {
        e.stopPropagation()
        clicked.turnOff()
      }}
      onPointerOver={e => {
        e.stopPropagation()
        if (!disabled) {
          hovered.turnOn()
        }
      }}
      onPointerOut={() => {
        hovered.turnOff()
        clicked.turnOff() // Скидаємо затискання, якщо курсор з'їхав із кнопки
      }}
    >
      <RoundedBox args={[0.78, 0.78, 0.32]} radius={0.14} smoothness={4}>
        <meshStandardMaterial
          color={isLit ? '#2b344d' : '#161926'}
          transparent
          opacity={isLit ? 0.92 : 0.65}
          roughness={0.5}
          emissive={isLit ? '#2b344d' : '#000000'}
          emissiveIntensity={isVisualPressed ? 0.55 : isLit ? 0.25 : 0}
        />
        <Edges
          threshold={15}
          color={isLit ? '#CBEFF7' : '#ffffff'}
          opacity={isLit ? 0.95 : 0.45}
          transparent
        />
      </RoundedBox>

      <Text
        raycast={() => null}
        position={[0, 0.14, 0.18]}
        fontSize={0.26}
        color="#ffffff"
        fillOpacity={1}
        outlineWidth={0.015}
        outlineColor="#0e1018"
        anchorX="center"
        anchorY="middle"
      >
        {keyLabel}
      </Text>

      <Text
        raycast={() => null}
        position={[0, -0.17, 0.18]}
        fontSize={0.22}
        color="#CBEFF7"
        fillOpacity={1}
        outlineWidth={0.012}
        outlineColor="#0e1018"
        anchorX="center"
        anchorY="middle"
      >
        {arrowLabel}
      </Text>
    </group>
  )
}
