import {Checkbox} from '@/components/cards/card-checklist/checklist/types'
import {useTeamStore} from '@/components/team/team-store'
import {
  SupabaseContext,
  useSupabase
} from '@/utils/supabase-utils/supabase-provider'

interface Handlers {
  removeCheckbox: (id: Checkbox['id']) => Promise<void>
  insertCheckbox: ({
    cardId,
    title,
    newPosition
  }: {
    cardId: Checkbox['card_id']
    title: Checkbox['title']
    newPosition: Checkbox['position']
  }) => Promise<void>
  updateCheckboxPosition: (
    position: Checkbox['position'],
    checkboxId: Checkbox['id']
  ) => Promise<void>
  updateCheckboxTitle: (
    text: Checkbox['title'],
    CheckboxId: Checkbox['id']
  ) => Promise<void>
  updateCheckboxIsCompleted: (
    is_completed: Checkbox['is_completed'],
    CheckboxId: Checkbox['id']
  ) => Promise<void>
  updateAllCheckboxIsCompleted: (
    is_completed: Checkbox['is_completed'],
    checkboxIds: string[]
  ) => Promise<void>
}

export const useCheckboxHandlers = (): Handlers => {
  const {supabase, user} = useSupabase()
  const [state] = useTeamStore()

  const ensureAuthAndTeam = () => {
    if (!user) {
      throw new Error('You must log in first!')
    }
    if (!state.currentTeamId) {
      throw new Error('You must provide a current team id!')
    }
    return {user, teamId: state.currentTeamId}
  }

  const removeCheckbox: Handlers['removeCheckbox'] = async id => {
    ensureAuthAndTeam()
    await supabase.from('checklist').delete().eq('id', id).throwOnError()
  }

  const insertCheckbox: Handlers['insertCheckbox'] = async ({
    cardId,
    title,
    newPosition
  }) => {
    const {user: currentUser, teamId} = ensureAuthAndTeam()
    await supabase
      .from('checklist')
      .insert({
        author_id: currentUser.id,
        card_id: cardId,
        team_id: teamId,
        title,
        position: newPosition
      })
      .throwOnError()
  }

  const updateCheckboxPosition: Handlers['updateCheckboxPosition'] = async (
    position,
    checkboxId
  ) => {
    ensureAuthAndTeam()
    await supabase
      .from('checklist')
      .update({position})
      .eq('id', checkboxId)
      .throwOnError()
  }

  const updateCheckboxTitle: Handlers['updateCheckboxTitle'] = async (
    title,
    CheckboxId
  ) => {
    ensureAuthAndTeam()
    await supabase
      .from('checklist')
      .update({
        title
      })
      .eq('id', CheckboxId)
      .throwOnError()
  }

  const updateCheckboxIsCompleted: Handlers['updateCheckboxIsCompleted'] =
    async (is_completed, CheckboxId) => {
      ensureAuthAndTeam()
      await supabase
        .from('checklist')
        .update({
          is_completed
        })
        .eq('id', CheckboxId)
        .throwOnError()
    }

  const updateAllCheckboxIsCompleted: Handlers['updateAllCheckboxIsCompleted'] =
    async (is_completed, checkboxIds) => {
      ensureAuthAndTeam()
      await updateAllCheckboxes({supabase, is_completed, checkboxIds})
    }

  return {
    removeCheckbox,
    insertCheckbox,
    updateCheckboxPosition,
    updateCheckboxTitle,
    updateCheckboxIsCompleted,
    updateAllCheckboxIsCompleted
  }
}

const updateAllCheckboxes = async ({
  supabase,
  is_completed,
  checkboxIds
}: {
  supabase: SupabaseContext['supabase']
  is_completed: Checkbox['is_completed']
  checkboxIds: string[]
}): Promise<void> => {
  if (!checkboxIds || checkboxIds.length === 0) {
    return
  }
  await supabase
    .from('checklist')
    .update({
      is_completed
    })
    .in('id', checkboxIds)
    .throwOnError()
}
