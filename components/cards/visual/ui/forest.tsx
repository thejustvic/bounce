import {useLoader} from '@react-three/fiber'
import {CuboidCollider, RigidBody} from '@react-three/rapier'
import {useMemo, useRef} from 'react'
import {
  MeshStandardMaterial,
  RepeatWrapping,
  TextureLoader,
  Vector2
} from 'three'
import CustomShaderMaterial from 'three-custom-shader-material'
import {Trees} from '../components/tree-linden-instances'

export const Forest = () => {
  const materialRef = useRef(null)
  const [groundAO, groundDiff, groundDisp, sandNormal, groundRough] = useLoader(
    TextureLoader,
    [
      '/textures/ground/ground_ao.jpg',
      '/textures/ground/ground_color.jpg',
      '/textures/ground/ground_disp.jpg',
      '/textures/ground/ground_normalGL.jpg',
      '/textures/ground/ground_rough.jpg'
    ]
  )

  const textures = [groundDiff, groundRough, groundDisp, sandNormal]

  useMemo(() => {
    groundDiff.colorSpace = 'srgb'
    textures.forEach(t => {
      t.wrapS = t.wrapT = RepeatWrapping
      t.repeat.set(128, 128)
    })
  }, [textures])

  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[500, 0.45, 500]} position={[0, -0.55, 0]} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        {/* [radius, circle segments, ring segments for relief] */}
        <circleGeometry args={[500, 128, 128]} />
        <CustomShaderMaterial
          ref={materialRef}
          baseMaterial={MeshStandardMaterial}
          fragmentShader={fragmentShader}
          metalness={0}
          // MeshStandardMaterial props
          map={groundDiff}
          roughnessMap={groundRough}
          roughness={0} // makes the ground full matte
          normalMap={sandNormal}
          normalScale={new Vector2(1, 1)} // microrelief strength control
          displacementMap={groundDisp}
          displacementScale={0}
          aoMap={groundAO}
          aoMapIntensity={2.5} // enhances dark areas
          color="#e8f8fc"
        />
      </mesh>

      <group position={[0, 0, 100]}>
        <Trees />
      </group>
    </RigidBody>
  )
}

// shader for eliminating tiling (random rotation + blending)
const fragmentShader = /* glsl */ `
  vec4 hash4( vec2 p ) {
    return fract(sin(vec4(  1.0 + dot(p, vec2(37.0, 17.0)),
                            2.0 + dot(p, vec2(11.0, 47.0)),
                            3.0 + dot(p, vec2(41.0, 29.0)),
                            4.0 + dot(p, vec2(23.0, 31.0))
                          )
                    ) * 103.0
                );
  }

  vec4 textureNoTile( sampler2D samp, in vec2 uv ) {
    vec2 p = floor( uv );
    vec2 f = fract( uv );

    vec2 ddx = dFdx( uv );
    vec2 ddy = dFdy( uv );

    vec4 va = vec4(0.0);
    float w1 = 0.0;

    for( int y = -1; y <= 1; y++ ) {
      for( int x = -1; x <= 1; x++ ) {
        vec2 g = vec2( float(x), float(y) );
        vec4 o = hash4( p + g );
        vec2 r = g - f + o.xy;
        float d = dot(r, r);
        float w = exp(-5.0 * d );
        vec4 c = textureGrad( samp, uv + o.zw, ddx, ddy );
        va += w * c;
        w1 += w;
      }
    }

    return va / w1;
  }

  void main() {
    // use vMapUv (or vUv, if the Three.js version is older)
    vec4 texelColor = textureNoTile( map, vMapUv );

    // overwrite the base color by multiplying it by the diffuse (material color #e8f8fc)
    csm_DiffuseColor = vec4( diffuse, opacity ) * texelColor;
  }
`
