import {useCoopStore} from '@/components/coop/coop-store'
import {observer} from 'mobx-react-lite'
import {Suspense} from 'react'
import {CoopPlayerMesh} from './coop-player-mesh'

export const CoopEntities = observer(() => {
  const [coopState] = useCoopStore()

  return (
    <>
      {Object.values(coopState.players)
        .filter(player => player.isSynced)
        .map(player => (
          <Suspense key={player.userId} fallback={null}>
            <CoopPlayerMesh player={player} />
          </Suspense>
        ))}
    </>
  )
})
