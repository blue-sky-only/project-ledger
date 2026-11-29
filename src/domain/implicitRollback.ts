import type { IssueStatus, Node } from './types'

/**
 * 对节点内容的编辑操作。
 *
 * 只有让完成条件「由真变假」的操作才会触发隐式回退，
 * 白名单见 docs/requirements.md 4.4。
 */
export type EditOperation =
  | { kind: 'todoAdded'; nodeId: string; title: string; done: boolean }
  | { kind: 'todoRemoved'; nodeId: string; title: string }
  | { kind: 'todoToggled'; nodeId: string; title: string; done: boolean }
  | { kind: 'issueAdded'; nodeId: string; title: string; status: IssueStatus }
  | { kind: 'issueRemoved'; nodeId: string; title: string }
  | { kind: 'issueResolved'; nodeId: string; title: string }
  | { kind: 'issueReopened'; nodeId: string; title: string }
  | { kind: 'nodeEdited'; nodeId: string }

/**
 * 判断一次编辑是否隐式触发了回退。
 *
 * 触发条件：目标节点处于 completed 状态，且操作让完成条件由真变假。
 * 返回回退原因文本；不触发时返回 null。
 */
export function detectImplicitRollback(
  operation: EditOperation,
  node: Node,
): string | null {
  if (node.status !== 'completed') return null
  if (operation.nodeId !== node.id) return null

  switch (operation.kind) {
    case 'todoAdded':
      return operation.done ? null : `新增了未完成的代办：${operation.title}`
    case 'todoToggled':
      return operation.done ? null : `取消勾选了已完成的代办：${operation.title}`
    case 'issueAdded':
      return operation.status === 'resolved' ? null : `新增了未解决的问题：${operation.title}`
    case 'issueReopened':
      return `撤销了问题的解决：${operation.title}`
    default:
      return null
  }
}

/**
 * 应用一次内容编辑到节点上。
 *
 * 若编辑让完成条件由真变假，则清掉 awaitingConfirm：
 * 待确认完成的节点不能借「确认完成」跳过校验，把新加的未完成内容直接带过。
 */
export function applyContentEdit(node: Node, operation: EditOperation): Node {
  const breaksCompletion = breaksCompletionCondition(operation)

  if (!breaksCompletion || !node.awaitingConfirm) return node

  return { ...node, awaitingConfirm: false }
}

/** 判断操作是否让完成条件由真变假 */
function breaksCompletionCondition(operation: EditOperation): boolean {
  switch (operation.kind) {
    case 'todoAdded':
      return !operation.done
    case 'todoToggled':
      return !operation.done
    case 'issueAdded':
      return operation.status !== 'resolved'
    case 'issueReopened':
      return true
    default:
      return false
  }
}
