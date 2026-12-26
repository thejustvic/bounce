import {DataTexture, LinearFilter, RedFormat, UnsignedByteType} from 'three'

export interface SnowTrackPoint {
  x: number
  z: number
  rotY: number
  radius: number
  birthTime: number
}

// Налаштування зони покриття навколо гравця (40x40 метрів)
export const TRACK_AREA_SIZE = 40
export const TRACK_TEX_SIZE = 256 // 256x256 пікселів (~15 см на піксель)

class SnowTracksManager {
  public tracks: SnowTrackPoint[] = []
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

  public updateTexture(playerX: number, playerZ: number, nowSec: number) {
    // Оновлюємо текстуру ~30 разів на секунду
    if (nowSec - this.lastUpdate < 0.033) {
      return
    }
    this.lastUpdate = nowSec

    this.center.x = playerX
    this.center.z = playerZ
    this.data.fill(0)

    const halfArea = TRACK_AREA_SIZE * 0.5
    const lifeTime = 125 // скільки секунд слід тане / замітається снігом

    // Видаляємо старі сліди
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

    this.texture.needsUpdate = true
  }
}

export const snowTracksManager = new SnowTracksManager()
