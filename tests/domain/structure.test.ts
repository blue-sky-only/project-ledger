import { describe, expect, it } from 'vitest'
import {
  canDeleteNode,
  canDragNode,
  insertNode,
  moveNode,
  removeNode,
} from '@/domain/structure'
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

function nodeOf(nodes: readonly Node[], id: string): Node {
  const found = nodes.find((n) => n.id === id)
  if (!found) throw new Error(`找不到节点 ${id}`)
  return found
}

describe('insertNode', () => {
  it('新节点插入到推进点之后', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = insertNode(nodes, 'track-1', makeNode({ id: 'x', order: 99 }))

    expect(result.map((n) => n.id)).toEqual(['a', 'b', 'c', 'x'])
  })

  it('新节点不得插入到已完成的前缀之内', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
    ]

    const result = insertNode(nodes, 'track-1', makeNode({ id: 'x', order: 99 }))

    const completedIndex = result.findIndex((n) => n.id === 'a')
    const newIndex = result.findIndex((n) => n.id === 'x')
    expect(newIndex).toBeGreaterThan(completedIndex)
  })

  it('连续新建时节点顺序与创建顺序一致', () => {
    let nodes: Node[] = []

    nodes = insertNode(nodes, 'track-1', makeNode({ id: '甲', order: 99 }))
    nodes = insertNode(nodes, 'track-1', makeNode({ id: '乙', order: 99 }))
    nodes = insertNode(nodes, 'track-1', makeNode({ id: '丙', order: 99 }))

    expect(nodes.map((n) => n.id)).toEqual(['甲', '乙', '丙'])
  })

  it('新节点插入后 order 为稠密整数', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
    ]

    const result = insertNode(nodes, 'track-1', makeNode({ id: 'x', order: 99 }))

    expect(result.map((n) => n.order)).toEqual([0, 1, 2])
  })

  it('空路线中新建的节点成为唯一节点', () => {
    const result = insertNode([], 'track-1', makeNode({ id: 'x', order: 99 }))

    expect(result.map((n) => n.id)).toEqual(['x'])
    expect(result[0]?.order).toBe(0)
  })

  it('新节点初始状态为 pending', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'active' })]

    const result = insertNode(nodes, 'track-1', makeNode({ id: 'x', order: 99, status: 'active' }))

    expect(nodeOf(result, 'x').status).toBe('pending')
  })

  it('新节点不影响已有节点的状态', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
    ]

    const result = insertNode(nodes, 'track-1', makeNode({ id: 'x', order: 99 }))

    expect(nodeOf(result, 'a').status).toBe('completed')
    expect(nodeOf(result, 'b').status).toBe('active')
  })

  it('不修改传入的节点数组', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'active' })]
    const original = [...nodes]

    insertNode(nodes, 'track-1', makeNode({ id: 'x', order: 99 }))

    expect(nodes).toEqual(original)
  })
})

describe('moveNode', () => {
  it('pending 节点可以拖到另一个 pending 节点之前', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = moveNode(nodes, 'c', 'before', 'b')

    expect(result.map((n) => n.id)).toEqual(['a', 'c', 'b'])
  })

  it('pending 节点可以拖到另一个 pending 节点之后', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = moveNode(nodes, 'b', 'after', 'c')

    expect(result.map((n) => n.id)).toEqual(['a', 'c', 'b'])
  })

  it('已推进过的节点不可拖动', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = moveNode(nodes, 'b', 'before', 'c')

    expect(result.map((n) => n.id)).toEqual(['a', 'b', 'c'])
  })

  it('recheck 节点不可拖动', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active' }),
      makeNode({ id: 'b', order: 1, status: 'recheck' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = moveNode(nodes, 'b', 'before', 'c')

    expect(result.map((n) => n.id)).toEqual(['a', 'b', 'c'])
  })

  it('拖拽后 order 重排为稠密整数', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = moveNode(nodes, 'c', 'before', 'b')

    expect(result.map((n) => n.order)).toEqual([0, 1, 2])
  })

  it('拖拽不影响节点状态', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
    ]

    const result = moveNode(nodes, 'b', 'before', 'a')

    expect(nodeOf(result, 'b').status).toBe('pending')
  })
})

describe('canDragNode', () => {
  it('pending 节点可拖动', () => {
    expect(canDragNode(makeNode({ id: 'a', order: 0, status: 'pending' }))).toBe(true)
  })

  it('active 节点不可拖动', () => {
    expect(canDragNode(makeNode({ id: 'a', order: 0, status: 'active' }))).toBe(false)
  })

  it('completed 节点不可拖动', () => {
    expect(canDragNode(makeNode({ id: 'a', order: 0, status: 'completed' }))).toBe(false)
  })

  it('recheck 节点不可拖动', () => {
    expect(canDragNode(makeNode({ id: 'a', order: 0, status: 'recheck' }))).toBe(false)
  })
})

describe('canDeleteNode', () => {
  it('completed 节点不可删除', () => {
    expect(canDeleteNode(makeNode({ id: 'a', order: 0, status: 'completed' }))).toBe(false)
  })

  it('pending 节点可删除', () => {
    expect(canDeleteNode(makeNode({ id: 'a', order: 0, status: 'pending' }))).toBe(true)
  })

  it('active 节点可删除', () => {
    expect(canDeleteNode(makeNode({ id: 'a', order: 0, status: 'active' }))).toBe(true)
  })

  it('recheck 节点可删除', () => {
    expect(canDeleteNode(makeNode({ id: 'a', order: 0, status: 'recheck' }))).toBe(true)
  })
})

describe('removeNode', () => {
  it('删除节点后其余节点 order 重排为稠密整数', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = removeNode(nodes, 'b')

    expect(result.map((n) => n.id)).toEqual(['a', 'c'])
    expect(result.map((n) => n.order)).toEqual([0, 1])
  })

  it('删除 active 节点后其后第一个非完成节点接管推进点', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = removeNode(nodes, 'b')

    expect(nodeOf(result, 'c').status).toBe('active')
  })

  it('删除 completed 节点被拒绝', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
    ]

    const result = removeNode(nodes, 'a')

    expect(result.map((n) => n.id)).toEqual(['a', 'b'])
  })

  it('删除节点后路线内 active 节点唯一', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
      makeNode({ id: 'd', order: 3, status: 'pending' }),
    ]

    const result = removeNode(nodes, 'b')
    const actives = result.filter((n) => n.status === 'active')

    expect(actives).toHaveLength(1)
    expect(actives[0]?.id).toBe('c')
  })

  it('删除不存在的节点时原样返回', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'active' })]

    const result = removeNode(nodes, 'missing')

    expect(result.map((n) => n.id)).toEqual(['a'])
  })

  it('不修改传入的节点数组', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'active' })]
    const original = [...nodes]

    removeNode(nodes, 'a')

    expect(nodes).toEqual(original)
  })
})

describe('结构编辑后的不变式', () => {
  /** 断言「已完成节点构成前缀」且「推进点唯一」 */
  function assertInvariants(nodes: readonly Node[]) {
    const ordered = [...nodes].sort((a, b) => a.order - b.order)
    const activeIndex = ordered.findIndex((n) => n.status === 'active')

    const completedIndexes = ordered
      .map((n, i) => (n.status === 'completed' ? i : -1))
      .filter((i) => i >= 0)

    if (activeIndex >= 0) {
      expect(completedIndexes.every((i) => i < activeIndex)).toBe(true)
    }
    expect(ordered.filter((n) => n.status === 'active')).toHaveLength(
      activeIndex >= 0 ? 1 : 0,
    )
  }

  it('插入后不变式仍然成立', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = insertNode(nodes, 'track-1', makeNode({ id: 'x', order: 99 }))

    assertInvariants(result)
  })

  it('拖拽后不变式仍然成立', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
      makeNode({ id: 'd', order: 3, status: 'pending' }),
    ]

    const result = moveNode(nodes, 'd', 'before', 'c')

    assertInvariants(result)
  })

  it('删除后不变式仍然成立', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'active' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = removeNode(nodes, 'b')

    assertInvariants(result)
  })

  it('拖拽不会把 pending 节点拖到推进点之前', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
    ]

    const result = moveNode(nodes, 'b', 'before', 'a')

    expect(result.map((n) => n.id)).toEqual(['a', 'b'])
  })
})
