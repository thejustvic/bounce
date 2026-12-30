import {DolphinScene} from '../dolphin/dolphin-scene'
import {JellyfishTorus} from '../jellyfish/jellyfish-torus'
import {PalmTrees} from '../palm-trees'
import {PondTurtleModel} from '../pond-turtle-model'
import {WorldTurtleModel} from '../world-turtle-model'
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
