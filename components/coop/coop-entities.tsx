import {useCoopStore} from '@/components/coop/coop-store'
import {observer} from 'mobx-react-lite'
import {CoopPlayerMesh} from './coop-player-mesh'

export const CoopEntities = observer(() => {
  const [coopState] = useCoopStore()

  return (
    <>
      {Object.values(coopState.players)
        .filter(player => player.isSynced)
        .map(player => (
          <CoopPlayerMesh key={player.userId} player={player} />
        ))}
    </>
  )
})
