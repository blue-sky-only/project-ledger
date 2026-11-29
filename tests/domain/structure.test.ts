import { describe, expect, it } from 'vitest'
import { reindexOrders } from '@/domain/structure'
import type { Node } from '@/domain/types'

function makeNode(id: string, order: number): Node {
  return {
    id,
    trackId: 'track-1',
    title: id,
    status: 'pending',
    awaitingConfirm: false,
    order,
    createdAt: '2026-01-01T00:00:00.000Z',
  }
}

describe('reindexOrders', () => {
  it('重排后 order 为连续整数且无空洞', () => {
    const nodes = [makeNode('a', 5), makeNode('b', 9), makeNode('c', 20)]

    const result = reindexOrders(nodes)

    expect(result.map((n) => n.order)).toEqual([0, 1, 2])
  })

  it('重排保持原有相对顺序', () => {
    const nodes = [makeNode('a', 5), makeNode('b', 9), makeNode('c', 20)]

    const result = reindexOrders(nodes)

    expect(result.map((n) => n.id)).toEqual(['a', 'b', 'c'])
  })

  it('先按 order 升序排序再重排', () => {
    const nodes = [makeNode('c', 20), makeNode('a', 5), makeNode('b', 9)]

    const result = reindexOrders(nodes)

    expect(result.map((n) => n.id)).toEqual(['a', 'b', 'c'])
    expect(result.map((n) => n.order)).toEqual([0, 1, 2])
  })

  it('空数组重排后仍为空数组', () => {
    expect(reindexOrders([])).toEqual([])
  })

  it('重排不修改传入的节点对象', () => {
    const node = makeNode('a', 5)
    const nodes = [node]

    reindexOrders(nodes)

    expect(node.order).toBe(5)
  })
})
