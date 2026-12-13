import {TeamStore} from '@/components/team/team-store'
import {useSupabaseFetch} from '@/hooks/use-supabase-fetch'
import {ObjUtil} from '@/utils/obj-util'
import {SupabaseContext} from '@/utils/supabase-utils/supabase-provider'
import {useCallback, useEffect} from 'react'
import {CardChecklistStore} from './card-checklist-store'
import {Checkbox} from './types'

const getChecklists = (
  supabase: SupabaseContext['supabase'],
  currentTeamId: string
) => {
  return supabase
    .from('checklist')
    .select()
    .eq('team_id', currentTeamId)
    .throwOnError()
}

const useSupabaseChecklistListener = (
  supabase: SupabaseContext['supabase'],
  currentTeamId: string | null,
  store: CardChecklistStore
): void => {
  useEffect(() => {
    if (!currentTeamId) {
      return
    }

    const channel = supabase
      .channel(`card-checklist:${currentTeamId}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'checklist',
          filter: `team_id=eq.${currentTeamId}`
        },
        payload =>
          store.handleInsert(
            payload.new.card_id as Checkbox['card_id'],
            payload.new as Checkbox
          )
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'checklist',
          filter: `team_id=eq.${currentTeamId}`
        },
        payload => store.handleDelete(payload.old as Checkbox)
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'checklist',
          filter: `team_id=eq.${currentTeamId}`
        },
        payload =>
          store.handleUpdate(
            payload.new.card_id as Checkbox['card_id'],
            payload.old as Checkbox,
            payload.new as Checkbox
          )
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
      store.clear()
    }
  }, [supabase, currentTeamId, store])
}

export const useCardChecklistListener = ({
  user,
  supabase,
  store,
  teamState
}: {
  user: SupabaseContext['user']
  supabase: SupabaseContext['supabase']
  store: CardChecklistStore
  teamState: TeamStore['state']
}): void => {
  const currentTeamId = teamState.currentTeamId

  const fetchChecklists = useCallback(() => {
    if (!user || !currentTeamId) {
      return null
    }
    return getChecklists(supabase, currentTeamId)
  }, [user, supabase, currentTeamId])

  const {data, loading, error} = useSupabaseFetch(fetchChecklists, [
    currentTeamId
  ])

  useEffect(() => {
    const checkboxes = ObjUtil.groupBy(data ?? [], 'card_id')

    // Convert Record<string, Checkbox[]> to Map<string, Checkbox[]>
    const checkboxesMap = new Map<string, Checkbox[]>(
      Object.entries(checkboxes)
    )
    store.setChecklists({loading, data: checkboxesMap, error})
  }, [store, data, loading, error])

  useSupabaseChecklistListener(supabase, currentTeamId, store)
}
