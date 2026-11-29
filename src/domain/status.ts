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
        awaitingConfirm: deriveAwaitingConfirm(node),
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

/**
 * 推导某个节点在成为推进点时是否处于「待重新确认」状态。
 *
 * - persisted 状态为 recheck：它曾完成过、被回退降级，恢复时跳过完成条件校验；
 * - persisted 状态为 active：保留已有的 awaitingConfirm，使重算保持幂等；
 * - 其余（pending / completed）：false，必须真把代办与问题做完。
 */
function deriveAwaitingConfirm(node: Node): boolean {
  if (node.status === 'recheck') return true
  if (node.status === 'active') return node.awaitingConfirm
  return false
}

/**
 * 将重算结果写回节点列表，返回新的节点数组。
 *
 * 任何改变节点集合或节点状态的操作结束后都必须调用它，
 * 以保证「已完成节点构成路线前缀」与「推进点唯一」两条不变式。
 */
export function applyStatuses(nodes: readonly Node[], trackId: string): Node[] {
  const states = recomputeStatuses(trackId, nodes)

  return nodes.map((node) => {
    const state = states.get(node.id)
    if (!state) return node
    return { ...node, status: state.status, awaitingConfirm: state.awaitingConfirm }
  })
}
