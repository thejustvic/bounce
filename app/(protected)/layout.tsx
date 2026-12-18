import CardChecklistProvider from '@/components/cards/card-checklist/card-checklist-provider'
import CardInfoProvider from '@/components/cards/card-info/card-info-provider'
import CardsProvider from '@/components/cards/cards'
import ChatProvider from '@/components/chat/chat-provider'
import {Load} from '@/components/common/load'
import TeamProvider from '@/components/team/team-provider'
import {getServerProfile} from '@/utils/supabase-utils/get-server-profile'
import {getServerUser} from '@/utils/supabase-utils/get-server-user'
import {Suspense} from 'react'

import {ModalCardCreate} from '@/components/cards/modal-card/modal-card-create'
import {ModalCardDelete} from '@/components/cards/modal-card/modal-card-delete'
import {ModalVisualTab} from '@/components/cards/visual/ui/modal-visual'
import {ModalCreateTeam} from '@/components/team/modal-create-team'
import {ModalCreateTeamMember} from '@/components/team/modal-create-team-member'
import {ModalTeam} from '@/components/team/modal-team'

import {Navbar} from '@/components/common/navbar/navbar'
import {CoopProvider} from '@/components/coop/coop-provider'

export default async function CardsLayout({
  children
}: {
  children: React.ReactNode
}) {
  const serverUser = await getServerUser()
  const serverProfile = await getServerProfile(serverUser)

  const currentTeamId = serverProfile?.current_team_id ?? null
  const userName = serverProfile?.full_name || serverUser?.email || 'Player'

  return (
    <TeamProvider currentTeamId={currentTeamId}>
      <ChatProvider>
        <CardsProvider>
          <CardInfoProvider>
            <CardChecklistProvider>
              <CoopProvider
                userId={serverUser?.id ?? null}
                userName={userName}
                teamId={currentTeamId}
              >
                <Modals />
                <Suspense fallback={<Load center />}>
                  <section>
                    <Navbar />
                    {children}
                  </section>
                </Suspense>
              </CoopProvider>
            </CardChecklistProvider>
          </CardInfoProvider>
        </CardsProvider>
      </ChatProvider>
    </TeamProvider>
  )
}

const Modals = () => {
  return (
    <>
      <ModalCardCreate />
      <ModalCardDelete />
      <ModalTeam />
      <ModalCreateTeam />
      <ModalCreateTeamMember />
      <ModalVisualTab />
    </>
  )
}
