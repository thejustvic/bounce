export const oceanSandFragmentShader = `
  varying vec2 vUv;
  varying float vDepth;
  varying float vDist;
  varying vec2 vWorldXY;
  uniform float uTime;
  uniform sampler2D uCausticsTex;
  uniform sampler2D uTrackMask;
  uniform vec3 uWaterColor;
  float roadMask = 0.0;

  // fast procedural noise for a packed sand texture
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    if (vDist > 470.0) discard;

    vec3 trackData = vec3(0.0);
    if (abs(vWorldXY.x) < 100.0 && abs(vWorldXY.y) < 100.0) {
      vec2 maskUv = (vWorldXY / 100.0) * 0.5 + 0.5;
      trackData = texture2D(uTrackMask, maskUv).rgb;
    }

    roadMask = trackData.r;
    float edgeMask = trackData.g;
    float tireRuts = trackData.b;

    csm_Roughness = mix(1.0, 0.55, roadMask);
    csm_Metalness = 0.0;

    float underwaterMask = smoothstep(0.0, -1.0, vDepth);

    // Caustics
    vec2 uv1 = vUv * 50.0 + vec2(uTime * 0.02, uTime * 0.01);
    vec2 uv2 = vUv * 50.0 + vec2(uTime * -0.015, uTime * 0.02);
    float finalCaustic = min(texture2D(uCausticsTex, uv1).r, texture2D(uCausticsTex, uv2).r);

    // 1. original loose sand with large mounds (for the beach)
    vec3 looseSand = csm_DiffuseColor.rgb;

    // 2. sample the same sand texture at a scale 6 times finer (removing large dunes and keeping the fine grain)
    vec3 fineSand = texture2D(map, vMapUv * 6.0).rgb;

    // 3. add fine sandy particles (micro-grains of compacted soil)
    float microGrain = hash21(floor(vWorldXY * 25.0)) * 0.12 - 0.06;

    // creating the texture of a packed-down track: fine grain + darker, damp tone + tire tracks
    vec3 packedSand = fineSand * vec3(0.74, 0.69, 0.62) + microGrain;
    packedSand *= mix(1.0, 0.68, tireRuts); // pronounced dark wheel tracks

    // combine the beach (looseSand) and the packed track (packedSand)
    vec3 sandColor = mix(looseSand, packedSand, roadMask);

    // light-colored, dry sandy ridges along the edges of the road
    sandColor = mix(sandColor, looseSand * vec3(1.16, 1.12, 1.04), edgeMask * 0.7);

    vec3 tintedColor = mix(sandColor, sandColor * uWaterColor, underwaterMask);

    float depthFade = smoothstep(-5.0, -0.5, vDepth);
    vec3 finalRGB = tintedColor + (finalCaustic * underwaterMask * depthFade * 0.5);

    csm_DiffuseColor = vec4(finalRGB, 1.0);
  }
`
