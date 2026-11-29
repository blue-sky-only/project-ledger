import { describe, expect, it } from 'vitest'
import { computeTrackProgress, isOverdue, overdueDays } from '@/domain/progress'
import type { Node } from '@/domain/types'

function makeNode(partial: Partial<Node> & { id: string }): Node {
  return {
    trackId: 'track-1',
    title: partial.id,
    status: 'pending',
    awaitingConfirm: false,
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

describe('computeTrackProgress', () => {
  it('空路线进度为 0', () => {
    const progress = computeTrackProgress([])

    expect(progress.completed).toBe(0)
    expect(progress.total).toBe(0)
    expect(progress.percent).toBe(0)
  })

  it('统计已完成节点数', () => {
    const nodes = [
      makeNode({ id: 'a', status: 'completed' }),
      makeNode({ id: 'b', status: 'active' }),
      makeNode({ id: 'c', status: 'pending' }),
    ]

    const progress = computeTrackProgress(nodes)

    expect(progress.completed).toBe(1)
    expect(progress.total).toBe(3)
  })

  it('进度百分比为已完成节点占比', () => {
    const nodes = [
      makeNode({ id: 'a', status: 'completed' }),
      makeNode({ id: 'b', status: 'completed' }),
      makeNode({ id: 'c', status: 'completed' }),
      makeNode({ id: 'd', status: 'pending' }),
    ]

    const progress = computeTrackProgress(nodes)

    expect(progress.percent).toBe(75)
  })

  it('全部完成时进度为 100', () => {
    const nodes = [
      makeNode({ id: 'a', status: 'completed' }),
      makeNode({ id: 'b', status: 'completed' }),
    ]

    expect(computeTrackProgress(nodes).percent).toBe(100)
  })

  it('存在需重新确认节点时标记为已回退', () => {
    const nodes = [
      makeNode({ id: 'a', status: 'completed' }),
      makeNode({ id: 'b', status: 'recheck' }),
    ]

    expect(computeTrackProgress(nodes).hasRecheck).toBe(true)
  })

  it('无需求重新确认节点时不标记为已回退', () => {
    const nodes = [makeNode({ id: 'a', status: 'completed' })]

    expect(computeTrackProgress(nodes).hasRecheck).toBe(false)
  })
})

describe('isOverdue', () => {
  it('截止日期早于今天且未完成时为逾期', () => {
    const node = makeNode({ id: 'a', dueDate: '2026-11-28' })

    expect(isOverdue(node, '2026-11-29')).toBe(true)
  })

  it('截止日期等于今天不算逾期', () => {
    const node = makeNode({ id: 'a', dueDate: '2026-11-29' })

    expect(isOverdue(node, '2026-11-29')).toBe(false)
  })

  it('截止日期晚于今天不算逾期', () => {
    const node = makeNode({ id: 'a', dueDate: '2026-11-30' })

    expect(isOverdue(node, '2026-11-29')).toBe(false)
  })

  it('已完成节点不算逾期', () => {
    const node = makeNode({ id: 'a', dueDate: '2026-11-01', status: 'completed' })

    expect(isOverdue(node, '2026-11-29')).toBe(false)
  })

  it('没有截止日期不算逾期', () => {
    const node = makeNode({ id: 'a' })

    expect(isOverdue(node, '2026-11-29')).toBe(false)
  })
})

describe('overdueDays', () => {
  it('返回逾期天数', () => {
    const node = makeNode({ id: 'a', dueDate: '2026-11-25' })

    expect(overdueDays(node, '2026-11-29')).toBe(4)
  })

  it('未逾期时返回 0', () => {
    const node = makeNode({ id: 'a', dueDate: '2026-11-30' })

    expect(overdueDays(node, '2026-11-29')).toBe(0)
  })
})
