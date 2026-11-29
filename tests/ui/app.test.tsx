import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

/**
 * 界面层测试的统一入口：用内存仓储驱动 App，
 * 避免测试依赖真实 IndexedDB。
 */
describe('应用外壳', () => {
  it('无任何项目时展示空状态引导', () => {
    render(<App harness={createTestHarness()} />)

    expect(screen.getByText('还没有工程')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '新建第一个工程' })).toBeInTheDocument()
  })

  it('空状态说明中提到新建工程', () => {
    render(<App harness={createTestHarness()} />)

    expect(screen.getByText(/新建一个工程/)).toBeInTheDocument()
  })

  it('项目栏标题为工程', () => {
    render(<App harness={createTestHarness()} />)

    expect(screen.getByText('工程')).toBeInTheDocument()
  })

  it('新建工程后展示项目栏与路线空状态', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} />)

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
    await user.type(screen.getByLabelText('工程名称'), '滨江厂房改造')
    await user.click(screen.getByRole('button', { name: '创建工程' }))

    expect(screen.queryByText('还没有工程')).not.toBeInTheDocument()
    expect(screen.getByText('这条工程还没有路线')).toBeInTheDocument()
  })

  it('工程名为空时提示标题不能为空且不创建', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} />)

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
    await user.type(screen.getByLabelText('工程名称'), '   ')
    await user.click(screen.getByRole('button', { name: '创建工程' }))

    expect(screen.getByText('标题不能为空')).toBeInTheDocument()
    // 取消表单后应回到空状态，说明工程并未被创建。
    await user.click(screen.getByRole('button', { name: '取消' }))
    expect(screen.getByText('还没有工程')).toBeInTheDocument()
  })

  it('创建工程时去除工程名首尾空格', async () => {
    const user = userEvent.setup()
    render(<App harness={createTestHarness()} />)

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
    await user.type(screen.getByLabelText('工程名称'), '  滨江厂房改造  ')
    await user.click(screen.getByRole('button', { name: '创建工程' }))

    expect(screen.getByRole('button', { name: '滨江厂房改造' })).toBeInTheDocument()
  })

  it('新建路线后展示节点空状态', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    render(<App harness={harness} />)

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
    await user.type(screen.getByLabelText('工程名称'), '滨江厂房改造')
    await user.click(screen.getByRole('button', { name: '创建工程' }))

    await user.click(screen.getByRole('button', { name: '新建路线' }))
    await user.type(screen.getByLabelText('路线名称'), '土建路线')
    await user.click(screen.getByRole('button', { name: '创建路线' }))

    expect(screen.getByText('这条路线还没有节点')).toBeInTheDocument()
  })

  it('工程下拉选择可切换工程', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    render(<App harness={harness} />)

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
    await user.type(screen.getByLabelText('工程名称'), '工程一')
    await user.click(screen.getByRole('button', { name: '创建工程' }))

    await user.click(screen.getByRole('button', { name: '新建工程' }))
    await user.type(screen.getByLabelText('工程名称'), '工程二')
    await user.click(screen.getByRole('button', { name: '创建工程' }))

    const firstId = harness.getState().projects[0]?.id ?? ''
    await user.selectOptions(screen.getByLabelText('选择工程'), firstId)

    expect(harness.getState().selectedProjectId).toBe(firstId)
  })

  it('切换工程后泳道区内容随之切换', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    render(<App harness={harness} />)

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
    await user.type(screen.getByLabelText('工程名称'), '工程一')
    await user.click(screen.getByRole('button', { name: '创建工程' }))

    await user.click(screen.getByRole('button', { name: '新建路线' }))
    await user.type(screen.getByLabelText('路线名称'), '路线甲')
    await user.click(screen.getByRole('button', { name: '创建路线' }))

    await user.click(screen.getByRole('button', { name: '新建工程' }))
    await user.type(screen.getByLabelText('工程名称'), '工程二')
    await user.click(screen.getByRole('button', { name: '创建工程' }))

    expect(screen.queryByText('路线甲')).not.toBeInTheDocument()
  })
})
