export const oceanSandVertexShader = `
  varying float vDist;
  varying float vDepth;
  varying vec2 vUv;
  varying vec2 vWorldXY;

  void main() {
      vUv = uv;
      vWorldXY = position.xy;
      vDist = length(position.xy);
      vDepth = vDist > 100.0 ? position.z : 0.0;

      csm_Position = position;
  }
`
