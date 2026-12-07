import { computed, ref, watch, type Ref } from 'vue'
import type { ReleaseUnitChoice } from '@bookorbit/types'

export function useReleaseUnitSelection(units: Ref<ReleaseUnitChoice[]>, allowCombine: Ref<boolean>) {
  const selected = ref<number | null>(null)
  const combining = ref(false)
  const indices = ref<number[]>([])
  const canCombine = computed(() => allowCombine.value && units.value.filter((unit) => unit.mediaKind === 'audiobook').length > 1)
  const parts = computed(() => indices.value.map((index) => units.value.find((unit) => unit.index === index)!))
  const trackCount = computed(() => parts.value.reduce((sum, unit) => sum + unit.contentFileCount, 0))
  const canImport = computed(() => (combining.value ? canCombine.value && parts.value.length >= 2 : selected.value !== null))

  watch(units, () => {
    selected.value = null
    indices.value = []
    combining.value = false
  })

  function togglePart(index: number) {
    if (indices.value.includes(index)) indices.value = indices.value.filter((value) => value !== index)
    else indices.value.push(index)
  }

  function movePart(index: number, direction: -1 | 1) {
    const position = indices.value.indexOf(index)
    const target = position + direction
    if (position < 0 || target < 0 || target >= indices.value.length) return
    const next = [...indices.value]
    const [part] = next.splice(position, 1)
    next.splice(target, 0, part!)
    indices.value = next
  }

  return { selected, combining, indices, canCombine, parts, trackCount, canImport, togglePart, movePart }
}
