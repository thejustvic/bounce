import {PalmTrees} from '../components/palm-trees'
import {PondTurtleModel} from '../components/pond-turtle-model'
import {WorldTurtleModel} from '../components/world-turtle-model'
import {DolphinScene} from './dolphin-scene'
import {JellyfishTorus} from './jellyfish-torus'
import {OceanPlankton} from './ocean-plankton'
import {OceanSand} from './ocean-sand'
import {OceanWater} from './ocean-water'

export const Ocean = () => {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <OceanWater />
        <OceanPlankton />
        {/* hide god-rays for now */}
        {/* <OceanGodRays /> */}
        <DolphinScene />
        <JellyfishTorus />
      </mesh>
      <OceanSand />
      <PalmTrees />
      {/* hide caught jellyfish for now */}
      {/* <CanopyJellyfish /> */}
      <PondTurtleModel />
      <WorldTurtleModel />
    </>
  )
}
