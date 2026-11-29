import { describe, expect, it } from 'vitest'
import { completeNode, confirmNode } from '@/domain/completion'
import type { Issue, Node, Todo } from '@/domain/types'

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

function makeTodo(partial: Partial<Todo> & { id: string }): Todo {
  return {
    nodeId: 'node-1',
    title: partial.id,
    done: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

function makeIssue(partial: Partial<Issue> & { id: string }): Issue {
  return {
    nodeId: 'node-1',
    title: partial.id,
    status: 'open',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

function nodeOf(nodes: readonly Node[], id: string): Node {
  const found = nodes.find((n) => n.id === id)
  if (!found) throw new Error(`找不到节点 ${id}`)
  return found
}

describe('completeNode', () => {
  it('满足完成条件时节点变为 completed', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'active' })]
    const todos = [makeTodo({ id: 't1', done: true })]
    const issues = [makeIssue({ id: 'i1', status: 'resolved' })]

    const result = completeNode(nodes, 'a', todos, issues, '2026-11-29T10:00:00.000Z')

    expect(nodeOf(result, 'a').status).toBe('completed')
    expect(nodeOf(result, 'a').completedAt).toBe('2026-11-29T10:00:00.000Z')
  })

  it('存在未完成代办时拒绝完成且状态不变', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'active' })]
    const todos = [makeTodo({ id: 't1', done: false })]

    const result = completeNode(nodes, 'a', todos, [], '2026-11-29T10:00:00.000Z')

    expect(nodeOf(result, 'a').status).toBe('active')
    expect(nodeOf(result, 'a').completedAt).toBeUndefined()
  })

  it('存在未解决问题时拒绝完成且状态不变', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'active' })]
    const issues = [makeIssue({ id: 'i1', status: 'open' })]

    const result = completeNode(nodes, 'a', [], issues, '2026-11-29T10:00:00.000Z')

    expect(nodeOf(result, 'a').status).toBe('active')
  })

  it('完成后推进点移到下一个节点', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
    ]

    const result = completeNode(nodes, 'a', [], [], '2026-11-29T10:00:00.000Z')

    expect(nodeOf(result, 'a').status).toBe('completed')
    expect(nodeOf(result, 'b').status).toBe('active')
  })

  it('完成后下游 recheck 节点成为推进点且 awaitingConfirm 为 true', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active' }),
      makeNode({ id: 'b', order: 1, status: 'recheck' }),
    ]

    const result = completeNode(nodes, 'a', [], [], '2026-11-29T10:00:00.000Z')

    expect(nodeOf(result, 'b').status).toBe('active')
    expect(nodeOf(result, 'b').awaitingConfirm).toBe(true)
  })

  it('完成后推进点仍然唯一', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active' }),
      makeNode({ id: 'b', order: 1, status: 'pending' }),
      makeNode({ id: 'c', order: 2, status: 'pending' }),
    ]

    const result = completeNode(nodes, 'a', [], [], '2026-11-29T10:00:00.000Z')
    const actives = result.filter((n) => n.status === 'active')

    expect(actives).toHaveLength(1)
    expect(actives[0]?.id).toBe('b')
  })
})

describe('confirmNode', () => {
  it('直接完成节点，跳过代办与问题校验', () => {
    const nodes = [makeNode({ id: 'a', order: 0, status: 'active', awaitingConfirm: true })]
    const todos = [makeTodo({ id: 't1', done: false })]
    const issues = [makeIssue({ id: 'i1', status: 'open' })]

    const result = confirmNode(nodes, 'a', '2026-11-29T10:00:00.000Z')

    expect(nodeOf(result, 'a').status).toBe('completed')
    expect(todos).toHaveLength(1)
    expect(issues).toHaveLength(1)
  })

  it('确认完成后推进点移到下一个节点', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active', awaitingConfirm: true }),
      makeNode({ id: 'b', order: 1, status: 'recheck' }),
    ]

    const result = confirmNode(nodes, 'a', '2026-11-29T10:00:00.000Z')

    expect(nodeOf(result, 'b').status).toBe('active')
    expect(nodeOf(result, 'b').awaitingConfirm).toBe(true)
  })

  it('确认完成后推进点仍然唯一', () => {
    const nodes = [
      makeNode({ id: 'a', order: 0, status: 'active', awaitingConfirm: true }),
      makeNode({ id: 'b', order: 1, status: 'recheck' }),
      makeNode({ id: 'c', order: 2, status: 'recheck' }),
    ]

    const result = confirmNode(nodes, 'a', '2026-11-29T10:00:00.000Z')
    const actives = result.filter((n) => n.status === 'active')

    expect(actives).toHaveLength(1)
    expect(actives[0]?.id).toBe('b')
  })

  it('恢复链可逐个走通直至整条路线完成', () => {
    let nodes: Node[] = [
      makeNode({ id: 'a', order: 0, status: 'completed' }),
      makeNode({ id: 'b', order: 1, status: 'recheck' }),
      makeNode({ id: 'c', order: 2, status: 'recheck' }),
    ]

    nodes = confirmNode(nodes, 'b', '2026-11-29T10:00:00.000Z')
    expect(nodeOf(nodes, 'b').status).toBe('completed')
    expect(nodeOf(nodes, 'c').status).toBe('active')

    nodes = confirmNode(nodes, 'c', '2026-11-29T10:00:00.000Z')
    expect(nodeOf(nodes, 'c').status).toBe('completed')
    expect(nodes.filter((n) => n.status === 'active')).toHaveLength(0)
  })
})
