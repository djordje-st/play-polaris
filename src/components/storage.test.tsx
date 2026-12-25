// @vitest-environment happy-dom

// The builder on the real persistence module: only the browser APIs are fakes.

import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { IDBDatabase, IDBFactory } from 'fake-indexeddb'
import manifestV1 from 'polaris-types-v1/custom-elements?raw'
import manifestV2 from 'polaris-types-v2/custom-elements?raw'
import { button, mount } from '../test/dom'
import { catalogs } from '../test/editor'
import type * as Store from '../editor/store'
import type * as Persistence from '../editor/persistence'

let store: typeof Store
let persistence: typeof Persistence

/** One Web Lock: requests queue, and `steal` rejects the current holder. */
class Locks {
  private holder?: { reject: (error: unknown) => void }
  private queue: Array<() => void> = []

  request = (
    name: string,
    options: LockOptions,
    callback: LockGrantedCallback<unknown>
  ) =>
    new Promise((resolve, reject) => {
      const grant = () => {
        const holder = { reject }

        this.holder = holder
        void Promise.resolve(callback({ name, mode: 'exclusive' })).then(
          value => {
            resolve(value)

            if (this.holder === holder) {
              this.holder = undefined
              this.queue.shift()?.()
            }
          }
        )
      }

      if (options.steal) {
        this.holder?.reject(new DOMException('Stolen', 'AbortError'))
        grant()
      } else if (!this.holder) {
        grant()
      } else if (options.ifAvailable) {
        resolve(callback(null))
      } else {
        this.queue.push(grant)
        options.signal?.addEventListener('abort', () => {
          this.queue = this.queue.filter(queued => queued !== grant)
          reject(new DOMException('Aborted', 'AbortError'))
        })
      }
    })
}

/** A new module graph over the same database, like a reloaded tab. */
async function reload() {
  vi.resetModules()
  store = await import('../editor/store')
  persistence = await import('../editor/persistence')
}

async function open() {
  const { Builder } = await import('./Builder')
  const root = mount(() => <Builder />)

  await vi.waitFor(() => expect(store.editor.state.ready).toBe(true))

  return root
}

const failNextRead = () =>
  vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementationOnce(() => {
    throw new DOMException('Internal error', 'UnknownError')
  })

beforeEach(async () => {
  vi.stubGlobal('navigator', { locks: new Locks() })
  localStorage.setItem('polaris-playground:tour-seen', '1')
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal(
    'BroadcastChannel',
    // The other tab answers a flush request at once.
    class extends EventTarget {
      postMessage(message: { type: string }) {
        if (message.type === 'flush') {
          queueMicrotask(() =>
            this.dispatchEvent(
              new MessageEvent('message', { data: { type: 'flushed' } })
            )
          )
        }
      }
    }
  )
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (url: string) =>
        new Response(url.includes('v2') ? manifestV2 : manifestV1)
    )
  )
  vi.spyOn(console, 'error').mockImplementation(() => {})

  // An earlier visit saved two projects.
  await reload()
  store.setCatalog(catalogs.v2)
  store.initWorkspace(null, catalogs.v2)
  store.renameProject(store.editor.state.projectId, 'Client A')
  store.createProject({ name: 'Client B', version: 'v2', template: 'blank' })
  await persistence.startSession()
  await vi.waitFor(() => expect(store.editor.state.saveState).toBe('saved'))
  await reload()
  vi.stubGlobal('navigator', { locks: new Locks() })
})

afterEach(() => {
  store.dismissToast()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('a failed read keeps the saved projects, even once storage works again', async () => {
  failNextRead()

  const root = await open()

  store.renamePage(store.currentPage().id, 'Edited while not saved')
  dispatchEvent(new Event('pagehide'))
  await new Promise(resolve => setTimeout(resolve, 600))

  const saved = await persistence.loadWorkspace()

  expect(saved?.projects?.map(p => p.name)).toEqual(['Client A', 'Client B'])
  expect(root.textContent).toContain('Not saved')
})

test('a takeover that cannot read the workspace can be tried again', async () => {
  const locks = new Locks()

  vi.stubGlobal('navigator', { locks })
  void locks
    .request('other tab', {}, () => new Promise(() => {}))
    .catch(() => {})

  const root = await open()

  await vi.waitFor(() => expect(store.editor.state.access).toBe('viewing'))
  await new Promise(resolve => setTimeout(resolve, 100))
  failNextRead()
  button('Edit here instead', root).click()
  await vi.waitFor(() =>
    expect(root.textContent).toContain('Could not load the saved workspace')
  )
  expect(store.editor.state.access).toBe('viewing')
  expect(button('Edit here instead', root).disabled).toBe(false)

  button('Edit here instead', root).click()
  await vi.waitFor(() => expect(store.editor.state.access).toBe('editing'))
  await vi.waitFor(() => expect(store.editor.state.saveState).toBe('saved'))
  expect(store.editor.state.projects.map(p => p.name)).toEqual([
    'Client A',
    'Client B',
  ])
})

test('a waiting tab that cannot read the workspace says so and can take over', async () => {
  const locks = new Locks()
  let closeOtherTab!: () => void

  vi.stubGlobal('navigator', { locks })
  void locks.request(
    'other tab',
    {},
    () => new Promise<void>(resolve => (closeOtherTab = resolve))
  )

  const root = await open()

  await vi.waitFor(() => expect(store.editor.state.access).toBe('viewing'))
  await new Promise(resolve => setTimeout(resolve, 100))
  failNextRead()
  closeOtherTab()
  await vi.waitFor(() =>
    expect(root.textContent).toContain('Could not load the saved workspace')
  )
  expect(store.editor.state.access).toBe('viewing')

  button('Edit here instead', root).click()
  await vi.waitFor(() => expect(store.editor.state.access).toBe('editing'))
})
