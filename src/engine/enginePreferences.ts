import { nativeRuntime } from './profiles'
import { useSyncExternalStore } from 'react'

const key = 'webchess:engine-preferences:v1'
const changed = 'webchess-engine-change'

function read() {
  try { return localStorage.getItem(key) || '' } catch { return '' }
}
function subscribe(listener: () => void) {
  window.addEventListener(changed, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(changed, listener)
    window.removeEventListener('storage', listener)
  }
}
export function localOnly() {
  return !!nativeRuntime || read().split(',').includes('private')
}
export function requireNetwork() {
  if (localOnly()) throw new Error('Local-only mode is on. Allow online services in Settings to continue.')
}
export function useEnginePreferences() {
  const value = useSyncExternalStore(subscribe, read, () => '')
  const flags = new Set(value.split(',').filter(Boolean))
  return {
    privateMode: !!nativeRuntime || flags.has('private'), fullPlay: flags.has('full'),
    nativeClock: !!nativeRuntime || flags.has('clock'), ponder: !!nativeRuntime && flags.has('ponder'),
    set: (name: 'private' | 'full' | 'clock' | 'ponder', enabled: boolean) => {
      if (enabled) flags.add(name)
      else flags.delete(name)
      localStorage.setItem(key, [...flags].join(','))
      window.dispatchEvent(new Event(changed))
    },
  }
}
