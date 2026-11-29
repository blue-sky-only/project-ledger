import { applyStatuses, recomputeStatuses } from './status'
import { canComplete } from './validation'
import type { Issue, Node, Todo } from './types'

/**
 * 标记完成：校验完成条件，通过后把当前推进点标记为已完成。
 *
 * 未满足完成条件时不做任何修改。
 */
export function completeNode(
  nodes: readonly Node[],
  nodeId: string,
  todos: readonly Todo[],
  issues: readonly Issue[],
  now: string = new Date().toISOString(),
): Node[] {
  const node = nodes.find((n) => n.id === nodeId)
  if (!node) return [...nodes]

  const derived = recomputeStatuses(node.trackId, nodes)
  if (derived.get(nodeId)?.status !== 'active') return [...nodes]

  if (!canComplete(todos, issues)) return [...nodes]

  return markCompleted(nodes, nodeId, now)
}

/**
 * 确认完成：处于「需重新确认」恢复链中的节点可直接完成，跳过完成条件校验。
 */
export function confirmNode(
  nodes: readonly Node[],
  nodeId: string,
  now: string = new Date().toISOString(),
): Node[] {
  const node = nodes.find((n) => n.id === nodeId)
  if (!node) return [...nodes]

  return markCompleted(nodes, nodeId, now)
}

/** 置为已完成并重算后续节点状态 */
function markCompleted(nodes: readonly Node[], nodeId: string, now: string): Node[] {
  const node = nodes.find((n) => n.id === nodeId)
  if (!node) return [...nodes]

  const next = nodes.map((n) =>
    n.id === nodeId ? { ...n, status: 'completed' as const, completedAt: now } : n,
  )

  return applyStatuses(next, node.trackId)
}
