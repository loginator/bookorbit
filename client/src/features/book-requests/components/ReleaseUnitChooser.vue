<script setup lang="ts">
import { toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowUp, AudioLines, BookOpen, Images, Loader2 } from '@lucide/vue'
import type { ReleaseUnitChoice } from '@bookorbit/types'
import { Button } from '@/components/ui/button'
import { formatBytes } from '@/lib/formatting'
import RequestDrawerSection from './RequestDrawerSection.vue'
import { useReleaseUnitSelection } from '../composables/useReleaseUnitSelection'

const props = defineProps<{
  units: ReleaseUnitChoice[]
  busy: boolean
  allowCombine?: boolean
}>()

const emit = defineEmits<{ choose: [number]; combine: [number[]] }>()

const { t } = useI18n()

const { selected, combining, indices, canCombine, parts, trackCount, canImport, togglePart, movePart } = useReleaseUnitSelection(
  toRef(props, 'units'),
  toRef(() => props.allowCombine ?? false),
)

const UNIT_ICONS = { ebook: BookOpen, audiobook: AudioLines, comic: Images } as const

function unitLabel(unit: ReleaseUnitChoice): string {
  return unit.title ?? t('bookRequests.chooser.untitled')
}

function unitDetail(unit: ReleaseUnitChoice): string {
  const parts = [t(`bookRequests.chooser.mediaKind.${unit.mediaKind}`), t('bookRequests.chooser.files', { count: unit.contentFileCount })]
  if (unit.sizeBytes !== null) parts.push(formatBytes(unit.sizeBytes))
  return parts.join(' · ')
}

function handleImport() {
  if (props.busy || !canImport.value) return
  if (combining.value) emit('combine', [...indices.value])
  else emit('choose', selected.value!)
}
</script>

<template>
  <RequestDrawerSection :title="t('bookRequests.chooser.title')">
    <p class="text-[13px] text-muted-foreground">
      {{ t(canCombine ? 'bookRequests.chooser.combineHint' : 'bookRequests.chooser.hint', { count: props.units.length }) }}
    </p>

    <fieldset class="mt-3" :disabled="props.busy">
      <legend class="sr-only">{{ t('bookRequests.chooser.title') }}</legend>

      <div v-if="canCombine" class="mb-3 grid gap-2 text-sm">
        <label class="flex items-center gap-2">
          <input v-model="combining" type="radio" name="release-grouping" :value="false" class="accent-primary" />
          {{ t('bookRequests.chooser.single') }}
        </label>
        <label class="flex items-center gap-2">
          <input v-model="combining" type="radio" name="release-grouping" :value="true" class="accent-primary" />
          {{ t('bookRequests.chooser.combine') }}
        </label>
      </div>

      <div class="grid gap-1.5">
        <label
          v-for="unit in props.units"
          :key="unit.index"
          class="flex cursor-pointer items-start gap-2.5 rounded-sm border p-2.5 transition-colors motion-reduce:transition-none"
          :class="
            (combining ? indices.includes(unit.index) : selected === unit.index)
              ? 'border-primary bg-primary/5'
              : 'border-border hover:border-ring/50'
          "
        >
          <input
            v-if="combining"
            type="checkbox"
            class="mt-1 accent-primary"
            :checked="indices.includes(unit.index)"
            :disabled="unit.mediaKind !== 'audiobook'"
            @change="togglePart(unit.index)"
          />
          <input v-else v-model="selected" type="radio" name="release-unit" class="mt-1 accent-primary" :value="unit.index" />
          <component :is="UNIT_ICONS[unit.mediaKind]" class="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span class="min-w-0 flex-1">
            <span class="block text-sm [overflow-wrap:anywhere] text-foreground">{{ unitLabel(unit) }}</span>
            <span class="block text-xs text-muted-foreground">{{ unitDetail(unit) }}</span>
          </span>
        </label>
      </div>

      <div v-if="combining && parts.length" class="mt-3 space-y-2" aria-live="polite">
        <p class="text-sm font-medium">{{ t('bookRequests.chooser.preview', { count: parts.length, tracks: trackCount }) }}</p>
        <p class="text-xs text-muted-foreground">{{ t('bookRequests.chooser.orderHint') }}</p>
        <ol class="space-y-2">
          <li v-for="(part, position) in parts" :key="part.index" class="rounded-sm border border-border p-2">
            <div class="flex items-center gap-2">
              <span class="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">{{ position + 1 }}. {{ unitLabel(part) }}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                :disabled="position === 0"
                :aria-label="t('bookRequests.chooser.moveUp', { title: unitLabel(part) })"
                @click="movePart(part.index, -1)"
              >
                <ArrowUp class="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                :disabled="position === parts.length - 1"
                :aria-label="t('bookRequests.chooser.moveDown', { title: unitLabel(part) })"
                @click="movePart(part.index, 1)"
              >
                <ArrowDown class="size-4" aria-hidden="true" />
              </Button>
            </div>
            <details v-if="part.contentPaths" class="mt-1 text-xs text-muted-foreground">
              <summary class="cursor-pointer">{{ t('bookRequests.chooser.files', { count: part.contentFileCount }) }}</summary>
              <ol class="max-h-48 list-inside list-decimal overflow-y-auto [overflow-wrap:anywhere]">
                <li v-for="path in part.contentPaths" :key="path">{{ path }}</li>
              </ol>
            </details>
          </li>
        </ol>
      </div>
    </fieldset>

    <Button class="mt-3" :disabled="!canImport || props.busy" @click="handleImport">
      <Loader2 v-if="props.busy" class="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      {{ t(combining ? 'bookRequests.chooser.combine' : 'bookRequests.chooser.import') }}
    </Button>
  </RequestDrawerSection>
</template>
