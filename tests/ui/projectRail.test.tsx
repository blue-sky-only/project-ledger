import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

describe('工程栏布局', () => {
  it('底部固定条包含新建入口与齿轮入口', () => {
    render(<App harness={createTestHarness()} />)

    expect(screen.getByRole('button', { name: '新建工程' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '数据与目录设置' })).toBeInTheDocument()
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
})
