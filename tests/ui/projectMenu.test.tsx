import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

/** 建好一个工程 */
async function setupWithProject(user: ReturnType<typeof userEvent.setup>) {
  const harness = createTestHarness()
  render(<App harness={harness} />)

  await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
  await user.type(screen.getByLabelText('工程名称'), '滨江厂房改造')
  await user.click(screen.getByRole('button', { name: '创建工程' }))

  return harness
}

describe('工程菜单', () => {
  it('右键工程项呼出菜单', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await user.pointer({
      keys: '[MouseRight]',
      target: screen.getByRole('button', { name: '滨江厂房改造' }),
    })

    expect(screen.getByRole('menu', { name: '工程操作' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '重命名工程' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '删除工程' })).toBeInTheDocument()
  })

  it('更多操作按钮呼出同一菜单', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))

    expect(screen.getByRole('menu', { name: '工程操作' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '删除工程' })).toBeInTheDocument()
  })

  it('菜单中选择重命名后弹出名称表单', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))
    await user.click(screen.getByRole('menuitem', { name: '重命名工程' }))

    expect(screen.getByLabelText('工程名称')).toBeInTheDocument()
  })

  it('菜单中选择删除后弹出二次确认', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))
    await user.click(screen.getByRole('menuitem', { name: '删除工程' }))

    expect(screen.getByRole('dialog')).toHaveTextContent('此操作不可撤销')
  })

  it('菜单外的工程也能单独呼出菜单', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('甲工程')
    harness.createProject('乙工程')
    await harness.flush()
    render(<App harness={harness} />)

    await user.click(screen.getByRole('button', { name: '乙工程 的更多操作' }))
    await user.click(screen.getByRole('menuitem', { name: '重命名工程' }))
    await user.type(screen.getByLabelText('工程名称'), '丙工程')
    await user.click(screen.getByRole('button', { name: '保存' }))

    expect(screen.getByRole('button', { name: '丙工程' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '乙工程' })).not.toBeInTheDocument()
  })
})
