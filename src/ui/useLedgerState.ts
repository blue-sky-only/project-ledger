import { useSyncExternalStore } from 'react'
import type { LedgerStore } from './store'

/**
 * 订阅 store 的状态变更。
 */
export function useLedgerState(store: LedgerStore) {
  return useSyncExternalStore(
    (listener) => store.subscribe(listener),
    () => store.getState(),
    () => store.getState(),
  )
}
