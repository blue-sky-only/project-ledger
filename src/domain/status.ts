import type { Node, NodeStateResult } from './types'

/**
 * 重算指定路线内所有节点的状态。
 *
 * 规则（对应 docs/requirements.md 4.1）：
 * 1. 按 order 升序扫描，跳过所有 completed 节点；
 * 2. 第一个遇到的非 completed 节点成为 active；
 *    - 它原为 recheck 时 awaitingConfirm = true；
 *    - 它原为 pending 时 awaitingConfirm = false；
 * 3. 其后的节点保持原有 pending 或 recheck 状态不变。
 *
 * 该函数是节点状态的唯一真源，不产生副作用。
 */
export function recomputeStatuses(
  trackId: string,
  nodes: readonly Node[],
): Map<string, NodeStateResult> {
  const result = new Map<string, NodeStateResult>()

  const ordered = nodes
    .filter((node) => node.trackId === trackId)
    .sort((a, b) => a.order - b.order)

  let activeAssigned = false

  for (const node of ordered) {
    if (node.status === 'completed') {
      result.set(node.id, { status: 'completed', awaitingConfirm: false })
      continue
    }

    if (!activeAssigned) {
      activeAssigned = true
      result.set(node.id, {
        status: 'active',
        awaitingConfirm: node.status === 'recheck',
      })
      continue
    }

    result.set(node.id, {
      status: node.status === 'recheck' ? 'recheck' : 'pending',
      awaitingConfirm: false,
    })
  }

  return result
}
