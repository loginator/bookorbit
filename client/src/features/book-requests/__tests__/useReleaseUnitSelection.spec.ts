import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import type { ReleaseUnitChoice } from '@bookorbit/types'
import { useReleaseUnitSelection } from '../composables/useReleaseUnitSelection'

function unit(index: number, mediaKind: ReleaseUnitChoice['mediaKind'] = 'audiobook'): ReleaseUnitChoice {
  return { index, mediaKind, title: `Part ${index}`, primaryPath: `${index}/01.mp3`, contentFileCount: 2, totalFileCount: 2, sizeBytes: 10 }
}

describe('useReleaseUnitSelection', () => {
  it('requires an explicit selection and at least two compatible parts when combining', async () => {
    const units = ref([unit(0), unit(1), unit(2, 'ebook')])
    const allowed = ref(false)
    const scope = effectScope()
    const state = scope.run(() => useReleaseUnitSelection(units, allowed))!
    expect(state.canCombine.value).toBe(false)
    expect(state.canImport.value).toBe(false)
    allowed.value = true
    expect(state.canCombine.value).toBe(true)
    state.selected.value = 2
    expect(state.canImport.value).toBe(true)
    state.combining.value = true
    expect(state.canImport.value).toBe(false)
    state.togglePart(0)
    expect(state.canImport.value).toBe(false)
    state.togglePart(1)
    expect(state.canImport.value).toBe(true)
    expect(state.trackCount.value).toBe(4)
    state.movePart(0, 1)
    expect(state.parts.value.map((part) => part.index)).toEqual([1, 0])
    state.movePart(0, -1)
    expect(state.indices.value).toEqual([0, 1])
    state.movePart(0, -1)
    state.movePart(1, 1)
    state.movePart(99, 1)
    expect(state.indices.value).toEqual([0, 1])
    state.togglePart(0)
    expect(state.indices.value).toEqual([1])
    expect(state.canImport.value).toBe(false)
    units.value = [unit(3)]
    await nextTick()
    expect(state.canCombine.value).toBe(false)
    expect(state.combining.value).toBe(false)
    expect(state.selected.value).toBeNull()
    expect(state.parts.value).toEqual([])
    scope.stop()
  })
})
