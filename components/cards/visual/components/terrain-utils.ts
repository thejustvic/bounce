// terrain-utils.ts
import {CatmullRomCurve3, Vector3} from 'three'

export const TERRAIN_CONFIG = {
  SEGMENTS: 512,
  TOTAL_RADIUS: 300,
  MAX_DEPTH: -10,
  SURFACE_Z: 0,
  START_Y: 100,
  END_Y: 200,
  TRACK_WIDTH: 12 // track width (12 meters)
}

// closed zigzag-shaped track
export const trackCurve = new CatmullRomCurve3(
  [
    new Vector3(0, 68, 0),
    new Vector3(45, 58, 0),
    new Vector3(72, 22, 0),
    new Vector3(42, 5, 0),
    new Vector3(68, -28, 0),
    new Vector3(45, -62, 0),
    new Vector3(0, -42, 0),
    new Vector3(-42, -65, 0),
    new Vector3(-72, -30, 0),
    new Vector3(-45, 0, 0),
    new Vector3(-70, 35, 0),
    new Vector3(-42, 62, 0)
  ],
  true
)

export const TRACK_SAMPLES = 400
export const trackPoints = trackCurve.getSpacedPoints(TRACK_SAMPLES)

// auxiliary function for finding the nearest point of the route and its normal
export const getTrackInfo = (x: number, y: number) => {
  let minDistSq = Infinity
  let closestIdx = 0

  for (let s = 0; s < TRACK_SAMPLES; s++) {
    const pt = trackPoints[s]
    const dx = x - pt.x
    const dy = y - pt.y
    const dSq = dx * dx + dy * dy
    if (dSq < minDistSq) {
      minDistSq = dSq
      closestIdx = s
    }
  }

  const dist = Math.sqrt(minDistSq)
  const t = closestIdx / TRACK_SAMPLES

  // determine on which side of the track centerline the point is located (for paired wheel tracks)
  const pt = trackPoints[closestIdx]
  const nextPt = trackPoints[(closestIdx + 1) % TRACK_SAMPLES]
  const cross = (nextPt.x - pt.x) * (y - pt.y) - (nextPt.y - pt.y) * (x - pt.x)
  const signedDist = cross >= 0 ? dist : -dist

  return {dist, signedDist, t}
}

export const getTerrainHeight = (x: number, y: number): number => {
  const {MAX_DEPTH, SURFACE_Z, START_Y, END_Y, TRACK_WIDTH} = TERRAIN_CONFIG
  const distance = Math.sqrt(x * x + y * y)
  const halfWidth = TRACK_WIDTH * 0.5

  if (distance <= START_Y) {
    const {dist, t} = getTrackInfo(x, y)
    const trackMask = Math.max(
      0,
      Math.min(1, (dist - halfWidth * 0.75) / (halfWidth * 0.55))
    )
    const smoothTrackMask = trackMask * trackMask * (3 - 2 * trackMask)
    const trackJumps = Math.max(0, Math.sin(t * Math.PI * 2 * 5)) * 1.5
    const trackBed = -0.18 * (1 - smoothTrackMask)

    const duneFade = Math.max(
      0,
      Math.min(1, (dist - halfWidth * 0.9) / (halfWidth * 2.2))
    )
    const smoothDuneFade = duneFade * duneFade * (3 - 2 * duneFade)
    const offTrackDunes =
      (Math.sin(x * 0.12) * Math.cos(y * 0.12) * 1.3 +
        Math.sin((x + y) * 0.07) * 1.1) *
      (1 - Math.pow(distance / START_Y, 4))

    return (
      SURFACE_Z +
      trackBed +
      trackJumps * (1 - smoothTrackMask) +
      offTrackDunes * smoothDuneFade
    )
  } else if (distance <= END_Y) {
    const t = (distance - START_Y) / (END_Y - START_Y)
    const smoothT = t * t * (3 - 2 * t)
    return SURFACE_Z + smoothT * (MAX_DEPTH - SURFACE_Z)
  }

  return MAX_DEPTH
}
