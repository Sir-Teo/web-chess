import { useEffect, useRef } from 'react'
import { isPgnFileName, sharedFieldsFromUrl, withoutSharedFields, type SharedFields } from '../engine/shareTargetUrl'

/**
 * What the installed app was opened with: fields from the share sheet (the
 * manifest's `share_target`), or a `.pgn` file opened from the system
 * (`file_handlers`).
 */
export type AppLaunch =
  | { kind: 'shared'; fields: SharedFields }
  | { kind: 'file'; file: File }

type LaunchParams = { targetURL?: string; files?: ReadonlyArray<FileSystemHandle> }
type LaunchQueue = { setConsumer: (consumer: (params: LaunchParams) => void) => void }

let handler: ((launch: AppLaunch) => void) | null = null
const waiting: AppLaunch[] = []
let installed = false

function emit(launch: AppLaunch) {
  if (handler) handler(launch)
  else waiting.push(launch)
}

/**
 * Read the launch once per page, whoever asks first.
 *
 * A share opens the app at its URL with the fields in the query. They are
 * taken out of the address straight away, so a reload or the back button
 * does not import the same game twice.
 *
 * With the manifest's `launch_handler` set to `focus-existing`, a share or a
 * file sent to an app that is already open does not navigate it: it arrives
 * through `launchQueue`, which also repeats the launch that opened the page.
 * That one is recognised by its URL and skipped.
 */
function install() {
  if (installed) return
  installed = true
  const openedAt = window.location.href
  const fields = sharedFieldsFromUrl(openedAt)
  if (fields) {
    window.history.replaceState(window.history.state, '', withoutSharedFields(openedAt))
    emit({ kind: 'shared', fields })
  }
  const queue = (window as Window & { launchQueue?: LaunchQueue }).launchQueue
  queue?.setConsumer(params => {
    if (params.targetURL && params.targetURL !== openedAt) {
      const later = sharedFieldsFromUrl(params.targetURL)
      if (later) emit({ kind: 'shared', fields: later })
    }
    // One game file at a time, as a drop on the window takes one.
    const handle = params.files?.find(file => file.kind === 'file') as FileSystemFileHandle | undefined
    if (!handle || !isPgnFileName(handle.name)) return
    handle.getFile().then(file => emit({ kind: 'file', file }), () => undefined)
  })
}

/** Calls `onLaunch` with each launch, including the one that opened the page. */
export function useAppLaunches(onLaunch: (launch: AppLaunch) => void) {
  const onLaunchRef = useRef(onLaunch)
  useEffect(() => {
    onLaunchRef.current = onLaunch
  })
  useEffect(() => {
    install()
    handler = launch => onLaunchRef.current(launch)
    for (const launch of waiting.splice(0)) handler(launch)
    return () => {
      handler = null
    }
  }, [])
}

/** For tests: forget the launch, as a new page would. */
export function resetAppLaunches() {
  handler = null
  waiting.length = 0
  installed = false
}
