import { For, Show, createEffect, createSignal } from 'solid-js'
import { useSelector } from '@tanstack/solid-store'
import {
  editor,
  notify,
  openSurface,
  redo,
  setMode,
  setViewport,
  undo,
  canUndo as hasUndo,
  canRedo as hasRedo,
} from '../editor/store'
import { roomUrl } from '../editor/room'
import { purgeWorkspace } from '../editor/persistence'
import { isExtension } from '../editor/model'
import { modKey, shortcutList } from '../editor/shortcuts'
import { ExportDialog } from './ExportDialog'
import { Logo } from './Logo'
import { ProjectSwitcher } from './Projects'
import { ThemeMenu } from './ThemeMenu'
import { startTour } from './tour'
import { Button, Icon, IconButton, Kbd, Popover, Segmented } from './ui'
import type { Version } from '../editor/model'
import type { TOOL_NAMES } from '../editor/webmcp'

const SURFACES: Array<{ value: Version; label: string; title: string }> = [
  {
    value: 'v2',
    label: 'v2',
    title:
      'App Home with Polaris web components 2.x (polaris-2.js), the new admin design',
  },
  {
    value: 'v2.1-rc',
    label: 'v2.1 RC',
    title:
      'App Home with the Polaris 2.1 release candidate (polaris-2.1-rc.js), which can still change',
  },
  {
    value: 'v1',
    label: 'v1',
    title:
      'App Home with Polaris web components 1.x (polaris-1.js), the previous admin design',
  },
  {
    value: 'checkout',
    label: 'Checkout',
    title:
      'Checkout UI extensions, previewed on the checkout and Thank you pages',
  },
  {
    value: 'customer-account',
    label: 'Accounts',
    title:
      'Customer account UI extensions, previewed on the order and profile pages',
  },
]

export function Toolbar(props: {
  loadingVersion: boolean
  agentReady: boolean
  onLeaveRoom?: () => Promise<void>
}) {
  const version = useSelector(editor, s => s.doc.version)
  const mode = useSelector(editor, s => s.mode)
  const viewport = useSelector(editor, s => s.viewport)
  const canUndo = useSelector(editor, hasUndo)
  const canRedo = useSelector(editor, hasRedo)
  const room = useSelector(editor, s => s.room)
  const [exporting, setExporting] = createSignal(false)
  const [purging, setPurging] = createSignal(false)

  const clearData = async () => {
    if (
      !window.confirm(
        'Delete all projects, pages, saved components, and workspace settings from this browser? This cannot be undone. Export any work you want to keep first.'
      )
    ) {
      return
    }

    setPurging(true)

    try {
      await purgeWorkspace()
      notify('Local data cleared')
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not clear local data.',
        'critical'
      )
    } finally {
      setPurging(false)
    }
  }

  return (
    <header class="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-3 select-none">
      <div class="flex items-center gap-2 pr-1">
        <Logo />

        <span class="font-semibold whitespace-nowrap">PlayPolaris</span>
      </div>

      <Show when={!room()}>
        <span
          class="-mx-2 text-ink-3"
          aria-hidden="true"
        >
          /
        </span>

        <ProjectSwitcher />
      </Show>

      <div data-tour="version">
        <Segmented
          label="Surface and Polaris version"
          value={version()}
          onChange={v =>
            void openSurface(v).catch((error: unknown) =>
              notify(
                error instanceof Error ? error.message : String(error),
                'critical'
              )
            )
          }
          // A shared room is one document, so it can't hop between surfaces.
          options={SURFACES.filter(o =>
            room()
              ? isExtension(version())
                ? o.value === version()
                : !isExtension(o.value)
              : true
          )}
        />
      </div>

      <Show when={props.loadingVersion}>
        <span class="text-sm text-ink-3">Loading…</span>
      </Show>

      <div class="flex flex-1 items-center justify-center gap-2">
        <Segmented
          label="Mode"
          value={mode()}
          onChange={setMode}
          options={[
            {
              value: 'design',
              label: (
                <>
                  <Icon
                    name="cursor"
                    size={14}
                  />{' '}
                  Design
                </>
              ),
              title: 'Select, drag and edit components',
            },
            {
              value: 'interact',
              label: (
                <>
                  <Icon
                    name="play"
                    size={14}
                  />{' '}
                  Interact
                </>
              ),
              title: 'Use the components as a merchant would',
            },
          ]}
        />

        <Segmented
          label="Viewport"
          value={viewport()}
          onChange={setViewport}
          options={[
            {
              value: 'desktop',
              label: (
                <Icon
                  name="desktop"
                  size={15}
                />
              ),
              title: 'Desktop',
            },
            {
              value: 'tablet',
              label: (
                <Icon
                  name="tablet"
                  size={15}
                />
              ),
              title: 'Tablet, 834px',
            },
            {
              value: 'mobile',
              label: (
                <Icon
                  name="mobile"
                  size={15}
                />
              ),
              title: 'Mobile, 390px',
            },
          ]}
        />
      </div>

      <div class="flex items-center gap-1">
        <SaveStatus />

        <IconButton
          icon="undo"
          label={`Undo (${modKey()} Z)`}
          disabled={!canUndo()}
          onClick={undo}
        />

        <IconButton
          icon="redo"
          label={`Redo (⇧ ${modKey()} Z)`}
          disabled={!canRedo()}
          onClick={redo}
        />

        <Show when={!room()}>
          <IconButton
            icon="trash"
            label="Clear local data"
            tone="danger"
            disabled={purging()}
            onClick={() => void clearData()}
          />
        </Show>

        <span class="mx-1 h-5 w-px bg-line" />

        <AgentPanel ready={props.agentReady} />

        <ThemeMenu />

        <Popover
          align="end"
          label="Help"
          class="w-72 p-3"
          trigger={attrs => (
            <button
              {...attrs}
              type="button"
              aria-label="Help"
              title="Help and keyboard shortcuts"
              class="grid size-8 place-items-center rounded-md text-ink-2 hover:bg-hover hover:text-ink"
            >
              <Icon name="help" />
            </button>
          )}
        >
          {close => (
            <>
              <button
                type="button"
                class="-mx-1 mb-3 flex w-[calc(100%+0.5rem)] items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-hover"
                onClick={() => {
                  close()
                  void startTour()
                }}
              >
                <Icon
                  name="play"
                  size={14}
                  class="text-accent"
                />

                <span>
                  <span class="block font-medium">Take the tour</span>

                  <span class="block text-xs text-ink-3">
                    A one-minute look at what's here
                  </span>
                </span>
              </button>

              <p class="mb-2 border-t border-line pt-3 font-semibold">
                Keyboard shortcuts
              </p>

              <dl class="space-y-1.5 text-sm">
                <For each={shortcutList()}>
                  {([keys, action]) => (
                    <div class="flex items-center justify-between gap-3">
                      <dt class="text-ink-2">{action}</dt>

                      <dd>
                        <Kbd>{keys}</Kbd>
                      </dd>
                    </div>
                  )}
                </For>
              </dl>

              <a
                href="/privacy"
                target="_blank"
                rel="noreferrer"
                class="mt-3 block border-t border-line pt-3 font-medium underline underline-offset-4"
              >
                Privacy policy
              </a>
            </>
          )}
        </Popover>

        <Collaboration onLeave={props.onLeaveRoom} />

        <Button
          variant="primary"
          class="ml-1"
          data-tour="export"
          onClick={() => setExporting(true)}
        >
          <Icon
            name="code"
            size={14}
          />{' '}
          Export
        </Button>
      </div>

      <ExportDialog
        open={exporting()}
        onClose={() => setExporting(false)}
      />
    </header>
  )
}

function SaveStatus() {
  const state = useSelector(editor, s => s.saveState)
  const viewing = useSelector(editor, s => s.access === 'viewing')
  const room = useSelector(editor, s => s.room)

  return (
    <Show
      when={!viewing()}
      fallback={
        <span class="flex w-28 shrink-0 items-center gap-1 px-1.5 text-sm whitespace-nowrap text-ink-3">
          <Icon
            name="eye"
            size={14}
          />{' '}
          View only
        </span>
      }
    >
      <span
        // Narrow toolbars keep only the icon unless saving failed.
        class={`flex w-28 shrink-0 items-center gap-1 px-1.5 text-sm whitespace-nowrap ${state() === 'error' ? 'text-danger' : 'text-ink-3 max-[1400px]:w-7'}`}
        title={
          state() === 'error'
            ? 'This browser blocked local storage, so changes will be lost when you close the tab. Export your pages to keep them.'
            : room()
              ? 'Saved in this browser. Shared edits sync with people in this room.'
              : 'Saved in this browser. Nothing leaves your device.'
        }
        aria-live="polite"
      >
        <Show
          when={state() !== 'saving'}
          fallback={<span class="max-[1400px]:sr-only">Saving…</span>}
        >
          <Icon
            name={state() === 'error' ? 'warning' : 'check'}
            size={14}
          />

          <span class={state() === 'error' ? '' : 'max-[1400px]:sr-only'}>
            {state() === 'error' ? 'Not saved' : 'Saved locally'}
          </span>
        </Show>
      </span>
    </Show>
  )
}

function Collaboration(props: { onLeave?: () => Promise<void> }) {
  const room = useSelector(editor, s => s.room)
  const [busy, setBusy] = createSignal(false)
  const start = async () => {
    setBusy(true)

    try {
      const { createRoom } = await import('../editor/collaboration')

      location.assign(await createRoom())
    } catch {
      notify(
        'Could not save the shared room. Check browser storage and try again.',
        'critical'
      )
    } finally {
      setBusy(false)
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl(room()!.id))
      notify('Room link copied')
    } catch {
      notify('Select and copy the room link below.', 'critical')
    }
  }

  return (
    <Popover
      label="Collaboration"
      align="end"
      class="w-80 p-4"
      trigger={attrs => (
        <Button
          {...attrs}
          title="Share and collaborate"
        >
          <Icon
            name="link"
            size={14}
          />
          Share
          <Show when={room()}>
            <span
              class={`size-1.5 rounded-full ${room()?.status === 'connected' ? 'bg-ok' : 'bg-warn'}`}
            />
          </Show>
        </Button>
      )}
    >
      {() => (
        <Show
          when={room()}
          fallback={
            <>
              <p class="font-semibold">Edit together</p>
              <p class="mt-1 mb-3 text-sm text-ink-2">
                Start a shared copy of this project's pages. Your projects stay
                here. Anyone with the link can edit.
              </p>
              <Button
                variant="primary"
                disabled={busy()}
                onClick={() => void start()}
              >
                {busy() ? 'Creating…' : 'Start shared session'}
              </Button>
            </>
          }
        >
          {r => (
            <>
              <p
                class="font-semibold"
                role="status"
              >
                {r().status === 'connected'
                  ? `${r().peers} ${r().peers === 1 ? 'person' : 'people'} connected`
                  : r().status === 'error'
                    ? 'Sync paused'
                    : 'Reconnecting…'}
              </p>
              <p class="mt-1 text-sm text-ink-2">
                {r().error ??
                  'Anyone with this link can edit. Keep it to reopen your saved copy.'}
              </p>
              <input
                class="mt-3 w-full rounded-md border border-line bg-chrome p-2 text-sm"
                aria-label="Room link"
                readonly
                value={roomUrl(r().id)}
                onFocus={e => e.currentTarget.select()}
              />
              <p class="mt-2 text-xs text-ink-3">
                Someone with a saved copy must be online for new people to join.
                Changes are saved in each browser.
              </p>
              <div class="mt-3 flex gap-2">
                <Button
                  variant="primary"
                  onClick={() => void copy()}
                >
                  Copy link
                </Button>
                <Button onClick={() => void props.onLeave?.()}>
                  Leave room
                </Button>
              </div>
            </>
          )}
        </Show>
      )}
    </Popover>
  )
}

function AgentPanel(props: { ready: boolean }) {
  const log = useSelector(editor, s => s.agentLog)
  // The tool list lives with the tools, which load for an agent or this panel.
  const [tools, setTools] = createSignal<typeof TOOL_NAMES>([])
  const loadTools = () =>
    void import('../editor/webmcp').then(
      m => setTools(m.TOOL_NAMES),
      () => {}
    )

  createEffect(() => props.ready && loadTools())

  const time = (at: number) =>
    new Date(at).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
    })

  return (
    <Popover
      align="end"
      label="AI agents"
      class="w-[340px] p-0"
      trigger={attrs => (
        <button
          {...attrs}
          type="button"
          title="AI agents (WebMCP)"
          onPointerEnter={loadTools}
          onFocus={loadTools}
          class="relative flex h-8 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-ink-2 hover:bg-hover hover:text-ink"
        >
          <Icon
            name="sparkle"
            size={15}
          />
          AI
          <span
            class={`size-1.5 rounded-full ${props.ready ? 'bg-ok' : 'bg-line-strong'}`}
          />
        </button>
      )}
    >
      {() => (
        <div class="text-sm">
          <div class="border-b border-line p-3">
            <p class="font-semibold">AI agents</p>

            <Show
              when={props.ready}
              fallback={
                <p class="mt-1 text-ink-2">
                  This browser doesn't expose WebMCP. Open the playground in a
                  browser with WebMCP enabled (Edge 147+, or Chrome with the
                  WebMCP origin trial or a WebMCP extension) and agents can
                  build pages here directly.
                </p>
              }
            >
              <p class="mt-1 text-ink-2">
                An agent in this browser can use {tools().length} tools to read
                the component catalog, build and validate pages, and export
                code. Every change lands in your undo history.
              </p>
            </Show>
          </div>

          <div class="max-h-64 overflow-y-auto p-3">
            <Show
              when={log().length}
              fallback={
                <>
                  <p class="mb-1.5 text-xs font-medium text-ink-3">Tools</p>

                  <ul class="flex flex-wrap gap-1">
                    <For each={tools()}>
                      {t => (
                        <li
                          class="rounded bg-hover px-1.5 font-mono text-xs leading-5 text-ink-2"
                          title={t.title}
                        >
                          {t.name}
                        </li>
                      )}
                    </For>
                  </ul>
                </>
              }
            >
              <p class="mb-1.5 text-xs font-medium text-ink-3">
                Recent activity
              </p>

              <ul class="space-y-1.5">
                <For each={log()}>
                  {e => (
                    <li class="flex items-start gap-2">
                      <Icon
                        name={e.ok ? 'check' : 'error'}
                        size={14}
                        class={`mt-0.5 ${e.ok ? 'text-ok' : 'text-danger'}`}
                      />

                      <span class="min-w-0 flex-1">
                        <span class="font-medium">{e.tool}</span>

                        <Show when={e.detail}>
                          <span class="block truncate text-xs text-ink-3">
                            {e.detail}
                          </span>
                        </Show>
                      </span>

                      <time class="text-xs text-ink-3 tabular-nums">
                        {time(e.at)}
                      </time>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </div>
        </div>
      )}
    </Popover>
  )
}
