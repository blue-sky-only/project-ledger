import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { DirectoryPort } from '@/data/directoryPort'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'
import { FakeDirectoryHandle } from '../helpers/fakeDirectory'

/** 构造目录能力桩 */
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

/** 打开齿轮面板 */
async function openGearPanel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '数据与目录设置' }))
}

describe('齿轮面板', () => {
  it('点击齿轮展开面板并显示目录状态与操作', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)

    expect(screen.getByRole('menu', { name: '数据与目录' })).toBeInTheDocument()
    expect(screen.getByText('项目目录：未设置')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '导出备份' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '导入备份' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '从项目目录导入' })).toBeInTheDocument()
  })

  it('再次点击齿轮关闭面板', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)
    await openGearPanel(user)

    expect(screen.queryByRole('menu', { name: '数据与目录' })).not.toBeInTheDocument()
  })

  it('点击面板外部关闭面板', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)
    await user.click(screen.getByRole('button', { name: '新建工程' }))

    expect(screen.queryByRole('menu', { name: '数据与目录' })).not.toBeInTheDocument()
  })

  it('面板内不设关闭叉号', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)

    expect(screen.queryByRole('button', { name: '关闭' })).not.toBeInTheDocument()
  })

  it('不支持目录 API 时提供文件夹导入入口', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort({ supported: () => false })} />)

    await openGearPanel(user)

    expect(screen.getByText('当前浏览器不支持目录自动同步')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '从项目文件夹导入' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: '从项目目录导入' })).not.toBeInTheDocument()
  })

  it('目录状态不出现在侧栏常驻区域', () => {
    const { container } = render(<App harness={createTestHarness()} directory={makePort()} />)

    expect(container.querySelector('.project-rail')?.textContent).not.toContain('项目目录')
  })

  it('导出备份入口在齿轮面板内', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} directory={makePort()} />)

    await openGearPanel(user)

    expect(screen.getByRole('menuitem', { name: '导出备份' })).toBeInTheDocument()
  })
})
