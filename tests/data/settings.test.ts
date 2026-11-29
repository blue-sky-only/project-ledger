import { describe, expect, it } from 'vitest'
import { createLedgerDb } from '@/data/db'
import { loadRootDirectory, saveRootDirectory } from '@/data/settings'
import type { DirectoryHandleLike } from '@/data/directory'

function makeHandle(name: string): DirectoryHandleLike {
  return { kind: 'directory', name } as unknown as DirectoryHandleLike
}

describe('项目目录设置', () => {
  it('保存后可以读回目录句柄', async () => {
    const database = createLedgerDb(`settings-${Math.random().toString(36).slice(2)}`)

    await saveRootDirectory(makeHandle('项目根目录'), database)

    const restored = await loadRootDirectory(database)
    database.close()

    expect(restored?.name).toBe('项目根目录')
  })

  it('清除后返回 null', async () => {
    const database = createLedgerDb(`settings-${Math.random().toString(36).slice(2)}`)
    await saveRootDirectory(makeHandle('项目根目录'), database)

    await saveRootDirectory(null, database)

    expect(await loadRootDirectory(database)).toBeNull()
    database.close()
  })
})
