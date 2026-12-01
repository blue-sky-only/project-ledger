import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

describe('工程栏布局', () => {
  it('底部固定条包含新建入口与齿轮入口', () => {
    render(<App harness={createTestHarness()} />)

    expect(screen.getByRole('button', { name: '新建工程' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '设置' })).toBeInTheDocument()
  })

  it('工程列表是独立滚动容器', () => {
    const { container } = render(<App harness={createTestHarness()} />)

    const list = container.querySelector('.project-rail__list')
    expect(list).not.toBeNull()
    expect(list?.className).toContain('project-rail__list')
  })

  it('侧栏不再常驻重命名、删除与备份按钮', () => {
    render(<App harness={createTestHarness()} />)

    expect(screen.queryByRole('button', { name: '重命名工程' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '删除工程' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '导出备份' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '导入备份' })).not.toBeInTheDocument()
  })

  it('窄屏提供当前工程的更多操作入口', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('滨江厂房改造')
    await harness.flush()
    render(<App harness={harness} />)

    await user.click(screen.getByRole('button', { name: '当前工程的更多操作' }))

    expect(screen.getByRole('menu', { name: '工程操作' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '重命名工程' })).toBeInTheDocument()
  })

  it('窄屏的更多操作入口在没有工程时禁用', () => {
    render(<App harness={createTestHarness()} />)

    expect(screen.getByRole('button', { name: '当前工程的更多操作' })).toBeDisabled()
  })

  it('工程名称提供完整名称的悬浮提示', async () => {
    const name = '这是一个很长的工程名称用于验证悬浮提示显示完整内容'
    const harness = createTestHarness()
    harness.createProject(name)
    await harness.flush()
    render(<App harness={harness} />)

    expect(screen.getByRole('button', { name })).toHaveAttribute('title', name)
  })
})

describe('工程列表排序交互', () => {
  it('每个工程项都有拖动手柄与无障碍名', async () => {
    const harness = createTestHarness()
    harness.createProject('滨江厂房改造')
    await harness.flush()
    render(<App harness={harness} />)

    expect(screen.getByRole('button', { name: '拖动 滨江厂房改造' })).toBeInTheDocument()
  })

  it('手柄聚焦后用方向键下移工程', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('工程一')
    harness.createProject('工程二')
    await harness.flush()
    render(<App harness={harness} />)

    const handle = screen.getByRole('button', { name: '拖动 工程一' })
    handle.focus()
    await user.keyboard('{ArrowDown}')

    expect(harness.getState().projects.map((project) => project.name)).toEqual(['工程二', '工程一'])
  })

  it('手柄聚焦后用方向键上移工程', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('工程一')
    harness.createProject('工程二')
    await harness.flush()
    render(<App harness={harness} />)

    const handle = screen.getByRole('button', { name: '拖动 工程二' })
    handle.focus()
    await user.keyboard('{ArrowUp}')

    expect(harness.getState().projects.map((project) => project.name)).toEqual(['工程二', '工程一'])
  })

  it('在边界按方向键不移动', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('工程一')
    harness.createProject('工程二')
    await harness.flush()
    render(<App harness={harness} />)

    const handle = screen.getByRole('button', { name: '拖动 工程一' })
    handle.focus()
    await user.keyboard('{ArrowUp}')

    expect(harness.getState().projects.map((project) => project.name)).toEqual(['工程一', '工程二'])
  })

  it('移动后通过 live region 播报新位置', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('工程一')
    harness.createProject('工程二')
    await harness.flush()
    const { container } = render(<App harness={harness} />)

    const handle = screen.getByRole('button', { name: '拖动 工程一' })
    handle.focus()
    await user.keyboard('{ArrowDown}')

    expect(container.querySelector('[aria-live="polite"]')?.textContent).toContain(
      '已将「工程一」移动到第 2 位，共 2 个工程',
    )
  })
})
