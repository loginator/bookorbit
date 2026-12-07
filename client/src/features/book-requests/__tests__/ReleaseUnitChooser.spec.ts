import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { ReleaseUnitChoice } from '@bookorbit/types'

import ReleaseUnitChooser from '../components/ReleaseUnitChooser.vue'

function unit(overrides: Partial<ReleaseUnitChoice> = {}): ReleaseUnitChoice {
  return {
    index: 0,
    mediaKind: 'ebook',
    title: 'Mort',
    contentFileCount: 1,
    totalFileCount: 1,
    sizeBytes: 1024,
    primaryPath: 'Pack/Mort.epub',
    ...overrides,
  }
}

const UNITS = [unit(), unit({ index: 1, title: 'Small Gods', primaryPath: 'Pack/Small Gods.epub' })]

function mountChooser(units = UNITS, busy = false, allowCombine?: boolean) {
  return mount(ReleaseUnitChooser, { props: { units, busy, allowCombine } })
}

describe('ReleaseUnitChooser', () => {
  it('lists every book the release turned out to hold', () => {
    const text = mountChooser().text()

    expect(text).toContain('2 separate books')
    expect(text).toContain('Mort')
    expect(text).toContain('Small Gods')
  })

  it('describes each book by kind, file count and size', () => {
    const text = mountChooser([unit({ mediaKind: 'audiobook', title: 'Neuromancer', contentFileCount: 31, sizeBytes: 512 * 1024 ** 2 })]).text()

    expect(text).toContain('Audiobook')
    expect(text).toContain('31 files')
    expect(text).toContain('512 MB')
  })

  /** BookOrbit could not tell which one was wanted, so it must not appear to have already decided. */
  it('preselects nothing and keeps the action disabled until a choice is made', async () => {
    const wrapper = mountChooser()
    const button = wrapper.get('button')

    expect(wrapper.findAll('input[type="radio"]').every((input) => !(input.element as HTMLInputElement).checked)).toBe(true)
    expect(button.attributes('disabled')).toBeDefined()

    await wrapper.findAll('input[type="radio"]')[1]!.setValue()
    expect(button.attributes('disabled')).toBeUndefined()
  })

  it('emits the index of the chosen book', async () => {
    const wrapper = mountChooser()

    await wrapper.findAll('input[type="radio"]')[1]!.setValue()
    await wrapper.get('button').trigger('click')

    expect(wrapper.emitted('choose')).toEqual([[1]])
  })

  it('disables every control while the import runs', () => {
    const wrapper = mountChooser(UNITS, true)

    expect(wrapper.get('fieldset').attributes('disabled')).toBeDefined()
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
  })

  it('names an untitled book rather than showing a blank row', () => {
    expect(mountChooser([unit({ title: null })]).text()).toContain('Untitled')
  })

  it('omits unknown sizes', () => {
    expect(mountChooser([unit({ sizeBytes: null })]).text()).not.toContain('KB')
  })

  const AUDIO_UNITS = [
    unit({ mediaKind: 'audiobook', title: 'Opening', contentFileCount: 2, contentPaths: ['Opening/01.mp3', 'Opening/02.mp3'] }),
    unit({ index: 1, mediaKind: 'audiobook', title: 'Finale', primaryPath: 'Finale/01.mp3', contentPaths: ['Finale/01.mp3'] }),
    unit({ index: 2, mediaKind: 'ebook', title: 'Booklet' }),
  ]

  it('previews the complete grouping and emits only the selected audio parts in corrected playback order', async () => {
    const wrapper = mountChooser(AUDIO_UNITS, false, true)
    expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(0)
    await wrapper.get('input[name="release-grouping"][value="true"]').setValue()
    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    expect(checkboxes[2]!.attributes('disabled')).toBeDefined()
    await checkboxes[0]!.setValue(true)
    const importButton = () => wrapper.findAll('button').at(-1)!
    expect(importButton().attributes('disabled')).toBeDefined()
    await checkboxes[1]!.setValue(true)
    expect(wrapper.text()).toContain('One audiobook: 2 parts, 3 tracks')
    expect(wrapper.findAll('details li').map((item) => item.text())).toEqual(['Opening/01.mp3', 'Opening/02.mp3', 'Finale/01.mp3'])
    expect(wrapper.get('button[aria-label="Move Opening up"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('button[aria-label="Move Finale down"]').attributes('disabled')).toBeDefined()
    await wrapper.get('button[aria-label="Move Opening down"]').trigger('click')
    expect(wrapper.findAll('fieldset > div > ol > li > div > span').map((item) => item.text())).toEqual(['1. Finale', '2. Opening'])
    await wrapper.get('button[aria-label="Move Opening up"]').trigger('click')
    await wrapper.get('button[aria-label="Move Finale up"]').trigger('click')
    await importButton().trigger('click')
    expect(wrapper.emitted('combine')).toEqual([[[1, 0]]])
    expect(wrapper.emitted('choose')).toBeUndefined()
    await checkboxes[0]!.setValue(false)
    expect(importButton().attributes('disabled')).toBeDefined()
    expect(wrapper.emitted('combine')).toEqual([[[1, 0]]])
  })

  it('preserves single-book selection when combining is available', async () => {
    const wrapper = mountChooser(AUDIO_UNITS, false, true)
    await wrapper.get('input[name="release-grouping"][value="true"]').setValue()
    await wrapper.get('input[name="release-grouping"][value="false"]').setValue()
    await wrapper.get('input[name="release-unit"][value="1"]').setValue()
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('choose')).toEqual([[1]])
    expect(wrapper.emitted('combine')).toBeUndefined()
  })

  it('supports older choices without track previews and disables the combining controls while busy', async () => {
    const wrapper = mountChooser(
      AUDIO_UNITS.map(({ contentPaths: _paths, ...rest }) => rest),
      false,
      true,
    )
    await wrapper.get('input[name="release-grouping"][value="true"]').setValue()
    await wrapper.findAll('input[type="checkbox"]')[0]!.setValue(true)
    expect(wrapper.find('details').exists()).toBe(false)
    await wrapper.setProps({ busy: true })
    expect(wrapper.get('fieldset').attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('button').at(-1)!.attributes('disabled')).toBeDefined()
  })

  it('ignores stale clicks while busy or without a valid selection', async () => {
    const wrapper = mountChooser()
    wrapper.get('button').element.removeAttribute('disabled')
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('choose')).toBeUndefined()
    await wrapper.findAll('input[type="radio"]')[0]!.setValue()
    await wrapper.setProps({ busy: true })
    wrapper.get('button').element.removeAttribute('disabled')
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('choose')).toBeUndefined()
  })
})
