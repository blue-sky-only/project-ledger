import { describe, expect, it } from 'vitest'
import {
  PROJECT_FILE_NAME,
  ensureDirectoryPermission,
  listDirectoryNames,
  readProjectBundle,
  renameProjectDirectory,
  sanitizeDirectoryName,
  scanProjectBundles,
  uniqueDirectoryName,
  writeProjectBundle,
  writeProjectBundleToDirectory,
  type DirectoryHandleLike,
} from '@/data/directory'
import { FakeDirectoryHandle } from '../helpers/fakeDirectory'
import type { ProjectBundle } from '@/data/backup'
import { PROJECT_FILE_FORMAT, PROJECT_FILE_VERSION } from '@/data/backup'
import type { Node, Project, Track } from '@/domain/types'

function makeProject(id: string, name: string): Project {
  return {
    id,
    name,
    order: 0,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
  }
}

function makeBundle(id: string, name: string): ProjectBundle {
  const project = makeProject(id, name)
  const track: Track = {
    id: `t-${id}`,
    projectId: id,
    name: '路线',
    order: 0,
    createdAt: '2026-11-29T00:00:00.000Z',
  }
  const node: Node = {
    id: `n-${id}`,
    trackId: track.id,
    title: '节点',
    status: 'active',
    awaitingConfirm: false,
    order: 0,
    createdAt: '2026-11-29T00:00:00.000Z',
  }
  return { project, tracks: [track], nodes: [node], todos: [], issues: [] }
}

describe('工程目录命名', () => {
  it('替换文件名非法字符并去除首尾空格', () => {
    expect(sanitizeDirectoryName(' 滨江/厂房:改造 ')).toBe('滨江-厂房-改造')
  })

  it('空名称使用默认名', () => {
    expect(sanitizeDirectoryName('   ')).toBe('未命名工程')
    expect(sanitizeDirectoryName('...')).toBe('未命名工程')
  })

  it('重名时自动加序号，忽略大小写', () => {
    expect(uniqueDirectoryName('工程', ['工程'])).toBe('工程-2')
    expect(uniqueDirectoryName('工程', ['工程', '工程-2'])).toBe('工程-3')
    expect(uniqueDirectoryName('工程', ['其他'])).toBe('工程')
    expect(uniqueDirectoryName('Project', ['project'])).toBe('Project-2')
  })

  it('限制目录名长度', () => {
    expect(sanitizeDirectoryName('很'.repeat(80))).toHaveLength(60)
  })
})

describe('工程目录读写', () => {
  it('写入后可以读回同一个工程', async () => {
    const root = new FakeDirectoryHandle('root')
    const bundle = makeBundle('p1', '工程一')

    await writeProjectBundle(root, '工程一', bundle)

    const directory = await root.getDirectoryHandle('工程一')
    expect(await readProjectBundle(directory)).toEqual(bundle)
  })

  it('目录中没有工程文件时返回 null', async () => {
    const directory = new FakeDirectoryHandle('空目录')

    expect(await readProjectBundle(directory)).toBeNull()
  })

  it('列出根目录下的一级子目录', async () => {
    const root = new FakeDirectoryHandle('root')
    await root.getDirectoryHandle('工程一', { create: true })
    await root.getDirectoryHandle('工程二', { create: true })
    await root.getFileHandle('说明.txt', { create: true })

    expect((await listDirectoryNames(root)).sort()).toEqual(['工程一', '工程二'])
  })

  it('扫描根目录时汇总工程并记录损坏文件', async () => {
    const root = new FakeDirectoryHandle('root')
    const first = makeBundle('p1', '工程一')
    const second = makeBundle('p2', '工程二')
    await writeProjectBundle(root, '工程一', first)
    await writeProjectBundle(root, '工程二', second)

    const brokenDir = await root.getDirectoryHandle('损坏', { create: true })
    const brokenFile = await brokenDir.getFileHandle(PROJECT_FILE_NAME, { create: true })
    const writable = await brokenFile.createWritable()
    await writable.write('{')
    await writable.close()

    await root.getDirectoryHandle('空目录', { create: true })

    const result = await scanProjectBundles(root)

    expect(result.bundles.map((b) => b.project.id).sort()).toEqual(['p1', 'p2'])
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain('损坏')
  })

  it('根目录本身是工程目录时直接读取该工程', async () => {
    const root = new FakeDirectoryHandle('root')
    const bundle = makeBundle('p1', '工程一')
    await writeProjectBundleToDirectory(root, bundle)

    const result = await scanProjectBundles(root)

    expect(result.bundles).toHaveLength(1)
    expect(result.bundles[0]?.project.id).toBe(bundle.project.id)
    expect(result.bundles[0]?.project.directoryName).toBe('root')
  })

  it('重命名工程目录时复制内容并删除旧目录', async () => {
    const root = new FakeDirectoryHandle('root')
    const bundle = makeBundle('p1', '工程一')
    await writeProjectBundle(root, '工程一', bundle)

    const newName = await renameProjectDirectory(root, '工程一', bundle, '工程改名')

    expect(newName).toBe('工程改名')
    expect(root.children.has('工程一')).toBe(false)
    const directory = await root.getDirectoryHandle('工程改名')
    expect(await readProjectBundle(directory)).toEqual(bundle)
  })

  it('重命名遇到同名目录时自动去重', async () => {
    const root = new FakeDirectoryHandle('root')
    const first = makeBundle('p1', '工程一')
    const second = makeBundle('p2', '工程二')
    await writeProjectBundle(root, '工程一', first)
    await writeProjectBundle(root, '工程二', second)

    const newName = await renameProjectDirectory(root, '工程一', first, '工程二')

    expect(newName).toBe('工程二-2')
    expect(root.children.has('工程一')).toBe(false)
    expect(root.children.has('工程二-2')).toBe(true)
  })
})

describe('目录权限', () => {
  it('已授权时返回 true', async () => {
    const handle = {
      kind: 'directory' as const,
      name: 'root',
      values: async function* () {},
      getDirectoryHandle: async () => {
        throw new Error('未实现')
      },
      getFileHandle: async () => {
        throw new Error('未实现')
      },
      removeEntry: async () => {},
      queryPermission: async () => 'granted' as PermissionState,
    } satisfies DirectoryHandleLike

    expect(await ensureDirectoryPermission(handle, false)).toBe(true)
  })

  it('需要授权且未请求时返回 false', async () => {
    const handle = {
      kind: 'directory' as const,
      name: 'root',
      values: async function* () {},
      getDirectoryHandle: async () => {
        throw new Error('未实现')
      },
      getFileHandle: async () => {
        throw new Error('未实现')
      },
      removeEntry: async () => {},
      queryPermission: async () => 'prompt' as PermissionState,
      requestPermission: async () => 'prompt' as PermissionState,
    } satisfies DirectoryHandleLike

    expect(await ensureDirectoryPermission(handle, false)).toBe(false)
    expect(await ensureDirectoryPermission(handle, true)).toBe(false)
  })

  it('请求授权后授予时返回 true', async () => {
    const handle = {
      kind: 'directory' as const,
      name: 'root',
      values: async function* () {},
      getDirectoryHandle: async () => {
        throw new Error('未实现')
      },
      getFileHandle: async () => {
        throw new Error('未实现')
      },
      removeEntry: async () => {},
      queryPermission: async () => 'prompt' as PermissionState,
      requestPermission: async () => 'granted' as PermissionState,
    } satisfies DirectoryHandleLike

    expect(await ensureDirectoryPermission(handle, true)).toBe(true)
  })
})

describe('工程目录文件格式常量', () => {
  it('格式与版本常量保持稳定', () => {
    expect(PROJECT_FILE_FORMAT).toBe('project-ledger/project')
    expect(PROJECT_FILE_VERSION).toBe(1)
    expect(PROJECT_FILE_NAME).toBe('project.json')
  })
})
