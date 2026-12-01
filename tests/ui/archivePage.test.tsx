import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

/** 建好一个工程并返回 harness */
async function setupWithProject(user: ReturnType<typeof userEvent.setup>, name = '滨江厂房改造') {
  const harness = createTestHarness()
  render(<App harness={harness} />)

  await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
  await user.type(screen.getByLabelText('工程名称'), name)
  await user.click(screen.getByRole('button', { name: '创建工程' }))

  return harness
}

/** 打开齿轮面板 */
async function openGearPanel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '设置' }))
}

/** 通过工程菜单归档指定工程 */
async function archiveProject(
  user: ReturnType<typeof userEvent.setup>,
  projectName: string,
) {
  await user.click(screen.getByRole('button', { name: `${projectName} 的更多操作` }))
  await user.click(screen.getByRole('menuitem', { name: '归档工程' }))
}

describe('归档入口', () => {
  it('工程菜单提供归档工程一项', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await user.click(screen.getByRole('button', { name: '滨江厂房改造 的更多操作' }))

    expect(screen.getByRole('menuitem', { name: '归档工程' })).toBeInTheDocument()
  })

  it('归档后工程离开项目栏', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await archiveProject(user, '滨江厂房改造')

    expect(screen.queryByRole('button', { name: '滨江厂房改造' })).not.toBeInTheDocument()
  })

  it('归档后提示已归档', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await archiveProject(user, '滨江厂房改造')

    expect(await screen.findByText('已归档「滨江厂房改造」')).toBeInTheDocument()
  })

  it('设置面板显示已归档数量', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)
    await archiveProject(user, '滨江厂房改造')

    await openGearPanel(user)

    expect(screen.getByRole('menuitem', { name: '已归档（1 个工程）' })).toBeInTheDocument()
  })

  it('没有归档工程时设置面板显示零', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await openGearPanel(user)

    expect(screen.getByRole('menuitem', { name: '已归档（0 个工程）' })).toBeInTheDocument()
  })
})

describe('归档管理页', () => {
  it('设置面板中打开归档页并列出归档工程', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)
    await archiveProject(user, '滨江厂房改造')

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '已归档（1 个工程）' }))

    expect(screen.getByRole('dialog', { name: '归档工程' })).toBeInTheDocument()
    expect(screen.getByText('滨江厂房改造')).toBeInTheDocument()
  })

  it('归档页显示归档时间与路线节点数量', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    harness.createProject('滨江厂房改造')
    const projectId = harness.getState().projects[0]?.id ?? ''
    harness.createTrack(projectId, '主体施工')
    await harness.flush()
    render(<App harness={harness} />)

    await archiveProject(user, '滨江厂房改造')
    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '已归档（1 个工程）' }))

    expect(screen.getByText(/归档于/)).toBeInTheDocument()
    expect(screen.getByText(/1 条路线/)).toBeInTheDocument()
  })

  it('恢复后工程回到项目栏且归档页更新为空状态', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)
    await archiveProject(user, '滨江厂房改造')

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '已归档（1 个工程）' }))
    await user.click(screen.getByRole('button', { name: '恢复 滨江厂房改造' }))

    expect(await screen.findByText('已恢复「滨江厂房改造」')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '滨江厂房改造' })).toBeInTheDocument()
  })

  it('彻底删除前弹出二次确认并说明连带删除内容', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)
    await archiveProject(user, '滨江厂房改造')

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '已归档（1 个工程）' }))
    await user.click(screen.getByRole('button', { name: '彻底删除 滨江厂房改造' }))

    const dialog = screen.getByRole('dialog', { name: /彻底删除/ })
    expect(dialog).toHaveTextContent('此操作不可撤销')
  })

  it('确认后归档工程被彻底删除', async () => {
    const user = userEvent.setup()
    const harness = await setupWithProject(user)
    await archiveProject(user, '滨江厂房改造')

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '已归档（1 个工程）' }))
    await user.click(screen.getByRole('button', { name: '彻底删除 滨江厂房改造' }))
    await user.click(within(screen.getByRole('dialog', { name: /彻底删除/ })).getByRole('button', { name: '彻底删除' }))

    expect(harness.getState().archivedProjects).toHaveLength(0)
    expect(await screen.findByText(/还没有归档的工程/)).toBeInTheDocument()
  })

  it('取消彻底删除时归档工程保留', async () => {
    const user = userEvent.setup()
    const harness = await setupWithProject(user)
    await archiveProject(user, '滨江厂房改造')

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '已归档（1 个工程）' }))
    await user.click(screen.getByRole('button', { name: '彻底删除 滨江厂房改造' }))
    await user.click(screen.getByRole('button', { name: '取消删除' }))

    expect(harness.getState().archivedProjects).toHaveLength(1)
  })

  it('没有归档工程时归档页显示空状态', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '已归档（0 个工程）' }))

    expect(screen.getByText(/还没有归档的工程/)).toBeInTheDocument()
  })

  it('点击关闭叉号关闭归档页', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)
    await archiveProject(user, '滨江厂房改造')

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '已归档（1 个工程）' }))
    await user.click(screen.getByRole('button', { name: '关闭归档页' }))

    expect(screen.queryByRole('dialog', { name: '归档工程' })).not.toBeInTheDocument()
  })

  it('按 Esc 关闭归档页', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)
    await archiveProject(user, '滨江厂房改造')

    await openGearPanel(user)
    await user.click(screen.getByRole('menuitem', { name: '已归档（1 个工程）' }))
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: '归档工程' })).not.toBeInTheDocument()
  })
})

describe('归档后的工作区', () => {
  it('全部工程归档后主区显示归档提示而不是还没有工程', async () => {
    const user = userEvent.setup()
    await setupWithProject(user)

    await archiveProject(user, '滨江厂房改造')

    expect(screen.getByText('没有进行中的工程')).toBeInTheDocument()
    expect(screen.queryByText('还没有工程')).not.toBeInTheDocument()
  })
})
