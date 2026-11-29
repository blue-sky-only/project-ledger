import { describe, expect, it } from 'vitest'
import { canComplete } from '@/domain/validation'
import type { Issue, Todo } from '@/domain/types'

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

describe('canComplete', () => {
  it('没有代办也没有问题时可以完成', () => {
    expect(canComplete([], [])).toBe(true)
  })

  it('全部代办已完成时可以完成', () => {
    const todos = [makeTodo({ id: 'a', done: true }), makeTodo({ id: 'b', done: true })]

    expect(canComplete(todos, [])).toBe(true)
  })

  it('存在未完成代办时不能完成', () => {
    const todos = [makeTodo({ id: 'a', done: true }), makeTodo({ id: 'b', done: false })]

    expect(canComplete(todos, [])).toBe(false)
  })

  it('全部问题已解决时可以完成', () => {
    const issues = [makeIssue({ id: 'a', status: 'resolved' })]

    expect(canComplete([], issues)).toBe(true)
  })

  it('存在未解决问题时不能完成', () => {
    const issues = [makeIssue({ id: 'a', status: 'resolved' }), makeIssue({ id: 'b', status: 'open' })]

    expect(canComplete([], issues)).toBe(false)
  })

  it('代办未完成且问题未解决时不能完成', () => {
    const todos = [makeTodo({ id: 'a', done: false })]
    const issues = [makeIssue({ id: 'b', status: 'open' })]

    expect(canComplete(todos, issues)).toBe(false)
  })
})
