import { applyStatuses, recomputeStatuses } from './status'
import type { Node } from './types'

/**
 * 把目标节点回退一步。
 *
 * 规则（对应 docs/requirements.md 4.3）：
 * - 合法目标只有「已完成节点」与「当前推进点」；
 * - 目标节点 → active 且 awaitingConfirm = false（必须真把代办与问题做完）；
 * - 其后状态为 completed / recheck / active 的节点 → recheck；
 * - 其后状态为 pending 的节点保持 pending；
 * - 目标之前的节点不受影响。
 *
 * 回退原因与时间写入目标节点及其所有被降级的下游节点。
 */
export function rollbackTo(
  nodes: readonly Node[],
  targetId: string,
  reason: string,
  now: string = new Date().toISOString(),
): Node[] {
  const target = nodes.find((node) => node.id === targetId)
  if (!target) return [...nodes]

  const derived = recomputeStatuses(target.trackId, nodes)
  const targetState = derived.get(targetId)

  // 尚未轮到的 pending / recheck 节点不是合法回退目标，保持原样。
  if (!targetState || (targetState.status !== 'completed' && targetState.status !== 'active')) {
    return [...nodes]
  }

  const next = nodes.map((node) => {
    if (node.id === targetId) {
      return {
        ...node,
        status: 'active' as const,
        awaitingConfirm: false,
        rollbackReason: reason,
        rollbackAt: now,
      }
    }

    if (node.trackId !== target.trackId || node.order <= target.order) return node

    // 尚未开始的节点没有被验证过，不需要重新确认。
    if (node.status === 'pending') return node

    return {
      ...node,
      status: 'recheck' as const,
      awaitingConfirm: false,
      rollbackReason: reason,
      rollbackAt: now,
    }
  })

  return applyStatuses(next, target.trackId)
}
