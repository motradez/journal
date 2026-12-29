import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react'
import type { Store } from './store'

export const StoreCtx = createContext<Store>(null!)
export const useStore = () => useContext(StoreCtx)

export function useRec<T>(id: string, fallback: T): [T, (v: T) => void] {
  const store = useStore()
  const v = useSyncExternalStore(store.subscribe, () => store.get<T>(id))
  return [v ?? fallback, useCallback((x: T) => store.set(id, x), [store, id])]
}
export function useList<T>(prefix: string) {
  const store = useStore()
  const version = useSyncExternalStore(store.subscribe, () => store.version)
  return useMemo(() => store.list<T>(prefix), [store, prefix, version])
}
export const uid = () => crypto.randomUUID()
