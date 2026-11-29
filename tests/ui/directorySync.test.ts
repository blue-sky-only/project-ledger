import { describe, expect, it } from 'vitest'
import { readProjectBundle } from '@/data/directory'
import { syncDirectory, type DirectorySyncStatus } from '@/ui/directorySync'
import { LedgerStore } from '@/ui/store'
import { InMemoryRepo } from '@/ui/testHarness'
import { FakeDirectoryHandle } from '../helpers/fakeDirectory'

async function setup() {
  const store = new LedgerStore(new InMemoryRepo())
  store.createProject('滨江厂房改造')
  await store.flush()
  const root = new FakeDirectoryHandle('root')
  return { store, root }
}

function sync(
  store: LedgerStore,
  root: FakeDirectoryHandle,
  statuses: DirectorySyncStatus[] = [],
) {
  return syncDirectory({
    root,
    state: store.getState(),
    setProjectDirectoryName: (projectId, directoryName) => {
      store.setProjectDirectoryName(projectId, directoryName)
    },
    flush: () => store.flush(),
    onStatus: (status) => statuses.push(status),
  })
}

describe('项目目录自动同步', () => {
  it('为工程创建子目录并写入工程文件', async () => {
    const { store, root } = await setup()

    await sync(store, root)

    const project = store.getState().projects[0]
    expect(project?.directoryName).toBe('滨江厂房改造')

    const directory = await root.getDirectoryHandle('滨江厂房改造')
    const bundle = await readProjectBundle(directory)
    expect(bundle?.project.id).toBe(project?.id)
    expect(bundle?.project.directoryName).toBe('滨江厂房改造')
  })

  it('重复同步不会重复创建目录', async () => {
    const { store, root } = await setup()

    await sync(store, root)
    await sync(store, root)

    expect(
      [...root.children.values()].filter((child) => child.kind === 'directory'),
    ).toHaveLength(1)
  })

  it('工程改名后同步重命名目录', async () => {
    const { store, root } = await setup()
    await sync(store, root)
    const projectId = store.getState().projects[0]?.id ?? ''

    store.renameProject(projectId, '滨江二期')
    await store.flush()
    await sync(store, root)

    expect(root.children.has('滨江厂房改造')).toBe(false)
    expect(root.children.has('滨江二期')).toBe(true)
    expect(store.getState().projects[0]?.directoryName).toBe('滨江二期')
  })

  it('同名工程自动追加目录序号', async () => {
    const store = new LedgerStore(new InMemoryRepo())
    store.createProject('滨江厂房改造')
    store.createProject('滨江厂房改造')
    await store.flush()
    const root = new FakeDirectoryHandle('root')

    await sync(store, root)

    expect(root.children.has('滨江厂房改造')).toBe(true)
    expect(root.children.has('滨江厂房改造-2')).toBe(true)
  })

  it('没有读写权限时不写入并报告', async () => {
    const { store, root } = await setup()
    root.permission = 'prompt'
    const statuses: DirectorySyncStatus[] = []

    await sync(store, root, statuses)

    expect(root.children.size).toBe(0)
    expect(statuses[0]?.kind).toBe('permission')
  })
})
