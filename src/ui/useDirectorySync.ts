import { useEffect } from 'react'
import type { DirectoryHandleLike } from '@/data/directory'
import { syncDirectory, type DirectorySyncStatus } from './directorySync'
import type { LedgerStore } from './store'

/**
 * 把数据变更防抖同步到项目根目录。
 *
 * epoch 变化时重新执行一次，用于用户重新授权后立即触发同步。
 */
export function useDirectorySync(
  store: LedgerStore,
  root: DirectoryHandleLike | null,
  onStatus: (status: DirectorySyncStatus) => void,
  epoch = 0,
): void {
  useEffect(() => {
    if (!root) return
    const directory = root

    let timer: ReturnType<typeof setTimeout> | undefined
    let running = false
    let queued = false

    async function run() {
      if (running) {
        queued = true
        return
      }

      running = true
      try {
        await syncDirectory({
          root: directory,
          state: store.getState(),
          setProjectDirectoryName: (projectId, directoryName) => {
            store.setProjectDirectoryName(projectId, directoryName)
          },
          flush: () => store.flush(),
          onStatus,
        })
      } finally {
        running = false
        if (queued) {
          queued = false
          void run()
        }
      }
    }

    const unsubscribe = store.subscribe(() => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        void run()
      }, 800)
    })

    void run()

    return () => {
      unsubscribe()
      clearTimeout(timer)
    }
  }, [store, root, onStatus, epoch])
}
