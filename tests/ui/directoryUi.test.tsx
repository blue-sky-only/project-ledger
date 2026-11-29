import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ProjectBundle } from '@/data/backup'
import type { DirectoryPort } from '@/data/directoryPort'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'
import { FakeDirectoryHandle } from '../helpers/fakeDirectory'

function makeBundle(): ProjectBundle {
  return {
    project: {
      id: 'p-dir',
      name: '导入工程',
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z',
    },
    tracks: [],
    nodes: [],
    todos: [],
    issues: [],
  }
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

describe('项目目录界面', () => {
  it('浏览器不支持目录时隐藏目录入口', () => {
    render(<App harness={createTestHarness()} directory={makePort({ supported: () => false })} />)

    expect(screen.queryByText(/项目目录/)).not.toBeInTheDocument()
  })

  it('支持目录时展示入口，选择后显示目录名', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    expect(screen.getByText('项目目录：未设置')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '选择项目目录' }))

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

    await user.click(screen.getByRole('button', { name: '从项目目录导入' }))

    expect(await screen.findByRole('dialog', { name: '导入备份' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '确认导入' }))

    await waitFor(() => {
      expect(harness.getState().projects.map((p) => p.name)).toEqual(['导入工程'])
    })
    expect(screen.getByText('项目目录：项目根目录')).toBeInTheDocument()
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

    await user.click(screen.getByRole('button', { name: '选择项目目录' }))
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

  it('目录中没有工程数据时给出提示', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await user.click(screen.getByRole('button', { name: '从项目目录导入' }))

    expect(await screen.findByText('目录中没有找到工程数据')).toBeInTheDocument()
  })
})
