import type { Issue, Todo } from './types'

/**
 * 判断节点的完成条件是否满足：全部代办已勾选完成，且全部问题已解决。
 */
export function canComplete(todos: readonly Todo[], issues: readonly Issue[]): boolean {
  const allTodosDone = todos.every((todo) => todo.done)
  const allIssuesResolved = issues.every((issue) => issue.status === 'resolved')
  return allTodosDone && allIssuesResolved
}
