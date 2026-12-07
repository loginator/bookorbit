import { shallowMount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BookRequestItem } from '@bookorbit/types'
import { Permission } from '@bookorbit/types'

const mocks = vi.hoisted(() => ({
  api: vi.fn<(...args: [RequestInfo | URL, RequestInit?]) => Promise<unknown>>(),
  detail: vi.fn<() => ReturnType<typeof detail>>(),
  hasPermission: vi.fn<(permission: Permission) => boolean>(),
  success: vi.fn<(message: string) => void>(),
  error: vi.fn<(message: string, options?: { description?: string }) => void>(),
}))
vi.mock('@/lib/api', () => ({ api: mocks.api }))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: '7' }, query: {} }), useRouter: () => ({ push: vi.fn<() => void>() }) }))
vi.mock('vue-sonner', () => ({ toast: { success: mocks.success, error: mocks.error } }))
vi.mock('@/features/auth/composables/useAuth', () => ({ useAuth: () => ({ user: ref({ id: 3 }) }) }))
vi.mock('@/features/auth/composables/usePermissions', () => ({ usePermissions: () => ({ hasPermission: mocks.hasPermission }) }))
vi.mock('@/features/library/composables/useLibraries', () => ({ useLibraries: () => ({ libraries: ref([]), fetchLibraries: vi.fn<() => void>() }) }))
vi.mock('../composables/useBookRequestDetail', () => ({ useBookRequestDetail: mocks.detail }))
vi.mock('../composables/useBookRequestProgress', () => ({
  useBookRequestProgress: () => ({
    progressByRequest: ref({}),
    onRequestsChanged: vi.fn<(callback: () => void) => void>(),
    pruneSettledProgress: vi.fn<(requests: BookRequestItem[]) => void>(),
  }),
}))
vi.mock('../composables/useRequestReview', () => ({
  useRequestReview: () => ({ review: ref(null), coverUrl: ref(null), fetchReview: vi.fn<(id: number) => void>(), reset: vi.fn<() => void>() }),
}))

import RequestDetailPanel from '../components/RequestDetailPanel.vue'

function heldRequest(): BookRequestItem {
  return {
    id: 7,
    userId: 3,
    title: 'Metro 2033',
    authors: [],
    mediaKind: 'audiobook',
    status: 'needs_review',
    selfServe: true,
    targetLibraryId: null,
    targetFolderId: null,
    targetBookId: null,
    companionRequestId: null,
    subscribers: [],
    preferredFormats: [],
    download: { id: 11, status: 'needs_review', releaseUnits: [{ index: 0 }, { index: 1 }] },
  } as unknown as BookRequestItem
}

function detail(request: BookRequestItem | null) {
  const state = ref(request)
  return {
    request: state,
    loading: ref(false),
    error: ref(null),
    fetchRequest: vi.fn<(id: number, options?: { background?: boolean }) => Promise<void>>().mockResolvedValue(undefined),
    setRequest: (value: BookRequestItem) => {
      state.value = value
    },
  }
}

describe('RequestDetailPanel audiobook combining', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.hasPermission.mockReturnValue(true)
  })

  async function mountPanel() {
    const state = detail(heldRequest())
    mocks.detail.mockReturnValueOnce(state).mockReturnValueOnce(detail(null))
    const wrapper = shallowMount(RequestDetailPanel)
    await flushPromises()
    return { wrapper, state }
  }

  it('passes combining permission and sends the selected parts through the actual API action, then updates the request', async () => {
    const updated = { ...heldRequest(), status: 'importing' }
    mocks.api.mockResolvedValue({ ok: true, json: async () => updated })
    const { wrapper, state } = await mountPanel()
    const chooser = wrapper.getComponent({ name: 'ReleaseUnitChooser' })
    expect(chooser.props('allowCombine')).toBe(true)
    chooser.vm.$emit('combine', [1, 0])
    await flushPromises()
    expect(mocks.api).toHaveBeenCalledWith(
      '/api/v1/admin/book-requests/7/downloads/11/combine-units',
      expect.objectContaining({ body: '{"unitIndices":[1,0]}' }),
    )
    expect(state.request.value?.status).toBe('importing')
    expect(mocks.success).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('keeps the selection visible and reports the server reason on failure', async () => {
    mocks.api.mockResolvedValue({ ok: false, json: async () => ({ message: 'A selected part changed' }) })
    const { wrapper, state } = await mountPanel()
    wrapper.getComponent({ name: 'ReleaseUnitChooser' }).vm.$emit('combine', [0, 1])
    await flushPromises()
    expect(state.request.value?.status).toBe('needs_review')
    expect(mocks.error).toHaveBeenCalledWith(expect.any(String), { description: 'A selected part changed' })
    expect(mocks.success).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('ignores a queued selection event if its request or download has disappeared', async () => {
    mocks.api.mockResolvedValue({ ok: true, json: async () => ({}) })
    const { wrapper, state } = await mountPanel()
    const chooser = wrapper.getComponent({ name: 'ReleaseUnitChooser' })
    const choose = chooser.vm.$.vnode.props!.onCombine as (indices: number[]) => Promise<void>
    mocks.api.mockClear()
    state.request.value = { ...heldRequest(), download: null }
    await choose([0, 1])
    state.request.value = null
    await choose([0, 1])
    expect(mocks.api).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('hides the chooser from viewers without fulfilment permission', async () => {
    mocks.api.mockResolvedValue({ ok: true, json: async () => ({}) })
    mocks.hasPermission.mockReturnValue(false)
    const { wrapper } = await mountPanel()
    expect(wrapper.findComponent({ name: 'ReleaseUnitChooser' }).exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps ebook selection available to a self-fulfiller without offering combining', async () => {
    mocks.api.mockResolvedValue({ ok: true, json: async () => ({}) })
    mocks.hasPermission.mockImplementation((permission: Permission) => permission === Permission.BookRequestSelfFulfill)
    const { wrapper, state } = await mountPanel()
    state.request.value = { ...heldRequest(), mediaKind: 'ebook' }
    await flushPromises()
    expect(wrapper.getComponent({ name: 'ReleaseUnitChooser' }).props('allowCombine')).toBe(false)
    wrapper.unmount()
  })
})
