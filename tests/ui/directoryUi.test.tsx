import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PROJECT_FILE_FORMAT, PROJECT_FILE_VERSION, type ProjectBundle } from '@/data/backup'
import type { DirectoryPort } from '@/data/directoryPort'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'
import { FakeDirectoryHandle } from '../helpers/fakeDirectory'

function makeBundle(): ProjectBundle {
  return {
    project: {
      id: 'p-dir',
      name: '导入工程',
      order: 0,
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    },
    tracks: [],
    nodes: [],
    todos: [],
    issues: [],
  }
}

function projectFileJson(id: string, name: string): string {
  return JSON.stringify({
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    exportedAt: '2026-11-29T00:00:00.000Z',
    project: {
      id,
      name,
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    },
    tracks: [],
    nodes: [],
    todos: [],
    issues: [],
  })
}

function folderFile(path: string, content: string): File {
  const file = new File([content], path.split('/').pop() ?? 'project.json', {
    type: 'application/json',
  })
  Object.defineProperty(file, 'webkitRelativePath', { value: path })
  return file
}

function makePort(overrides: Partial<DirectoryPort> = {}): DirectoryPort {
  const root = new FakeDirectoryHandle('项目根目录')
  return {
    supported: () => true,
    pickRoot: async () => root,
    loadRoot: async () => null,
    saveRoot: async () => {},
    scan: async () => ({ bundles: [], errors: [] }),
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
    ...overrides,
  }
}

/** 打开齿轮设置面板 */
async function openGearPanel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '设置' }))
}

/** 确保齿轮面板处于展开状态 */
async function ensureGearPanel(user: ReturnType<typeof userEvent.setup>) {
  if (!screen.queryByRole('menu', { name: '设置' })) {
    await openGearPanel(user)
  }
}

describe('项目目录界面', () => {
  it('浏览器不支持目录时提供文件夹导入入口', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort({ supported: () => false })} />)

    await openGearPanel(user)

    expect(screen.queryByRole('menuitem', { name: '选择项目目录' })).not.toBeInTheDocument()
    expect(screen.getByText('当前浏览器不支持目录自动同步')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '从项目文件夹导入' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '导入项目文件夹' })).toBeInTheDocument()
  })

  it('空状态提供导入已有数据的入口', () => {
    render(<App harness={createTestHarness()} directory={makePort()} />)

    expect(screen.getByRole('button', { name: '导入备份文件' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '导入项目目录' })).toBeInTheDocument()
  })

  it('支持目录时展示入口，选择后显示目录名', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)

    expect(screen.getByText('项目目录：未设置')).toBeInTheDocument()

    await user.click(screen.getByRole('menuitem', { name: '选择项目目录' }))

    await waitFor(() => {
      expect(screen.getByText('项目目录：项目根目录')).toBeInTheDocument()
    })
  })

  it('首次新建工程时自动请求选择项目目录', async () => {
    const user = userEvent.setup()
    const pickRoot = vi.fn(async () => new FakeDirectoryHandle('项目根目录'))
    render(
      <App
        harness={createTestHarness()}
        directory={makePort({ pickRoot })}
      />,
    )

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))

    await waitFor(() => expect(pickRoot).toHaveBeenCalledTimes(1))
    expect(screen.getByLabelText('工程名称')).toBeInTheDocument()
  })

  it('从项目目录导入并绑定该目录', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    const port = makePort({
      scan: async () => ({ bundles: [makeBundle()], errors: [] }),
    })
    render(<App harness={harness} directory={port} />)

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '从项目目录导入' }))

    expect(await screen.findByRole('dialog', { name: '导入备份' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '确认导入' }))

    await waitFor(() => {
      expect(harness.getState().projects.map((p) => p.name)).toEqual(['导入工程'])
    })
    await ensureGearPanel(user)
    expect(screen.getByText('项目目录：项目根目录')).toBeInTheDocument()
  })

  it('选择项目目录时自动发现已有工程并进入导入确认', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    const root = new FakeDirectoryHandle('项目根目录')
    const port = makePort({
      pickRoot: async () => root,
      scan: async () => ({ bundles: [makeBundle()], errors: [] }),
    })
    render(<App harness={harness} directory={port} />)

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '选择项目目录' }))

    expect(await screen.findByRole('dialog', { name: '导入备份' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '确认导入' }))

    await waitFor(() => {
      expect(harness.getState().projects.map((p) => p.name)).toEqual(['导入工程'])
    })
    await ensureGearPanel(user)
    expect(screen.getByText('项目目录：项目根目录')).toBeInTheDocument()
  })

  it('本机已有工程时选择目录不会自动覆盖数据', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('本机工程')
    await harness.flush()
    const port = makePort({
      scan: async () => ({ bundles: [makeBundle()], errors: [] }),
    })
    render(<App harness={harness} directory={port} />)

    await screen.findByRole('button', { name: '本机工程' })
    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '选择项目目录' }))

    await waitFor(() => {
      expect(screen.getByText('项目目录：项目根目录')).toBeInTheDocument()
    })
    expect(screen.queryByRole('dialog', { name: '导入备份' })).not.toBeInTheDocument()
    expect(harness.getState().projects.map((p) => p.name)).toEqual(['本机工程'])
  })

  it('绑定目录后新建工程会自动写入工程子目录', async () => {
    const user = userEvent.setup()
    const root = new FakeDirectoryHandle('项目根目录')
    render(
      <App
        harness={createTestHarness()}
        directory={makePort({ pickRoot: async () => root })}
      />,
    )

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '选择项目目录' }))
    await waitFor(() => expect(screen.getByText('项目目录：项目根目录')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
    await user.type(screen.getByLabelText('工程名称'), '滨江厂房改造')
    await user.click(screen.getByRole('button', { name: '创建工程' }))

    await waitFor(
      () => {
        expect(root.children.has('滨江厂房改造')).toBe(true)
      },
      { timeout: 2500 },
    )
  })

  it('从项目文件夹导入工程', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    render(
      <App
        harness={harness}
        directory={makePort({ supported: () => false })}
      />,
    )

    await user.upload(screen.getByLabelText('选择项目文件夹'), [
      folderFile('项目根目录/导入工程/project.json', projectFileJson('p-folder', '导入工程')),
    ])

    expect(await screen.findByRole('dialog', { name: '导入备份' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '确认导入' }))

    await waitFor(() => {
      expect(harness.getState().projects.map((p) => p.name)).toEqual(['导入工程'])
    })
    expect(harness.getState().projects[0]?.directoryName).toBe('导入工程')
  })

  it('目录中没有工程数据时给出提示', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '从项目目录导入' }))

    expect(await screen.findByText('目录中没有找到工程数据')).toBeInTheDocument()
  })
})
