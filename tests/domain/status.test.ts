import { describe, expect, it } from 'vitest'
import { recomputeStatuses } from '@/domain/status'
import type { Node } from '@/domain/types'

/**
 * 构造测试用节点。除 id 与 order 外均为默认值。
 */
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

describe('recomputeStatuses', () => {
  it('空路线不产生 active 节点', () => {
    const result = recomputeStatuses('track-1', [])

    expect(result.size).toBe(0)
  })

  it('全部已完成的路线不产生 active 节点', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'completed' }),
    ]

    const result = recomputeStatuses('track-1', nodes)

    expect(result.get('a')?.status).toBe('completed')
    expect(result.get('b')?.status).toBe('completed')
    expect([...result.values()].filter((s) => s.status === 'active')).toHaveLength(0)
  })

  it('第一个未完成节点成为 active', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = recomputeStatuses('track-1', nodes)

    expect(result.get('b')?.status).toBe('active')
    expect(result.get('c')?.status).toBe('pending')
  })

  it('recheck 节点成为 active 时 awaitingConfirm 为 true', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'recheck' })]

    const result = recomputeStatuses('track-1', nodes)

    expect(result.get('a')?.status).toBe('active')
    expect(result.get('a')?.awaitingConfirm).toBe(true)
  })

  it('pending 节点成为 active 时 awaitingConfirm 为 false', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'pending' })]

    const result = recomputeStatuses('track-1', nodes)

    expect(result.get('a')?.status).toBe('active')
    expect(result.get('a')?.awaitingConfirm).toBe(false)
  })

  it('active 之后的节点保持原有 pending 或 recheck 状态', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'pending' }),
      makeNode({ id: 'b', order: 1, status: 'recheck' }),
      makeNode({ id: 'c', order: 2, status: 'recheck' }),
      makeNode({ id: 'd', order: 3, status: 'pending' }),
    ]

    const result = recomputeStatuses('track-1', nodes)

    expect(result.get('a')?.status).toBe('active')
    expect(result.get('b')?.status).toBe('recheck')
    expect(result.get('c')?.status).toBe('recheck')
    expect(result.get('d')?.status).toBe('pending')
  })

  it('只处理指定路线的节点', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, trackId: 'track-1' }),
      makeNode({ id: 'x', order: 0, trackId: 'track-2' }),
    ]

    const result = recomputeStatuses('track-1', nodes)

    expect(result.has('a')).toBe(true)
    expect(result.has('x')).toBe(false)
  })

  it('按 order 升序判定推进点，与传入顺序无关', () => {
    const nodes = [
      makeNode({ id: 'b', order: 1, status: 'pending' }),
      makeNode({ id: 'a', order: 0, status: 'completed' }),
    ]

    const result = recomputeStatuses('track-1', nodes)

    expect(result.get('b')?.status).toBe('active')
  })

  it('已完成节点恒在 active 之前（前缀不变式）', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'completed' }),
      makeNode({ id: 'c', order: 2, status: 'recheck' }),
      makeNode({ id: 'd', order: 3, status: 'pending' }),
    ]

    const result = recomputeStatuses('track-1', nodes)
    const activeOrder = nodes.find((n) => result.get(n.id)?.status === 'active')?.order ?? -1
    const completedOrders = nodes
      .filter((n) => result.get(n.id)?.status === 'completed')
      .map((n) => n.order)

    expect(completedOrders.every((o) => o < activeOrder)).toBe(true)
  })

  it('路线内 active 节点唯一', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'pending' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
      makeNode({ id: 'c', order: 2, status: 'recheck' }),
    ]

    const result = recomputeStatuses('track-1', nodes)
    const actives = [...result.values()].filter((s) => s.status === 'active')

    expect(actives).toHaveLength(1)
  })
})
