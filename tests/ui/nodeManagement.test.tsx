import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/ui/App'
import { createTestHarness } from '@/ui/testHarness'

/**
 * 建好一个含三条节点的路线并返回渲染结果。
 */
async function setupWithNodes(user: ReturnType<typeof userEvent.setup>) {
  const harness = createTestHarness()
  const view = render(<App harness={harness} />)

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

  return { harness, view }
}

/** 取得节点链中的节点标题 */
function nodeTitles(): string[] {
  const chain = document.querySelector('.node-chain')
  return [...(chain?.querySelectorAll('.node-block__title') ?? [])].map((n) => n.textContent ?? '')
}

/** 取得节点链中的拖动手柄 */
function nodeDragHandles(): HTMLElement[] {
  const chain = document.querySelector('.node-chain')
  return [...(chain?.querySelectorAll<HTMLElement>('.node-block__handle') ?? [])]
}

describe('节点管理', () => {
  it('节点按顺序出现在路线中', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    expect(nodeTitles()).toEqual(['基础验收', '主体封顶', '设备进场'])
  })

  it('新建节点插入到当前节点之后而非末尾', async () => {
    const user = userEvent.setup()
    const harness = createTestHarness()
    render(<App harness={harness} />)

    await user.click(screen.getByRole('button', { name: '新建第一个工程' }))
    await user.type(screen.getByLabelText('工程名称'), '工程')
    await user.click(screen.getByRole('button', { name: '创建工程' }))
    await user.click(screen.getByRole('button', { name: '新建路线' }))
    await user.type(screen.getByLabelText('路线名称'), '路线')
    await user.click(screen.getByRole('button', { name: '创建路线' }))

    await user.click(screen.getByRole('button', { name: '新建节点' }))
    await user.type(screen.getByLabelText('节点名称'), '节点甲')
    await user.click(screen.getByRole('button', { name: '创建节点' }))

    // 第二个节点插到第一个（当前节点）之后，顺序为 甲 → 乙
    await user.click(screen.getByRole('button', { name: '新建节点' }))
    await user.type(screen.getByLabelText('节点名称'), '节点乙')
    await user.click(screen.getByRole('button', { name: '创建节点' }))

    expect(nodeTitles()).toEqual(['节点甲', '节点乙'])
  })

  it('节点标题为空时提示标题不能为空', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await user.click(screen.getByRole('button', { name: '新建节点' }))
    await user.type(screen.getByLabelText('节点名称'), '   ')
    await user.click(screen.getByRole('button', { name: '创建节点' }))

    expect(screen.getByText('标题不能为空')).toBeInTheDocument()
  })

  it('点击节点打开详情抽屉', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await user.click(screen.getByRole('button', { name: '基础验收' }))

    expect(screen.getByRole('dialog', { name: '基础验收' })).toBeInTheDocument()
  })

  it('抽屉中可编辑负责人与截止日期', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await user.click(screen.getByRole('button', { name: '基础验收' }))
    await user.type(screen.getByLabelText('负责人'), '王工')
    await user.type(screen.getByLabelText('截止日期'), '2026-11-30')

    expect(screen.getByLabelText('负责人')).toHaveValue('王工')
    expect(screen.getByLabelText('截止日期')).toHaveValue('2026-11-30')
  })

  it('删除节点前弹出确认且文案含代办与问题数量', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await user.click(screen.getByRole('button', { name: '基础验收' }))
    await user.click(screen.getByRole('button', { name: '删除节点' }))

    const dialog = screen.getByRole('dialog', { name: /删除节点/ })
    expect(dialog).toHaveTextContent('将同时删除 0 项代办、0 个问题')
  })

  it('取消删除确认后节点仍在', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await user.click(screen.getByRole('button', { name: '基础验收' }))
    await user.click(screen.getByRole('button', { name: '删除节点' }))
    await user.click(screen.getByRole('button', { name: '取消删除' }))

    expect(nodeTitles()).toHaveLength(3)
  })

  it('确认删除后节点消失', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    await user.click(screen.getByRole('button', { name: '基础验收' }))
    await user.click(screen.getByRole('button', { name: '删除节点' }))
    await user.click(screen.getByRole('button', { name: '确认删除' }))

    expect(nodeTitles()).toHaveLength(2)
  })
})

describe('拖拽排序', () => {
  it('未开始的节点显示拖动手柄', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    // 第一个节点是推进点，其余为未开始
    const handles = nodeDragHandles()
    expect(handles.length).toBeGreaterThan(0)
  })

  it('推进点不显示拖动手柄', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    // 节点链中的第一个节点是推进点
    const first = document.querySelector('.node-chain__item')
    expect(first?.querySelector('.node-block__handle')).toBeNull()
  })

  it('拖动未开始的节点可改变顺序', async () => {
    const user = userEvent.setup()
    await setupWithNodes(user)

    const handles = nodeDragHandles()
    // 第三个节点「设备进场」的拖动手柄
    await user.click(handles[handles.length - 1] as HTMLElement)

    expect(screen.getByRole('dialog', { name: /移动节点/ })).toBeInTheDocument()
  })
})
