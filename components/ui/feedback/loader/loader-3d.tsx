'use client'
import {Center, Text3D} from '@react-three/drei'
import {useFrame, Vector3} from '@react-three/fiber'
import {useRef} from 'react'
import type {Mesh} from 'three'

export const Loader3D = ({
  text = 'LOADING...',
  position = [0, 1, 0],
  color = 'red'
}: {
  text?: string
  position?: Vector3
  color?: string
}) => {
  const meshRef = useRef<Mesh>(null)

  // make the loader roll (wobble) smoothly from side to side
  useFrame(state => {
    if (meshRef.current) {
      // 1. get the total time elapsed since the start (in seconds)
      const time = state.clock.getElapsedTime()

      // 2. configure motion parameters
      const speed = 2 // oscillation speed (the higher, the faster)
      const amplitude = 0.4 // amplitude (tilt angle, 0.4 radians is approximately 23 degrees)

      // Math.sin(time * speed) returns a value from -1 to 1, which multiply by the amplitude
      meshRef.current.rotation.z = Math.sin(time * speed) * amplitude
    }
  })

  return (
    <group position={position}>
      <mesh ref={meshRef}>
        <Center>
          <Text3D
            font={'/OpenSans_Regular.json'}
            size={0.3}
            height={0.02}
            bevelEnabled
            bevelSize={0.01}
            bevelThickness={0.01}
            curveSegments={1}
            bevelSegments={1}
          >
            {text}
            <meshStandardMaterial color={color} />
          </Text3D>
        </Center>
      </mesh>
    </group>
  )
}
