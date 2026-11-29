import { describe, expect, it } from 'vitest'
import { rollbackTo } from '@/domain/rollback'
import type { Node } from '@/domain/types'

function makeNode(partial: Partial<Node> & { id: string; order: number }): Node {
  return {
    trackId: 'track-1',
    title: partial.id,
    status: 'pending',
    awaitingConfirm: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

/** 按 id 取节点，便于断言 */
function nodeOf(nodes: readonly Node[], id: string): Node {
  const found = nodes.find((n) => n.id === id)
  if (!found) throw new Error(`找不到节点 ${id}`)
  return found
}

describe('rollbackTo', () => {
  it('目标节点变为 active 且 awaitingConfirm 为 false', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'completed' })]

    const result = rollbackTo(nodes, 'a', '发现基础验收有遗漏')

    expect(nodeOf(result, 'a').status).toBe('active')
    expect(nodeOf(result, 'a').awaitingConfirm).toBe(false)
  })

  it('目标节点之后的 completed 节点全部变为 recheck', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'completed' }),
      makeNode({ id: 'c', order: 2, status: 'completed' }),
    ]

    const result = rollbackTo(nodes, 'a', '原因')

    expect(nodeOf(result, 'b').status).toBe('recheck')
    expect(nodeOf(result, 'c').status).toBe('recheck')
  })

  it('目标节点之后的 active 节点变为 recheck', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
    ]

    const result = rollbackTo(nodes, 'a', '原因')

    expect(nodeOf(result, 'b').status).toBe('recheck')
  })

  it('目标节点之后的 pending 节点保持 pending', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
    ]

    const result = rollbackTo(nodes, 'a', '原因')

    expect(nodeOf(result, 'b').status).toBe('pending')
  })

  it('回退不影响目标之前的节点', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'completed' }),
    ]

    const result = rollbackTo(nodes, 'b', '原因')

    expect(nodeOf(result, 'a').status).toBe('completed')
  })

  it('回退原因写入目标节点', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'completed' })]

    const result = rollbackTo(nodes, 'a', '发现基础验收有遗漏')

    expect(nodeOf(result, 'a').rollbackReason).toBe('发现基础验收有遗漏')
    expect(nodeOf(result, 'a').rollbackAt).toBeTruthy()
  })

  it('回退原因写入每个被降级的下游节点', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'completed' }),
      makeNode({ id: 'c', order: 2, status: 'completed' }),
    ]

    const result = rollbackTo(nodes, 'a', '共同原因')

    expect(nodeOf(result, 'b').rollbackReason).toBe('共同原因')
    expect(nodeOf(result, 'c').rollbackReason).toBe('共同原因')
  })

  it('回退原因不写入保持 pending 的下游节点', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
    ]

    const result = rollbackTo(nodes, 'a', '原因')

    expect(nodeOf(result, 'b').rollbackReason).toBeUndefined()
  })

  it('回退目标不存在时原样返回', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'completed' })]

    const result = rollbackTo(nodes, 'missing', '原因')

    expect(nodeOf(result, 'a').status).toBe('completed')
  })

  it('回退不修改传入的节点对象', () => {
    const node = makeNode({ id: 'a', order: 0, status: 'completed' })
    const nodes = [node]

    rollbackTo(nodes, 'a', '原因')

    expect(node.status).toBe('completed')
  })

  it('回退保留下游节点的其他内容字段', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({
        id: 'b',
        order: 1,
        status: 'completed',
        title: '设备进场',
        owner: '王工',
        dueDate: '2026-11-30',
      }),
    ]

    const result = rollbackTo(nodes, 'a', '原因')
    const b = nodeOf(result, 'b')

    expect(b.title).toBe('设备进场')
    expect(b.owner).toBe('王工')
    expect(b.dueDate).toBe('2026-11-30')
  })

  it('回退后路线内 active 节点唯一', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'completed' }),
      makeNode({ id: 'c', order: 2, status: 'active' }),
      makeNode({ id: 'd', order: 3, status: 'pending' }),
    ]

    const result = rollbackTo(nodes, 'a', '原因')
    const actives = result.filter((n) => n.status === 'active')

    expect(actives).toHaveLength(1)
    expect(actives[0]?.id).toBe('a')
  })

  it('回退当前推进点时它保持 active 但转为需要真做完', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active', awaitingConfirm: true }),
    ]

    const result = rollbackTo(nodes, 'b', '这一步要重做')

    expect(nodeOf(result, 'b').status).toBe('active')
    expect(nodeOf(result, 'b').awaitingConfirm).toBe(false)
  })

  it('回退当前推进点时其后的节点被降级为 recheck', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active', awaitingConfirm: true }),
      makeNode({ id: 'c', order: 2, status: 'recheck' }),
    ]

    const result = rollbackTo(nodes, 'b', '原因')

    expect(nodeOf(result, 'c').status).toBe('recheck')
  })

  it('回退未轮到的 recheck 节点不改变任何状态', () => {
    // 合法目标只有已完成节点或当前推进点；下游未轮到的 recheck 不是合法目标。
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active' }),
      makeNode({ id: 'b', order: 1, status: 'recheck' }),
    ]

    const result = rollbackTo(nodes, 'b', '原因')

    expect(nodeOf(result, 'a').status).toBe('active')
    expect(nodeOf(result, 'b').status).toBe('recheck')
  })
})
