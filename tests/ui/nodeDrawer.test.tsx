import { describe, expect, it } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

/** 建好一个含三个节点的路线 */
async function setupWithNodes(user: ReturnType<typeof userEvent.setup>) {
  const harness = createTestHarness()
  render(<App harness={harness} />)

  await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
  await user.type(screen.getByLabelText('工程名称'), '滨江厂房改造')
  await user.click(screen.getByRole('button', { name: '创建工程' }))

  await user.click(screen.getByRole('button', { name: '新建路线' }))
  await user.type(screen.getByLabelText('路线名称'), '土建路线')
  await user.click(screen.getByRole('button', { name: '创建路线' }))

  for (const title of ['基础验收', '主体封顶', '设备进场']) {
    await user.click(screen.getByRole('button', { name: '新建节点' }))
    await user.type(screen.getByLabelText('节点名称'), title)
    await user.click(screen.getByRole('button', { name: '创建节点' }))
  }

  return harness
}

/** 在 React 渲染上下文中驱动 store */
function actOn(action: () => void) {
  act(() => {
    action()
  })
}

/** 打开某个节点的详情抽屉 */
async function openDrawer(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(screen.getByRole('button', { name: title }))
  await waitFor(() => expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument())
}

describe('节点详情抽屉的操作区', () => {
  it('切换节点时显示新节点内容，且不会把旧标题写回', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    await openDrawer(user, '基础验收')

    // 抽屉保持打开，直接点击另一个节点。
    await user.click(screen.getByRole('button', { name: '主体封顶' }))
    await waitFor(() => expect(screen.getByRole('dialog', { name: '主体封顶' })).toBeInTheDocument())

    expect(screen.getByLabelText('节点标题')).toHaveValue('主体封顶')

    // 失焦不应把上一个节点的标题写入新节点。
    await user.tab()
    expect(harness.getState().nodes.map((n) => n.title)).toEqual([
      '基础验收',
      '主体封顶',
      '设备进场',
    ])
  })

  it('可以编辑代办标题', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)
    await openDrawer(user, '基础验收')

    await user.click(screen.getByRole('button', { name: '新增代办' }))
    await user.type(screen.getByLabelText('代办内容'), '复核测量记录')
    await user.click(screen.getByRole('button', { name: '添加代办' }))

    await user.click(screen.getByRole('button', { name: '编辑代办 复核测量记录' }))
    const input = screen.getByLabelText('代办内容')
    await user.clear(input)
    await user.type(input, '复核地基检测报告')
    await user.click(screen.getByRole('button', { name: '保存' }))

    expect(screen.getByText('复核地基检测报告')).toBeInTheDocument()
    expect(screen.queryByText('复核测量记录')).not.toBeInTheDocument()
  })

  it('代办标题为空时提示且不保存', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)
    await openDrawer(user, '基础验收')

    await user.click(screen.getByRole('button', { name: '新增代办' }))
    await user.type(screen.getByLabelText('代办内容'), '复核测量记录')
    await user.click(screen.getByRole('button', { name: '添加代办' }))

    await user.click(screen.getByRole('button', { name: '编辑代办 复核测量记录' }))
    await user.clear(screen.getByLabelText('代办内容'))
    await user.click(screen.getByRole('button', { name: '保存' }))

    expect(screen.getByText('标题不能为空')).toBeInTheDocument()
    expect(harness.getState().todos[0]?.title).toBe('复核测量记录')
  })

  it('可以编辑问题标题', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)
    await openDrawer(user, '基础验收')

    await user.click(screen.getByRole('button', { name: '新增问题' }))
    await user.type(screen.getByLabelText('问题标题'), '临时用电未接驳')
    await user.click(screen.getByRole('button', { name: '添加问题' }))

    await user.click(screen.getByRole('button', { name: '编辑问题 临时用电未接驳' }))
    const input = screen.getByLabelText('问题标题')
    await user.clear(input)
    await user.type(input, '临时用电已接驳')
    await user.click(screen.getByRole('button', { name: '保存' }))

    expect(screen.getByText('临时用电已接驳')).toBeInTheDocument()
    expect(screen.queryByText('临时用电未接驳')).not.toBeInTheDocument()
  })

  it('进行中的节点显示标记完成按钮', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await openDrawer(user, '基础验收')

    expect(screen.getByRole('button', { name: '标记完成' })).toBeInTheDocument()
  })

  it('条件不满足时标记完成按钮禁用并说明缺什么', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await openDrawer(user, '基础验收')
    await user.click(screen.getByRole('button', { name: '新增代办' }))
    await user.type(screen.getByLabelText('代办内容'), '复核测量记录')
    await user.click(screen.getByRole('button', { name: '添加代办' }))

    const button = screen.getByRole('button', { name: '标记完成' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('title', '还有 1 项代办未完成，0 个问题未解决')
  })

  it('代办全部完成且无未解决问题时可标记完成', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await openDrawer(user, '基础验收')
    const button = screen.getByRole('button', { name: '标记完成' })
    expect(button).toBeEnabled()
  })

  it('标记完成后推进点移到下一个节点', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await openDrawer(user, '基础验收')
    await user.click(screen.getByRole('button', { name: '标记完成' }))

    const statuses = [...document.querySelectorAll('.node-block__status')].map((e) => e.textContent)
    expect(statuses).toEqual(['已完成', '进行中', '未开始'])
  })

  it('已完成的节点显示回退按钮', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    actOn(() => {
      harness.markNodeCompleted(harness.getState().nodes[0]?.id ?? '')
    })

    await openDrawer(user, '基础验收')

    expect(screen.getByRole('button', { name: '回退此节点' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '标记完成' })).not.toBeInTheDocument()
  })

  it('回退需要填写原因，为空时确认按钮禁用', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    actOn(() => {
      harness.markNodeCompleted(harness.getState().nodes[0]?.id ?? '')
    })

    await openDrawer(user, '基础验收')
    await user.click(screen.getByRole('button', { name: '回退此节点' }))

    expect(screen.getByRole('button', { name: '确认回退' })).toBeDisabled()
  })

  it('填写原因后可确认回退', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    actOn(() => {
      harness.markNodeCompleted(harness.getState().nodes[0]?.id ?? '')
    })

    await openDrawer(user, '基础验收')
    await user.click(screen.getByRole('button', { name: '回退此节点' }))
    await user.type(screen.getByLabelText('回退原因'), '发现基础验收有遗漏')
    await user.click(screen.getByRole('button', { name: '确认回退' }))

    const statuses = [...document.querySelectorAll('.node-block__status')].map((e) => e.textContent)
    expect(statuses[0]).toBe('进行中')
  })

  it('回退原因写入节点并在抽屉中可见', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    actOn(() => {
      harness.markNodeCompleted(harness.getState().nodes[0]?.id ?? '')
    })

    await openDrawer(user, '基础验收')
    await user.click(screen.getByRole('button', { name: '回退此节点' }))
    await user.type(screen.getByLabelText('回退原因'), '发现基础验收有遗漏')
    await user.click(screen.getByRole('button', { name: '确认回退' }))

    expect(screen.getByText(/发现基础验收有遗漏/)).toBeInTheDocument()
  })

  it('未开始的节点不显示完成类按钮', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await openDrawer(user, '主体封顶')

    expect(screen.queryByRole('button', { name: '标记完成' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '确认完成' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '回退此节点' })).not.toBeInTheDocument()
  })

  it('需重新确认的节点显示确认完成按钮', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    const nodes = harness.getState().nodes
    actOn(() => {
      harness.markNodeCompleted(nodes[0]?.id ?? '')
    })
    actOn(() => {
      harness.markNodeCompleted(nodes[1]?.id ?? '')
    })
    // 在第一个节点上新增未完成代办，使第二个节点变为需重新确认
    actOn(() => {
      harness.addTodo(nodes[0]?.id ?? '', '复核测量记录')
    })

    // 第一个节点必须真把代办做完才能重新完成，完成后第二个节点进入恢复链
    const todoId = harness.getState().todos[0]?.id ?? ''
    actOn(() => {
      harness.toggleTodo(todoId, true)
    })
    actOn(() => {
      harness.markNodeCompleted(nodes[0]?.id ?? '')
    })

    await openDrawer(user, '主体封顶')

    expect(screen.getByRole('button', { name: '确认完成' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '标记完成' })).not.toBeInTheDocument()
  })

  it('确认完成后节点变为已完成', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    const nodes = harness.getState().nodes
    actOn(() => {
      harness.markNodeCompleted(nodes[0]?.id ?? '')
    })
    actOn(() => {
      harness.markNodeCompleted(nodes[1]?.id ?? '')
    })
    actOn(() => {
      harness.addTodo(nodes[0]?.id ?? '', '复核测量记录')
    })
    const todoId = harness.getState().todos[0]?.id ?? ''
    actOn(() => {
      harness.toggleTodo(todoId, true)
    })
    actOn(() => {
      harness.markNodeCompleted(nodes[0]?.id ?? '')
    })

    await openDrawer(user, '主体封顶')
    await user.click(screen.getByRole('button', { name: '确认完成' }))

    const statuses = [...document.querySelectorAll('.node-block__status')].map((e) => e.textContent)
    expect(statuses[1]).toBe('已完成')
  })

  it('回退后的节点必须真把代办做完才能重新完成', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    const nodes = harness.getState().nodes
    actOn(() => {
      harness.markNodeCompleted(nodes[0]?.id ?? '')
    })
    actOn(() => {
      harness.addTodo(nodes[0]?.id ?? '', '复核测量记录')
    })

    // 代办未完成时无法重新完成
    expect(harness.markNodeCompleted(nodes[0]?.id ?? '').ok).toBe(false)

    // 勾掉代办后可以完成
    const todoId = harness.getState().todos[0]?.id ?? ''
    actOn(() => {
      harness.toggleTodo(todoId, true)
    })
    actOn(() => {
      harness.markNodeCompleted(nodes[0]?.id ?? '')
    })

    const node = harness.getState().nodes.find((n) => n.id === nodes[0]?.id)
    expect(node?.status).toBe('completed')
  })

  it('Esc 关闭抽屉', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await openDrawer(user, '基础验收')
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: '基础验收' })).not.toBeInTheDocument()
  })

  it('抽屉打开时焦点移入抽屉内', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await openDrawer(user, '基础验收')

    const drawer = screen.getByRole('dialog', { name: '基础验收' })
    expect(drawer).toContainElement(document.activeElement as HTMLElement)
  })

  it('抽屉关闭后焦点回到触发的节点块', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    const trigger = screen.getByRole('button', { name: '基础验收' })
    await user.click(trigger)
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: '基础验收' })).toBeInTheDocument(),
    )

    await user.keyboard('{Escape}')

    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })
})
