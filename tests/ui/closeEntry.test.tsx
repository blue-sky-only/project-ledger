import { describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

/**
 * 浮层与抽屉内展开表单的关闭入口。
 *
 * 覆盖两类界面：页面上的弹出层（新建节点浮层、删除确认框）
 * 与抽屉内就地展开的表单（解决说明、新增问题、编辑问题、回退原因）。
 * 每一处都要有右上角的关闭按钮，并支持 Esc 关闭。
 */

/** 建好一个工程、一条路线与一个节点 */
async function setupWithNode(user: ReturnType<typeof userEvent.setup>) {
  const harness = createTestHarness()
  render(<App harness={harness} />)

  await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
  await user.type(screen.getByLabelText('工程名称'), '滨江厂房改造')
  await user.click(screen.getByRole('button', { name: '创建工程' }))

  await user.click(screen.getByRole('button', { name: '新建路线' }))
  await user.type(screen.getByLabelText('路线名称'), '土建路线')
  await user.click(screen.getByRole('button', { name: '创建路线' }))

  await user.click(screen.getByRole('button', { name: '新建节点' }))
  await user.type(screen.getByLabelText('节点名称'), '基础验收')
  await user.click(screen.getByRole('button', { name: '创建节点' }))

  return harness
}

/** 打开节点抽屉并新增一个问题 */
async function setupWithIssue(user: ReturnType<typeof userEvent.setup>) {
  const harness = await setupWithNode(user)

  await user.click(screen.getByRole('button', { name: '基础验收' }))
  await user.click(screen.getByRole('button', { name: '新增问题' }))
  await user.type(screen.getByLabelText('问题标题'), '临时用电未接驳')
  await user.click(screen.getByRole('button', { name: '添加问题' }))

  return harness
}

describe('弹出层的关闭入口', () => {
  it('新建节点浮层右上角有关闭按钮，点击后关闭浮层且不创建节点', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNode(user)

    await user.click(screen.getByRole('button', { name: '新建节点' }))

    const close = screen.getByRole('button', { name: '关闭名称表单' })
    expect(close).toBeInTheDocument()

    await user.click(close)

    expect(screen.queryByLabelText('节点名称')).not.toBeInTheDocument()
    expect(harness.getState().nodes.map((node) => node.title)).toEqual(['基础验收'])
  })

  it('新建节点浮层按 Esc 可关闭', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNode(user)

    await user.click(screen.getByRole('button', { name: '新建节点' }))
    await user.keyboard('{Escape}')

    expect(screen.queryByLabelText('节点名称')).not.toBeInTheDocument()
    expect(harness.getState().nodes.map((node) => node.title)).toEqual(['基础验收'])
  })

  it('删除确认框右上角有关闭按钮，点击后取消删除且节点仍在', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNode(user)

    await user.click(screen.getByRole('button', { name: '基础验收' }))
    await user.click(screen.getByRole('button', { name: '删除节点' }))

    const close = screen.getByRole('button', { name: '关闭确认框' })
    expect(close).toBeInTheDocument()

    await user.click(close)

    expect(screen.queryByRole('dialog', { name: /删除节点/ })).not.toBeInTheDocument()
    expect(harness.getState().nodes.map((node) => node.title)).toEqual(['基础验收'])
  })

  it('删除确认框按 Esc 可取消删除', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNode(user)

    await user.click(screen.getByRole('button', { name: '基础验收' }))
    await user.click(screen.getByRole('button', { name: '删除节点' }))
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: /删除节点/ })).not.toBeInTheDocument()
    expect(harness.getState().nodes.map((node) => node.title)).toEqual(['基础验收'])
  })
})

describe('抽屉内展开表单的关闭入口', () => {
  it('解决说明表单右上角有关闭按钮，点击后收起表单且问题仍未解决', async () => {
    const user = userEvent.setup()
    const harness = await setupWithIssue(user)

    await user.click(screen.getByRole('button', { name: '标记解决' }))

    const close = screen.getByRole('button', { name: '关闭解决说明' })
    expect(close).toBeInTheDocument()

    await user.click(close)

    expect(screen.queryByLabelText('解决说明')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '标记解决' })).toBeInTheDocument()
    expect(harness.getState().issues[0]?.status).toBe('open')
  })

  it('展开解决说明后按 Esc 收起表单且抽屉保持打开', async () => {
    const user = userEvent.setup()
    const harness = await setupWithIssue(user)

    await user.click(screen.getByRole('button', { name: '标记解决' }))
    await user.keyboard('{Escape}')

    expect(screen.queryByLabelText('解决说明')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: '基础验收' })).toBeInTheDocument()
    expect(harness.getState().issues[0]?.status).toBe('open')
  })

  it('新增问题表单右上角有关闭按钮，点击后收起表单且不新增问题', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNode(user)

    await user.click(screen.getByRole('button', { name: '基础验收' }))
    await user.click(screen.getByRole('button', { name: '新增问题' }))

    const close = screen.getByRole('button', { name: '关闭新增问题' })
    expect(close).toBeInTheDocument()

    await user.click(close)

    expect(screen.queryByLabelText('问题标题')).not.toBeInTheDocument()
    expect(harness.getState().issues).toHaveLength(0)
  })

  it('编辑问题表单右上角有关闭按钮，点击后收起表单且标题不变', async () => {
    const user = userEvent.setup()
    const harness = await setupWithIssue(user)

    await user.click(screen.getByRole('button', { name: '编辑问题 临时用电未接驳' }))

    const close = screen.getByRole('button', { name: '关闭问题编辑' })
    expect(close).toBeInTheDocument()

    await user.click(close)

    expect(screen.queryByLabelText('问题标题')).not.toBeInTheDocument()
    expect(harness.getState().issues[0]?.title).toBe('临时用电未接驳')
  })

  it('回退原因表单按 Esc 收起表单且不执行回退', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNode(user)

    await user.click(screen.getByRole('button', { name: '基础验收' }))
    await user.click(screen.getByRole('button', { name: '标记完成' }))
    await waitFor(() =>
      expect(harness.getState().nodes[0]?.status).toBe('completed'),
    )

    await user.click(screen.getByRole('button', { name: '基础验收' }))
    await user.click(screen.getByRole('button', { name: '回退此节点' }))
    await user.keyboard('{Escape}')

    expect(screen.queryByLabelText('回退原因')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: '基础验收' })).toBeInTheDocument()
    expect(harness.getState().nodes[0]?.status).toBe('completed')
  })
})
