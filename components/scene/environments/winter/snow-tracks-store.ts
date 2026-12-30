import {DataTexture, LinearFilter, RedFormat, UnsignedByteType} from 'three'

export interface SnowTrackPoint {
  x: number
  z: number
  rotY: number
  radius: number
  birthTime: number
}

export interface TireTrackSegment {
  x1: number
  z1: number
  x2: number
  z2: number
  halfWidth: number
  birthTime: number
}

// Налаштування зони покриття навколо гравця (40x40 метрів)
export const TRACK_AREA_SIZE = 50
export const TRACK_TEX_SIZE = 256 // 256x256 пікселів (~15 см на піксель)

class SnowTracksManager {
  public tracks: SnowTrackPoint[] = []
  public tireSegments: TireTrackSegment[] = [] // <-- окремий масив для колії авто

  public data = new Uint8Array(TRACK_TEX_SIZE * TRACK_TEX_SIZE)
  public texture: DataTexture
  public center = {x: 0, z: 0}
  private lastUpdate = 0

  constructor() {
    this.texture = new DataTexture(
      this.data,
      TRACK_TEX_SIZE,
      TRACK_TEX_SIZE,
      RedFormat,
      UnsignedByteType
    )
    this.texture.minFilter = LinearFilter
    this.texture.magFilter = LinearFilter
    this.texture.needsUpdate = true
  }

  public addTrack(x: number, z: number, rotY: number, radius = 0.22) {
    // Не додаємо дублікат, якщо слід занадто близько до останнього (< 8 см)
    const last = this.tracks[this.tracks.length - 1]
    if (last && Math.hypot(last.x - x, last.z - z) < 0.08) {
      return
    }

    this.tracks.push({
      x,
      z,
      rotY,
      radius,
      birthTime: performance.now() * 0.001
    })

    // Обмежуємо кількість слідів для стабільного FPS
    if (this.tracks.length > 250) {
      this.tracks.shift()
    }
  }

  public addTireSegment(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    halfWidth = 0.14
  ) {
    this.tireSegments.push({
      x1,
      z1,
      x2,
      z2,
      halfWidth,
      birthTime: performance.now() * 0.001
    })

    // 4 колеса * 200 сегментів = 800 (вистачить на ~50-70 метрів безперервної колії)
    if (this.tireSegments.length > 800) {
      this.tireSegments.shift()
    }
  }

  public updateTexture(playerX: number, playerZ: number, nowSec: number) {
    // Оновлюємо текстуру ~30 разів на секунду
    if (nowSec - this.lastUpdate < 0.033) {
      return
    }
    this.lastUpdate = nowSec

    this.center.x = playerX
    this.center.z = playerZ

    if (this.tracks.length === 0 && this.tireSegments.length === 0) {
      return
    }

    this.data.fill(0)

    const halfArea = TRACK_AREA_SIZE * 0.5
    const lifeTime = 25 // скільки секунд слід тане / замітається снігом

    // 1. Очищення та рендер лапок кролика
    this.tracks = this.tracks.filter(t => nowSec - t.birthTime < lifeTime)
    for (const track of this.tracks) {
      const dx = track.x - (playerX - halfArea)
      const dz = track.z - (playerZ - halfArea)

      if (dx < 0 || dx > TRACK_AREA_SIZE || dz < 0 || dz > TRACK_AREA_SIZE) {
        continue
      }

      const age = nowSec - track.birthTime
      const fade = 1 - age / lifeTime // плавне зникнення (1 -> 0)

      // dx = 0 -> px = 0 (мінімальний X)
      const px = Math.floor((dx / TRACK_AREA_SIZE) * TRACK_TEX_SIZE)
      // dz = 0 -> py = 0 (мінімальний Z, що відповідає uv.y = 0 у DataTexture!)
      const py = Math.floor((dz / TRACK_AREA_SIZE) * TRACK_TEX_SIZE)

      const rPx = Math.ceil((track.radius / TRACK_AREA_SIZE) * TRACK_TEX_SIZE)

      const cos = Math.cos(-track.rotY)
      const sin = Math.sin(-track.rotY)

      for (let oy = -rPx * 2; oy <= rPx * 2; oy++) {
        for (let ox = -rPx * 2; ox <= rPx * 2; ox++) {
          const tx = px + ox
          const ty = py + oy
          if (
            tx < 0 ||
            tx >= TRACK_TEX_SIZE ||
            ty < 0 ||
            ty >= TRACK_TEX_SIZE
          ) {
            continue
          }

          // Витягуємо слід у формі овалу лапки вздовж напрямку руху
          const rx = (ox * cos - oy * sin) / rPx
          const ry = (ox * sin + oy * cos) / (rPx * 1.45)
          const distSq = rx * rx + ry * ry

          if (distSq < 1.0) {
            // Плавний профіль вм'ятини
            const depth = Math.pow(1.0 - distSq, 1.5) * fade * 255
            const idx = ty * TRACK_TEX_SIZE + tx
            if (depth > this.data[idx]) {
              this.data[idx] = depth
            }
          }
        }
      }
    }

    // 2. Очищення та рендер колії шин
    this.tireSegments = this.tireSegments.filter(
      s => nowSec - s.birthTime < lifeTime
    )

    for (const seg of this.tireSegments) {
      const minX = Math.min(seg.x1, seg.x2) - seg.halfWidth
      const maxX = Math.max(seg.x1, seg.x2) + seg.halfWidth
      const minZ = Math.min(seg.z1, seg.z2) - seg.halfWidth
      const maxZ = Math.max(seg.z1, seg.z2) + seg.halfWidth

      const areaMinX = playerX - halfArea
      const areaMinZ = playerZ - halfArea

      // Пропускаємо сегмент, якщо він повністю поза межами текстури 50x50 м
      if (
        maxX < areaMinX ||
        minX > areaMinX + TRACK_AREA_SIZE ||
        maxZ < areaMinZ ||
        minZ > areaMinZ + TRACK_AREA_SIZE
      ) {
        continue
      }

      const age = nowSec - seg.birthTime
      const fade = 1 - age / lifeTime

      const startPx = Math.max(
        0,
        Math.floor(((minX - areaMinX) / TRACK_AREA_SIZE) * TRACK_TEX_SIZE)
      )
      const endPx = Math.min(
        TRACK_TEX_SIZE - 1,
        Math.ceil(((maxX - areaMinX) / TRACK_AREA_SIZE) * TRACK_TEX_SIZE)
      )
      const startPy = Math.max(
        0,
        Math.floor(((minZ - areaMinZ) / TRACK_AREA_SIZE) * TRACK_TEX_SIZE)
      )
      const endPy = Math.min(
        TRACK_TEX_SIZE - 1,
        Math.ceil(((maxZ - areaMinZ) / TRACK_AREA_SIZE) * TRACK_TEX_SIZE)
      )

      const abx = seg.x2 - seg.x1
      const abz = seg.z2 - seg.z1
      const abLenSq = abx * abx + abz * abz || 0.0001
      const halfWSq = seg.halfWidth * seg.halfWidth

      for (let ty = startPy; ty <= endPy; ty++) {
        // Світова координата Z центру поточного пікселя
        const wz = areaMinZ + ((ty + 0.5) / TRACK_TEX_SIZE) * TRACK_AREA_SIZE

        for (let tx = startPx; tx <= endPx; tx++) {
          const wx = areaMinX + ((tx + 0.5) / TRACK_TEX_SIZE) * TRACK_AREA_SIZE

          // Проєкція точки (wx, wz) на відрізок (x1,z1)-(x2,z2)
          const apx = wx - seg.x1
          const apz = wz - seg.z1
          const t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / abLenSq))

          const closestX = seg.x1 + abx * t
          const closestZ = seg.z1 + abz * t

          const dx = wx - closestX
          const dz = wz - closestZ
          const distSq = dx * dx + dz * dz

          if (distSq < halfWSq) {
            const normDist = distSq / halfWSq
            // Для шини робимо профіль більш плоским на дні (степінь 0.6 замість 1.5)
            const depth = Math.pow(1.0 - normDist, 0.6) * fade * 255
            const idx = ty * TRACK_TEX_SIZE + tx
            if (depth > this.data[idx]) {
              this.data[idx] = depth
            }
          }
        }
      }
    }

    this.texture.needsUpdate = true
  }
}

export const snowTracksManager = new SnowTracksManager()
