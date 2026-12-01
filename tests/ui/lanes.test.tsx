import { describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'
import type { LedgerStore } from '@/ui/store'

/** 建好一个含三条节点的路线 */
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

/** 在 React 渲染上下文中直接驱动 store，使界面同步更新 */
function actOn(action: () => void) {
  act(() => {
    action()
  })
}

/** 完成指定节点 */
function complete(store: LedgerStore, nodeId: string) {
  actOn(() => {
    store.markNodeCompleted(nodeId)
  })
}

/** 取得某条路线的进度条元素 */
function progressBarOf(trackName: string): HTMLElement {
  const section = document.querySelector(`[aria-label="${trackName}"]`)
  const bar = section?.querySelector('.track__progress')
  if (!bar) throw new Error(`找不到路线 ${trackName} 的进度条`)
  return bar as HTMLElement
}

/** 取得进度条的填充元素 */
function progressFillOf(trackName: string): HTMLElement {
  const fill = progressBarOf(trackName).querySelector('i')
  if (!fill) throw new Error(`找不到路线 ${trackName} 的进度条填充`)
  return fill as HTMLElement
}

describe('路线泳道与进度条', () => {
  it('方向键在路线内移动节点焦点', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    const first = screen.getByRole('button', { name: '基础验收' })
    const second = screen.getByRole('button', { name: '主体封顶' })

    first.focus()
    await user.keyboard('{ArrowRight}')
    expect(second).toHaveFocus()

    await user.keyboard('{ArrowLeft}')
    expect(first).toHaveFocus()
  })

  it('路线标题旁显示完成节点数与总数', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    expect(screen.getByText('0/3 完成')).toBeInTheDocument()
  })

  it('进度条填充比例为已完成节点占比', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    complete(harness, harness.getState().nodes[0]?.id ?? '')

    expect(progressFillOf('土建路线').style.width).toBe('33.33%')
  })

  it('全部完成后进度条填满', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    for (const node of harness.getState().nodes) {
      complete(harness, node.id)
    }

    expect(progressFillOf('土建路线').style.width).toBe('100%')
  })

  it('节点全部完成后显示 3/3 完成', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    for (const node of harness.getState().nodes) {
      complete(harness, node.id)
    }

    expect(screen.getByText('3/3 完成')).toBeInTheDocument()
  })

  it('路线含需重新确认节点时进度条标记为已回退', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    const nodes = harness.getState().nodes
    complete(harness, nodes[0]?.id ?? '')
    complete(harness, nodes[1]?.id ?? '')
    // 在已完成节点上新增未完成代办触发隐式回退
    actOn(() => {
      harness.addTodo(nodes[0]?.id ?? '', '复核测量记录')
    })

    expect(screen.getByText('已回退')).toBeInTheDocument()
    expect(progressBarOf('土建路线')).toHaveClass('track__progress--recheck')
  })

  it('进度条带有无障碍进度语义', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    complete(harness, harness.getState().nodes[0]?.id ?? '')

    const bar = progressBarOf('土建路线')
    expect(bar).toHaveAttribute('role', 'progressbar')
    expect(bar).toHaveAttribute('aria-valuenow', '1')
    expect(bar).toHaveAttribute('aria-valuemin', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '3')
  })

  it('已完成段落的连接线为完成色', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    complete(harness, harness.getState().nodes[0]?.id ?? '')

    const pipes = document.querySelectorAll('.node-chain__pipe')
    expect(pipes[0]).toHaveClass('node-chain__pipe--done')
  })

  it('逾期节点标记为逾期', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    actOn(() => {
      harness.updateNode(harness.getState().nodes[0]?.id ?? '', { dueDate: '2020-01-01' })
    })

    expect(screen.getByText(/已逾期/)).toBeInTheDocument()
  })

  it('未逾期节点不标记逾期', async () => {
    const user = userEvent.setup()
    const harness = await setupWithNodes(user)

    actOn(() => {
      harness.updateNode(harness.getState().nodes[0]?.id ?? '', { dueDate: '2099-01-01' })
    })

    expect(screen.queryByText(/已逾期/)).not.toBeInTheDocument()
  })

  it('节点标题按钮以 title 属性保留完整标题', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    const title = screen.getByRole('button', { name: '基础验收' })
    expect(title).toHaveAttribute('title', '基础验收')
  })
})
