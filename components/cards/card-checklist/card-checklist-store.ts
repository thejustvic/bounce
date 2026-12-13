import {SupabaseQuery} from '@/hooks/use-supabase-fetch'
import {createUseStore} from '@/utils/mobx-utils/create-use-store'
import {ObjUtil} from '@/utils/obj-util'
import {makeAutoObservable, observable} from 'mobx'
import {computedFn} from 'mobx-utils'
import {Checkbox} from './types'

interface State {
  checklists: SupabaseQuery<Map<string, Checkbox[]>>
  progress: Map<string, number>
  progressText: Map<string, string>
}

const sortByPosition = (a: Checkbox, b: Checkbox) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : 0

export class CardChecklistStore {
  state: State = {
    checklists: {
      loading: false,
      data: new Map(),
      error: null
    },
    progress: new Map(),
    progressText: new Map()
  }

  constructor() {
    makeAutoObservable(this, {
      state: observable.shallow
    })
  }

  clear = (): void => {
    this.state.checklists = {
      loading: false,
      data: new Map(),
      error: null
    }
    this.state.progress = new Map()
    this.state.progressText = new Map()
  }

  setChecklists(checklist: State['checklists']): void {
    this.state.checklists = checklist
  }

  getAllCheckboxes = computedFn((cardId: string): Checkbox[] | undefined => {
    const data = this.state.checklists.data?.get(cardId)
    if (!data) {
      return undefined
    }
    return data.toSorted(sortByPosition)
  })

  getCheckboxesCompleted = computedFn(
    (cardId: string): Checkbox[] | undefined => {
      return this.state.checklists.data
        ?.get(cardId)
        ?.filter(c => c.is_completed)
        .toSorted(sortByPosition)
    }
  )

  getCheckboxesNotCompleted = computedFn(
    (cardId: string): Checkbox[] | undefined => {
      return this.state.checklists.data
        ?.get(cardId)
        ?.filter(c => !c.is_completed)
        .toSorted(sortByPosition)
    }
  )

  setProgress = (id: string): void => {
    const data = this.getAllCheckboxes(id)
    if (!data || data.length === 0) {
      return
    }

    const completedCount = data.filter(s => s.is_completed).length

    // updating the Map by recreating it to ensure `observable.shallow` works correctly.
    const nextProgress = new Map(this.state.progress)
    nextProgress.set(id, Math.round((completedCount / data.length) * 100))
    this.state.progress = nextProgress

    const nextProgressText = new Map(this.state.progressText)
    nextProgressText.set(id, `${completedCount}/${data.length}`)
    this.state.progressText = nextProgressText
  }

  handleInsert = (cardId: string, newCheckbox: Checkbox): void => {
    const checklistMap = this.state.checklists.data
    if (!checklistMap) {
      return
    }

    const existingChecklist = checklistMap.get(cardId) ?? []

    // duplicate protection
    if (existingChecklist.some(item => item.id === newCheckbox.id)) {
      return
    }

    const updatedMap = new Map(checklistMap)
    updatedMap.set(cardId, [...existingChecklist, newCheckbox])

    this.setChecklists({
      ...this.state.checklists,
      data: updatedMap
    })
  }

  handleUpdate = (
    id: string,
    oldCheckbox: Checkbox,
    newCheckbox: Checkbox
  ): void => {
    const checklistMap = this.state.checklists.data
    if (!checklistMap?.has(id)) {
      return
    }

    const checklist = checklistMap
      .get(id)
      ?.map(checkbox =>
        checkbox.id === oldCheckbox.id ? newCheckbox : checkbox
      )

    if (checklist) {
      const updatedMap = new Map(checklistMap)
      updatedMap.set(id, checklist)

      this.setChecklists({
        ...this.state.checklists,
        data: updatedMap
      })
    }
  }

  handleDelete = (oldCheckbox: Checkbox): void => {
    const checklistMap = this.state.checklists.data
    if (!checklistMap) {
      return
    }

    const checkboxId = oldCheckbox.id
    const checkboxCardId = ObjUtil.findInGroupedData(
      Object.fromEntries(checklistMap),
      'id',
      checkboxId
    )?.card_id

    if (!checkboxCardId) {
      return
    }

    const existingChecklist = checklistMap.get(checkboxCardId)
    if (!existingChecklist) {
      return
    }

    const updatedChecklist = existingChecklist.filter(
      checkbox => checkbox.id !== checkboxId
    )

    const updatedMap = new Map(checklistMap)
    if (updatedChecklist.length > 0) {
      updatedMap.set(checkboxCardId, updatedChecklist)
    } else {
      updatedMap.delete(checkboxCardId)
    }

    this.setChecklists({
      ...this.state.checklists,
      data: updatedMap
    })
  }
}

const [CardChecklistContext, useCardChecklistStore] =
  createUseStore<CardChecklistStore>()
export {CardChecklistContext, useCardChecklistStore}
